import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Swal from 'sweetalert2';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CourseEditorPage from '../../../pages/instructor/course-builder/CourseEditorPage';
import { useCourseStore } from '../../../pages/instructor/course-builder/store/useCourseStore';
import { apiClient } from '../../../services/apiClient';

vi.mock('../../../services/apiClient', () => ({ apiClient: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }));

const course = (title: string, blocks: Record<string, unknown[]> = {}) => ({
  data: { data: {
    title, price: 0, format: 'online', status: 'draft', blocks,
    courseData: [{ id: 'u1', title: 'Chương 1', items: [{ id: 'l1', title: 'Bài 1', isPreview: false }] }],
  } },
});
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
};
let drafts: Record<string, () => Promise<unknown>>;

const renderEditor = (id = 'A') => render(
  <MemoryRouter initialEntries={[`/instructor/course-builder/${id}`]}>
    <Routes>
      <Route path="/instructor/course-builder/:courseId" element={<CourseEditorPage />} />
      <Route path="/instructor/courses" element={<p>Trang danh sách</p>} />
    </Routes>
  </MemoryRouter>
);
const pickFile = (container: HTMLElement, accept: string, file: File) =>
  fireEvent.change(container.querySelector(`main input[type=file][accept*="${accept}"]`)!, { target: { files: [file] } });

beforeEach(() => {
  useCourseStore.setState(useCourseStore.getInitialState(), true);
  vi.spyOn(Swal, 'fire').mockResolvedValue({} as never);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  drafts = {};
  vi.mocked(apiClient.get).mockReset().mockImplementation((url: string) =>
    url.startsWith('/courses/draft/') ? drafts[url.split('/').pop()!]() as never : Promise.resolve({ data: { data: [] } }) as never);
  vi.mocked(apiClient.put).mockReset().mockResolvedValue({ data: { data: {} } });
  vi.mocked(apiClient.post).mockReset();
});

describe('course builder keeps the teacher\'s work', () => {
  it('stores the uploaded image URL and blocks saving until the upload ends', async () => {
    drafts.A = async () => course('A', { l1: [{ id: 'b1', type: 'image', data: {} }] });
    const upload = deferred<unknown>();
    vi.mocked(apiClient.post).mockReturnValue(upload.promise as never);
    const { container } = renderEditor();
    await screen.findByPlaceholderText('Dán URL hình ảnh...');
    pickFile(container, 'image', new File(['x'], 'a.png', { type: 'image/png' }));

    expect(screen.getByRole('button', { name: /Lưu bài học/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Lưu thông tin' })).toBeDisabled();
    expect(await useCourseStore.getState().saveDraft('A')).toBe(false);
    expect(apiClient.put).not.toHaveBeenCalled();

    await act(async () => upload.resolve({ data: { data: { url: 'https://res.cloudinary.com/a.png' } } }));
    expect(vi.mocked(apiClient.post).mock.calls[0][0]).toBe('/upload/course-image');
    fireEvent.click(screen.getByRole('button', { name: /Lưu bài học/ }));
    await waitFor(() => expect(apiClient.put).toHaveBeenCalled());
    expect((vi.mocked(apiClient.put).mock.calls[0][1] as any).blocks.l1[0].data).toEqual({ url: 'https://res.cloudinary.com/a.png' });
  });

  it('uploads videos to the video endpoint', async () => {
    drafts.A = async () => course('A', { l1: [{ id: 'b1', type: 'video', data: {} }] });
    vi.mocked(apiClient.post).mockResolvedValue({ data: { data: { url: 'https://res.cloudinary.com/a.mp4' } } });
    const { container } = renderEditor();
    await screen.findByPlaceholderText(/Dán URL video/);
    pickFile(container, 'video', new File(['x'], 'a.mp4', { type: 'video/mp4' }));
    expect(await screen.findByDisplayValue('https://res.cloudinary.com/a.mp4')).toBeInTheDocument();
    expect(vi.mocked(apiClient.post).mock.calls[0][0]).toBe('/upload/course-video');
  });

  it('keeps the previous image and unlocks saving when an upload fails', async () => {
    drafts.A = async () => course('A', { l1: [{ id: 'b1', type: 'image', data: { url: 'https://old/a.png' } }] });
    vi.mocked(apiClient.post).mockRejectedValue({ response: { data: { message: 'Ảnh hỏng' } } });
    const { container } = renderEditor();
    await screen.findByDisplayValue('https://old/a.png');
    pickFile(container, 'image', new File(['x'], 'a.png', { type: 'image/png' }));
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith('Lỗi', 'Ảnh hỏng', 'error'));
    expect(screen.getByDisplayValue('https://old/a.png')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lưu bài học/ })).toBeEnabled();
  });

  it('drops dead blob links saved by the old version', async () => {
    drafts.A = async () => course('A', { l1: [{ id: 'b1', type: 'image', data: { url: 'blob:http://localhost/x', file: {} } }] });
    renderEditor();
    expect(await screen.findByPlaceholderText('Dán URL hình ảnh...')).toHaveValue('');
    expect(useCourseStore.getState().blocksByLesson.l1[0].data).toEqual({});
  });

  it('sends lesson content only once', async () => {
    drafts.A = async () => course('A', { l1: [{ id: 'b1', type: 'text', data: { content: 'NOI_DUNG' } }] });
    renderEditor();
    await screen.findByDisplayValue('NOI_DUNG');
    await act(async () => { await useCourseStore.getState().saveDraft('A'); });
    expect(JSON.stringify(vi.mocked(apiClient.put).mock.calls[0][1]).match(/NOI_DUNG/g)).toHaveLength(1);
  });

  it('stays on the page when saving fails and leaves when it succeeds', async () => {
    drafts.A = async () => course('Khóa A');
    vi.mocked(apiClient.put).mockRejectedValueOnce(new Error('network'));
    renderEditor();
    const title = await screen.findByDisplayValue('Khóa A');
    fireEvent.change(title, { target: { value: 'Tên mới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin' }));
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith('Lỗi', 'Không thể lưu bản nháp', 'error'));
    expect(screen.getByDisplayValue('Tên mới')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin' }));
    expect(await screen.findByText('Trang danh sách')).toBeInTheDocument();
  });

  it('never saves course A into course B when B fails to load, and can retry', async () => {
    drafts.A = async () => course('Khóa A');
    drafts.B = async () => { throw new Error('network'); };
    await useCourseStore.getState().fetchDraftData('A');
    renderEditor('B');
    const retry = await screen.findByRole('button', { name: 'Tải lại' });
    expect(screen.queryByDisplayValue('Khóa A')).not.toBeInTheDocument();
    expect(await useCourseStore.getState().saveDraft('B')).toBe(false);
    expect(apiClient.put).not.toHaveBeenCalled();
    drafts.B = async () => course('Khóa B');
    fireEvent.click(retry);
    expect(await screen.findByDisplayValue('Khóa B')).toBeInTheDocument();
  });

  it('ignores a slow response of a course that is no longer open', async () => {
    const slow = deferred<unknown>();
    drafts.A = () => slow.promise;
    drafts.B = async () => course('Khóa B');
    const first = useCourseStore.getState().fetchDraftData('A');
    await useCourseStore.getState().fetchDraftData('B');
    slow.resolve(course('Khóa A'));
    await first;
    expect(useCourseStore.getState().courseDetails.title).toBe('Khóa B');
  });
});
