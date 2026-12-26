import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdminCourses from '../../pages/admin/AdminCourses';
import { courseApi } from '../../services/course.api';

vi.mock('../../services/course.api', () => ({ courseApi: { getAdminCourses: vi.fn() } }));
vi.mock('../../services/teacher.api', () => ({ teacherApi: { getAllTeachers: vi.fn().mockResolvedValue([]) } }));

describe('AdminCourses list', () => {
  it('shows teacher drafts and the total of all courses', async () => {
    vi.mocked(courseApi.getAdminCourses).mockResolvedValue({
      data: [
        { id: 5, title: 'Khóa công khai', status: 'published', price: 2000 },
        { id: 3, title: 'Khóa nháp của giảng viên', status: 'draft', price: 2000 },
      ] as never,
      total: 2, publishedTotal: 1, draftTotal: 1, page: 1, limit: 10, totalPages: 1,
    });
    render(<AdminCourses />);
    expect(await screen.findByText('Khóa nháp của giảng viên')).toBeInTheDocument();
    expect(screen.getByText('Bản nháp')).toBeInTheDocument();
    expect(screen.getByText('Tổng 2 khóa học (1 đang hiển thị, 1 bản nháp)')).toBeInTheDocument();
  });
});
