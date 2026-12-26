// file lọc danh mục khóa học từ DB
import { useEffect, useState } from 'react';
import { courseApi, instructorCourseApi } from '../../../../services/course.api';

export const useCategories = () => {
    const [categories, setCategories] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchCategories = async () => {
            try {
                setIsLoading(true);
                // Gồm cả khóa học của chính giảng viên, vì danh mục mới có thể chỉ nằm trong bản nháp.
                const results = await Promise.allSettled([courseApi.getAllCourses(), instructorCourseApi.getLecturerCourses()]);
                const courses = results.flatMap((result) => {
                    if (result.status === 'fulfilled') return result.value;
                    console.error('Lỗi khi tải danh sách danh mục:', result.reason);
                    return [];
                });
                setCategories(Array.from(new Set(courses.map((c) => c.category).filter(Boolean))));
            } finally {
                setIsLoading(false);
            }
        };
        fetchCategories();
    }, []);

    return { categories, isLoading };
};