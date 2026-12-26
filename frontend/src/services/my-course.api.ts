import { apiClient } from './apiClient';

export interface MyCourse {
    id: number;
    title: string;
    category?: string;
    imageUrl?: string;
    lessonCount: number;
    teacher?: { fullName: string } | null;
}

export type LearnerBlock =
    | { id: string; type: 'text'; data: { content: string } }
    | { id: string; type: 'video' | 'image'; data: { url: string } }
    | { id: string; type: 'quiz'; data: { question: string; options: string[] } };

export interface LearnerLesson {
    id: string;
    title: string;
    duration: string;
    blocks: LearnerBlock[];
}

export interface LearnerUnit {
    id: string;
    title: string;
    description?: string;
    lessons: LearnerLesson[];
}

export interface MyCourseContent extends Omit<MyCourse, 'lessonCount'> {
    units: LearnerUnit[];
}

export const myCourseApi = {
    // Các khóa học đang sở hữu
    getMyCourses: async (): Promise<MyCourse[]> => {
        const response = await apiClient.get('/my-courses');
        return response.data.data;
    },

    // Nội dung để học, server chỉ trả về khi người dùng sở hữu khóa học
    getContent: async (courseId: string): Promise<MyCourseContent> => {
        const response = await apiClient.get(`/my-courses/${courseId}`);
        return response.data.data;
    },

    // Chấm một câu trắc nghiệm ở server
    checkQuiz: async (courseId: string, blockId: string, answer: number): Promise<boolean> => {
        const response = await apiClient.post(`/my-courses/${courseId}/quiz-answers`, { blockId, answer });
        return response.data.data.correct;
    },
};
