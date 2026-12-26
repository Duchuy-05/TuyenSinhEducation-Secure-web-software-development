import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Swal from 'sweetalert2';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CourseEditorPage from '../../../pages/instructor/course-builder/CourseEditorPage';
import { useCourseStore } from '../../../pages/instructor/course-builder/store/useCourseStore';
import { useInstructorCourses } from '../../../pages/instructor/hooks/useInstructorCourses';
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

describe('course builder autosave', () => {
  const store = () => useCourseStore.getState();
  const savedBody = (index = 0) => vi.mocked(apiClient.put).mock.calls[index][1] as any;
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const leavePage = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  beforeEach(async () => {
    vi.useFakeTimers();
    drafts.A = async () => course('Khóa A', { l1: [] });
    drafts.B = async () => course('Khóa B');
  });
  afterEach(() => { vi.useRealTimers(); });

  it('saves new content by itself, once, after the teacher stops typing', async () => {
    renderEditor();
    await wait(5000);
    expect(apiClient.put).not.toHaveBeenCalled();
    act(() => store().addUnit('Chương mới'));
    await wait(500);
    act(() => store().addBlock('l1', 'text'));
    await wait(500);
    expect(apiClient.put).not.toHaveBeenCalled();
    expect(screen.getByText('Chưa lưu')).toBeInTheDocument();
    await wait(2000);
    expect(apiClient.put).toHaveBeenCalledTimes(1);
    expect(savedBody().courseData[1].title).toBe('Chương mới');
    expect(savedBody().blocks.l1).toHaveLength(1);
    expect(screen.getByText('Đã lưu')).toBeInTheDocument();
    expect(Swal.fire).not.toHaveBeenCalled();
  });

  it('warns before leaving only while something is unsaved, and saves right away', async () => {
    renderEditor();
    await wait(0);
    expect(leavePage()).toBe(false);
    act(() => store().addUnit('Chương mới'));
    await act(async () => { expect(leavePage()).toBe(true); });
    await wait(0);
    expect(apiClient.put).toHaveBeenCalledTimes(1);
    expect(leavePage()).toBe(false);
  });

  it('keeps changes made while a save is running and saves them afterwards', async () => {
    renderEditor();
    await wait(0);
    const slow = deferred<unknown>();
    vi.mocked(apiClient.put).mockReturnValueOnce(slow.promise as never);
    act(() => store().addUnit('Một'));
    await wait(2000);
    act(() => store().addUnit('Hai'));
    await wait(2000);
    expect(apiClient.put).toHaveBeenCalledTimes(1);
    await act(async () => slow.resolve({ data: { data: {} } }));
    await wait(2000);
    expect(apiClient.put).toHaveBeenCalledTimes(2);
    expect(savedBody(1).courseData.map((unit: any) => unit.title)).toEqual(['Chương 1', 'Một', 'Hai']);
  });

  it('shows a failed autosave and keeps the content', async () => {
    renderEditor();
    await wait(0);
    vi.mocked(apiClient.put).mockRejectedValueOnce(new Error('network'));
    act(() => store().addUnit('Một'));
    await wait(2000);
    expect(screen.getByText('Chưa lưu được')).toBeInTheDocument();
    expect(leavePage()).toBe(true);
    expect(store().courseData).toHaveLength(2);
  });

  it('saves pending changes to their own course before another course opens', async () => {
    renderEditor();
    await wait(0);
    act(() => store().addUnit('Của A'));
    await act(async () => { await store().fetchDraftData('B'); });
    expect(vi.mocked(apiClient.put).mock.calls.map((call) => call[0])).toEqual(['/courses/draft/A']);
    expect(savedBody().courseData[1].title).toBe('Của A');
    await wait(5000);
    expect(apiClient.put).toHaveBeenCalledTimes(1);
    expect(store().courseDetails.title).toBe('Khóa B');
  });

  it('keeps unsaved content when the same course is reopened and still cannot be saved', async () => {
    renderEditor();
    await wait(0);
    vi.mocked(apiClient.put).mockRejectedValue(new Error('network'));
    act(() => store().addUnit('Chưa lưu được'));
    await act(async () => { await store().fetchDraftData('A'); });
    expect(store().courseData).toHaveLength(2);
    expect(store().loadedCourseId).toBe('A');
  });

  it('opening a course from the list never writes it into the previous course', async () => {
    await store().fetchDraftData('A');
    const { result } = renderHook(() => useInstructorCourses(), { wrapper: MemoryRouter });
    await act(async () => { await result.current.handleEditCourse('B'); });
    await wait(5000);
    expect(apiClient.put).not.toHaveBeenCalled();
  });
});

describe('course outline editing', () => {
  const state = () => useCourseStore.getState();
  beforeEach(async () => {
    drafts.A = async () => course('Khóa A', { l1: [{ id: 'b1', type: 'text', data: { content: 'x' } }] });
    renderEditor();
    await screen.findByDisplayValue('Khóa A');
    fireEvent.click(screen.getByText('Chương 1'));
  });
  const click = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

  it('renames units and lessons', async () => {
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true, value: ' Tên khác ' } as never);
    await click('Đổi tên chương Chương 1');
    expect(state().courseData[0].title).toBe('Tên khác');
    await click('Đổi tên bài học Bài 1');
    expect(state().courseData[0].items[0].title).toBe('Tên khác');
    expect(state().activeLesson?.title).toBe('Tên khác');
  });

  it('deletes a lesson with its content only after confirmation', async () => {
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
    await click('Xóa bài học Bài 1');
    expect(state().courseData[0].items).toHaveLength(1);
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
    await click('Xóa bài học Bài 1');
    expect(state().courseData[0].items).toHaveLength(0);
    expect(state().blocksByLesson.l1).toBeUndefined();
    expect(state().activeLesson).toBeNull();
  });

  it('deletes a unit with its lessons only after confirmation', async () => {
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
    await click('Xóa chương Chương 1');
    expect(state().courseData).toHaveLength(1);
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
    await click('Xóa chương Chương 1');
    expect(state().courseData).toHaveLength(0);
    expect(state().blocksByLesson).toEqual({});
  });
});
