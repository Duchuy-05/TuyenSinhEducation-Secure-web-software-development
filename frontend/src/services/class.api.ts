import { apiClient } from './apiClient';

interface ApiEnvelope<T> {
    status: number;
    message: string;
    data: T;
}

const unwrapData = <T>(response: { data: ApiEnvelope<T> }): T => {
    if (response.data.status >= 400) {
        throw new Error(response.data.message);
    }
    return response.data.data;
};

export interface StudentUser {
    id: number;
    fullName: string;
    email: string;
    phone?: string | null;
    avatarUrl?: string | null;
    role: 'student' | 'admin' | 'teacher';
    isVerified?: boolean;
}

export interface Enrollment {
    id: number;
    classId: number;
    userId: number;
    enrolledAt: string;
    status: string;
    user?: StudentUser;

    class: {
        id: number;
        className: string;
        courseId: number;
        teacherId: number;
        startDate: string;
        endDate: string;
        maxStudents: number;
        status: "upcoming" | "ongoing" | "completed";

        course: {
            id: number;
            title: string;
            shortDesc: string;
            imageUrl: string;
            duration: string;
            format: string;
        };

        teacher: {
            id: number;
            fullName: string;
            avatarUrl: string;
        };
    };
}

export interface ClassSchedule {
    id: number;
    classId: number;
    sessionTitle: string;
    sessionNumber: number;
    startTime: string;
    endTime: string;
    location: string;
    status: "upcoming" | "ongoing" | "completed";
}

export const classApi = {
    getMyClasses : async (_userId?: number): Promise<Enrollment[]> => {
        const response = await apiClient.get('/class-enrollments/myclasses');
        return unwrapData(response);
    },

    getClassSchedule: async (classId: number): Promise<ClassSchedule[]> => {
        const response = await apiClient.get(`/schedules?classId=${classId}`);
        return unwrapData(response);
    }

}
