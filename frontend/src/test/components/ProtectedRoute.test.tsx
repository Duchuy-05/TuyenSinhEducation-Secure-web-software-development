import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Navbar from '../../components/NavBar';
import ProtectedRoute from '../../components/ProtectedRoute';

vi.mock('../../services/api', () => ({ authApi: { logout: vi.fn() } }));
afterEach(() => localStorage.clear());

const openMyCourses = async (role?: string) => {
  localStorage.setItem('user', JSON.stringify({ fullName: 'An', role }));
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<><Navbar /><p>Trang chủ</p></>} />
        <Route path="/my-courses" element={<ProtectedRoute allowedRoles={['student']}><p>Trang khóa học của tôi</p></ProtectedRoute>} />
        <Route path="/instructor" element={<p>Trang giảng viên</p>} />
        <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><p>Trang quản trị</p></ProtectedRoute>} />
      </Routes>
    </MemoryRouter>,
  );
  await userEvent.click(screen.getByRole('button', { name: /tài khoản của/i }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'Khóa học của tôi' }));
};

describe('"Khóa học của tôi" in the account menu', () => {
  // Tài khoản cũ có role "user" thay vì "student".
  it.each(['student', 'user'])('opens for role %s', async (role) => {
    await openMyCourses(role);
    expect(screen.getByText('Trang khóa học của tôi')).toBeInTheDocument();
  });

  it('still sends a teacher to the teacher area', async () => {
    await openMyCourses('teacher');
    expect(screen.getByText('Trang giảng viên')).toBeInTheDocument();
  });

  it.each(['user', 'student', undefined])('keeps role %s out of the admin area', (role) => {
    localStorage.setItem('user', JSON.stringify({ role }));
    render(<MemoryRouter initialEntries={['/admin']}><Routes>
      <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><p>Trang quản trị</p></ProtectedRoute>} />
      <Route path="*" element={<p>Nơi khác</p>} />
    </Routes></MemoryRouter>);
    expect(screen.getByText('Nơi khác')).toBeInTheDocument();
  });
});
