import { apiClient } from './apiClient';

export interface DashboardStats {
    totalTeachers: number;
    openCourses: number;
    revenueThisMonth: number;
    pendingRegistrations: number;
}

export const dashboardApi = {
    getStats: async (): Promise<DashboardStats> => {
        const response = await apiClient.get('/admin/dashboard/stats');
        return response.data.data;
    },
};
