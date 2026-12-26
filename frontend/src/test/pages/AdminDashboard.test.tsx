import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminDashboard from '../../pages/admin/AdminDashboard';
import { dashboardApi } from '../../services/dashboard.api';

vi.mock('../../services/dashboard.api', () => ({ dashboardApi: { getStats: vi.fn() } }));

describe('AdminDashboard stats', () => {
  beforeEach(() => { vi.mocked(dashboardApi.getStats).mockReset(); });

  it('shows the figures returned by the API', async () => {
    vi.mocked(dashboardApi.getStats).mockResolvedValue({
      totalTeachers: 1234, openCourses: 0, revenueThisMonth: 2500000, pendingRegistrations: 7,
    });
    render(<AdminDashboard />);
    expect(await screen.findByText('1.234')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('2.500.000₫')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
  });

  it('reports a failure instead of showing made-up figures', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(dashboardApi.getStats).mockRejectedValue(new Error('network'));
    render(<AdminDashboard />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(4);
  });
});
