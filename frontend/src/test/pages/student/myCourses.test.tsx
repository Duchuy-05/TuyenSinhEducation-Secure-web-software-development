import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CourseDetailPage from '../../../pages/CourseDetailPage';
import MyCoursesPage from '../../../pages/student/MyCoursesPage';
import StudentDashboard from '../../../pages/student/StudentDashboard';
import StudentCoursesDetailPage from '../../../pages/student/StudentCoursesDetailPage';
import { apiClient } from '../../../services/apiClient';

vi.mock('../../../services/apiClient', () => ({ apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
vi.mock('../../../components/NavBar', () => ({ default: () => null }));

const owned = { id: 7, title: 'Lập trình C & C++', imageUrl: '', category: 'IT', lessonCount: 2, teacher: { fullName: 'Cô Lan' } };
const content = {
  ...owned,
  completedLessonIds: [] as string[],
  units: [{ id: 'u1', title: 'Chương 1', lessons: [
    { id: 'l1', title: 'Bài 1', duration: '', blocks: [
      { id: 't', type: 'text', data: { content: 'Dòng một\n<b>dòng hai</b>' } },
      { id: 'y', type: 'video', data: { url: 'https://www.youtube.com/watch?v=abcdefghijk&t=5' } },
      { id: 'v', type: 'video', data: { url: 'https://res.cloudinary.com/a.mp4' } },
      { id: 'i', type: 'image', data: { url: 'https://res.cloudinary.com/a.png' } },
      { id: 'q', type: 'quiz', data: { question: '1 + 1?', options: ['1', '2'] } },
    ] },
    { id: 'l2', title: 'Bài 2', duration: '', blocks: [] },
  ] }],
};
const reply = (data: unknown) => Promise.resolve({ data: { data } }) as never;
const fail = (status: number, message: string) => Promise.reject({ response: { status, data: { message } } }) as never;

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/dashboard" element={<StudentDashboard />} />
      <Route path="/my-courses" element={<MyCoursesPage />} />
      <Route path="/my-courses/:id" element={<StudentCoursesDetailPage />} />
      <Route path="/khoa-hoc/:id" element={<CourseDetailPage />} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('scrollTo', vi.fn());
  vi.mocked(apiClient.get).mockReset();
  vi.mocked(apiClient.post).mockReset();
  vi.mocked(apiClient.put).mockReset();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });

describe('my courses', () => {
  it('lists the courses the student owns and opens one', async () => {
    vi.mocked(apiClient.get).mockImplementation((url: string) => reply(url === '/my-courses' ? [owned] : content));
    renderAt('/my-courses');
    expect(await screen.findByText('Lập trình C & C++')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Vào học' }));
    expect(await screen.findByRole('heading', { name: 'Bài 1' })).toBeInTheDocument();
    expect(apiClient.get).toHaveBeenLastCalledWith('/my-courses/7');
  });

  it('says so when nothing is owned, and offers a retry when loading fails', async () => {
    vi.mocked(apiClient.get).mockImplementationOnce(() => fail(500, 'x')).mockImplementationOnce(() => reply([]));
    renderAt('/my-courses');
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Bạn chưa có khóa học nào')).toBeInTheDocument();
  });
});

describe('learning page', () => {
  it('shows text, YouTube, uploaded video and image', async () => {
    vi.mocked(apiClient.get).mockImplementation(() => reply(content));
    const { container } = renderAt('/my-courses/7');
    await screen.findByRole('heading', { name: 'Bài 1' });
    expect(screen.getByText(/<b>dòng hai<\/b>/)).toBeInTheDocument();
    expect(container.querySelector('iframe')).toHaveAttribute('src', 'https://www.youtube.com/embed/abcdefghijk');
    expect(container.querySelector('video')).toHaveAttribute('src', 'https://res.cloudinary.com/a.mp4');
    expect(container.querySelector('img[src="https://res.cloudinary.com/a.png"]')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Bài 2/ }));
    expect(await screen.findByText('Bài học này chưa có nội dung.')).toBeInTheDocument();
  });

  it('grades the quiz on the server and lets the student try again', async () => {
    vi.mocked(apiClient.get).mockImplementation(() => reply(content));
    vi.mocked(apiClient.post).mockImplementation((_url, body: any) => reply({ correct: body.answer === 1 }));
    renderAt('/my-courses/7');
    await screen.findByText('1 + 1?');
    expect(screen.getByRole('button', { name: 'Kiểm tra' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(await screen.findByText(/Chưa đúng/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: '2' }));
    expect(screen.queryByText(/Chưa đúng/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(await screen.findByText(/Chính xác/)).toBeInTheDocument();
    expect(apiClient.post).toHaveBeenLastCalledWith('/my-courses/7/quiz-answers', { blockId: 'q', answer: 1 });
  });

  it('marks a lesson as completed, unmarks it, and keeps the old state when saving fails', async () => {
    vi.mocked(apiClient.get).mockImplementation(() => reply(content));
    vi.mocked(apiClient.put).mockImplementation(() => reply({}));
    renderAt('/my-courses/7');
    fireEvent.click(await screen.findByRole('button', { name: 'Đánh dấu hoàn thành' }));
    expect(await screen.findByText('Đã hoàn thành 1/2 bài')).toBeInTheDocument();
    expect(apiClient.put).toHaveBeenLastCalledWith('/my-courses/7/progress', { lessonId: 'l1', completed: true });
    vi.mocked(apiClient.put).mockImplementationOnce(() => fail(500, 'x'));
    fireEvent.click(screen.getByRole('button', { name: 'Đã hoàn thành bài học' }));
    expect(await screen.findByText(/Chưa lưu được/)).toBeInTheDocument();
    expect(screen.getByText('Đã hoàn thành 1/2 bài')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đã hoàn thành bài học' }));
    expect(await screen.findByText('Đã hoàn thành 0/2 bài')).toBeInTheDocument();
    expect(apiClient.put).toHaveBeenLastCalledWith('/my-courses/7/progress', { lessonId: 'l1', completed: false });
  });

  it('sends a student who does not own the course to the purchase page', async () => {
    vi.mocked(apiClient.get).mockImplementation(() => fail(403, 'Bạn chưa sở hữu khóa học này'));
    renderAt('/my-courses/7');
    expect(await screen.findByText('Bạn chưa sở hữu khóa học này')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem trang khóa học' })).toHaveAttribute('href', '/khoa-hoc/7');
  });
});

describe('student overview', () => {
  it('shows real numbers from the server', async () => {
    vi.mocked(apiClient.get).mockImplementation((url: string) => reply(url === '/my-courses/stats' ? { purchasedCourses: 3, totalSpent: 1500000, completedCourses: 0 } : []));
    renderAt('/dashboard');
    expect((await screen.findByText('Khóa học đã mua')).previousElementSibling).toHaveTextContent('3');
    expect(screen.getByText('Tổng tiền đã chi').previousElementSibling).toHaveTextContent('1.500.000');
    expect(screen.getByText('Khóa học đã hoàn thành').previousElementSibling).toHaveTextContent('0');
  });

  it('never shows made-up numbers when loading fails', async () => {
    vi.mocked(apiClient.get).mockImplementation(() => fail(500, 'x'));
    renderAt('/dashboard');
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải số liệu học tập');
    expect(screen.getAllByText('—')).toHaveLength(3);
  });
});

describe('after paying', () => {
  const course = { id: 7, title: 'C', price: 1000, syllabus: [] };
  const order = { id: 1, orderCode: '55', amount: 1000, status: 'pending', checkoutUrl: 'https://pay', qrCode: 'x' };

  it('confirms the order on return from PayOS and links to the course', async () => {
    vi.mocked(apiClient.get).mockImplementation(() => reply(course));
    vi.mocked(apiClient.post).mockImplementation(() => reply({ ...order, status: 'paid' }));
    renderAt('/khoa-hoc/7?payment=success&orderCode=55&status=PAID');
    expect(await screen.findByRole('link', { name: 'Vào học ngay' })).toHaveAttribute('href', '/my-courses/7');
    expect(apiClient.post).toHaveBeenCalledWith('/payments/orders/55/confirm');
  });

  it('does not trust the browser address when the order is still unpaid', async () => {
    vi.mocked(apiClient.get).mockImplementation(() => reply(course));
    vi.mocked(apiClient.post).mockImplementation(() => reply(order));
    renderAt('/khoa-hoc/7?payment=success&orderCode=55&status=PAID');
    await waitFor(() => expect(apiClient.post).toHaveBeenCalled());
    expect(await screen.findByText(/chưa ghi nhận/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Vào học ngay' })).not.toBeInTheDocument();
  });

  it('notices the payment while the QR code is on screen, then stops asking', async () => {
    localStorage.setItem('user', '{"role":"student"}');
    let paid = false;
    vi.mocked(apiClient.get).mockImplementation(() => reply(course));
    vi.mocked(apiClient.post).mockImplementation((url: string) => reply(url.endsWith('/confirm') && paid ? { ...order, status: 'paid' } : order));
    renderAt('/khoa-hoc/7');
    const pay = await screen.findByRole('button', { name: /Thanh toán ngay/ });
    vi.useFakeTimers();
    await act(async () => { fireEvent.click(pay); });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(screen.queryByRole('link', { name: 'Vào học ngay' })).not.toBeInTheDocument();
    paid = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(screen.getByRole('link', { name: 'Vào học ngay' })).toBeInTheDocument();
    const calls = vi.mocked(apiClient.post).mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    expect(vi.mocked(apiClient.post).mock.calls.length).toBe(calls);
  });

  it('offers the course when it was already paid for', async () => {
    localStorage.setItem('user', '{"role":"student"}');
    vi.mocked(apiClient.get).mockImplementation(() => reply(course));
    vi.mocked(apiClient.post).mockImplementation(() => fail(409, 'Khóa học đã được thanh toán'));
    renderAt('/khoa-hoc/7');
    fireEvent.click(await screen.findByRole('button', { name: /Thanh toán ngay/ }));
    expect(await screen.findByRole('link', { name: 'Vào học ngay' })).toBeInTheDocument();
  });
});
