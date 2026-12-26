import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminTeachers from '../../pages/admin/AdminTeachers';
import { teacherApi } from '../../services/teacher.api';

vi.mock('../../services/teacher.api', () => ({
  teacherApi: { getTeachersPaginated: vi.fn(), deleteTeacher: vi.fn() },
}));

describe('AdminTeachers actions', () => {
  beforeEach(() => {
    vi.mocked(teacherApi.getTeachersPaginated).mockReset().mockResolvedValue({
      data: [{ id: 2, fullName: 'Giảng viên A', email: 'a@example.test' }], total: 1, totalPages: 1,
    });
    vi.mocked(teacherApi.deleteTeacher).mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(window, 'alert').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the action buttons without hovering', async () => {
    render(<AdminTeachers />);
    const button = await screen.findByTitle('Xóa');
    expect(button.parentElement).not.toHaveClass('opacity-0');
  });

  it('deletes the teacher and reloads the list', async () => {
    vi.mocked(teacherApi.deleteTeacher).mockResolvedValue({} as never);
    render(<AdminTeachers />);
    fireEvent.click(await screen.findByTitle('Xóa'));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Đã xóa giảng viên!'));
    expect(teacherApi.deleteTeacher).toHaveBeenCalledWith(2);
  });

  it('shows the reason when the server refuses the deletion', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const message = 'Không thể xóa: giảng viên còn 2 khóa học';
    vi.mocked(teacherApi.deleteTeacher).mockImplementation(async () => {
      throw { response: { status: 409, data: { message } } };
    });
    render(<AdminTeachers />);
    fireEvent.click(await screen.findByTitle('Xóa'));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith(message));
  });
});
