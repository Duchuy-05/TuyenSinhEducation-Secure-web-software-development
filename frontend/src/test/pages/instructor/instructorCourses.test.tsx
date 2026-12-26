import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Swal from 'sweetalert2';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import InstructorCoursesPage from '../../../pages/instructor/InstructorCoursesPage';
import { apiClient } from '../../../services/apiClient';

vi.mock('../../../services/apiClient', () => ({ apiClient: { get: vi.fn(), delete: vi.fn() } }));

let list: unknown[];
const card = (title: string) => within(screen.getByRole('article', { name: title }));
const renderPage = async () => {
  render(<MemoryRouter><InstructorCoursesPage /></MemoryRouter>);
  await screen.findAllByRole('article');
};

beforeEach(() => {
  list = [
    { id: 2, courseGroupId: 'live-edit', title: 'Đang sửa', status: 'draft', isPublished: true, price: 0 },
    { id: 3, courseGroupId: 'live', title: 'Công khai', status: 'published', isPublished: true, price: 0 },
    { id: 4, courseGroupId: 'draft', title: 'Nháp', status: 'draft', isPublished: false, price: 0 },
  ];
  vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true } as never);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(apiClient.get).mockReset().mockImplementation(async () => ({ data: { data: list } }) as never);
  vi.mocked(apiClient.delete).mockReset();
});

describe('instructor course list', () => {
  it('shows a live course with pending edits as published, with both actions', async () => {
    await renderPage();
    const editing = card('Đang sửa');
    expect(editing.getByText('Đã xuất bản')).toBeInTheDocument();
    expect(editing.getByText('Có thay đổi chưa đăng')).toBeInTheDocument();
    expect(editing.getByRole('button', { name: 'Đăng bản mới' })).toBeInTheDocument();
    expect(editing.getByRole('button', { name: 'Gỡ xuống' })).toBeInTheDocument();
    expect(card('Công khai').queryByRole('button', { name: /Xuất bản|Đăng bản mới/ })).toBeNull();
    expect(card('Công khai').getByRole('button', { name: 'Gỡ xuống' })).toBeInTheDocument();
    expect(card('Nháp').getByText('Bản nháp')).toBeInTheDocument();
    expect(card('Nháp').getByRole('button', { name: 'Xuất bản' })).toBeInTheDocument();
    expect(card('Nháp').queryByRole('button', { name: 'Gỡ xuống' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Đã xuất bản \(2\)/ }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('deletes a course after confirmation and reloads the list', async () => {
    await renderPage();
    vi.mocked(Swal.fire).mockResolvedValueOnce({ isConfirmed: false } as never);
    await act(async () => { fireEvent.click(card('Nháp').getByRole('button', { name: 'Xóa khóa học Nháp' })); });
    expect(apiClient.delete).not.toHaveBeenCalled();
    vi.mocked(apiClient.delete).mockImplementation(async () => { list = list.slice(0, 2); return { data: { data: null } } as never; });
    fireEvent.click(card('Nháp').getByRole('button', { name: 'Xóa khóa học Nháp' }));
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Nháp' })).toBeNull());
    expect(apiClient.delete).toHaveBeenCalledWith('/courses/draft/draft');
  });

  it('explains why a course cannot be deleted and keeps it', async () => {
    await renderPage();
    vi.mocked(apiClient.delete).mockRejectedValue({ response: { data: { message: 'Không thể xóa khóa học đang có lớp học' } } });
    fireEvent.click(card('Công khai').getByRole('button', { name: 'Xóa khóa học Công khai' }));
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith('Không thể xóa', 'Không thể xóa khóa học đang có lớp học', 'error'));
    expect(screen.getByRole('article', { name: 'Công khai' })).toBeInTheDocument();
  });
});
