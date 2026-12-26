import { useCallback, useEffect, useState } from 'react';
import { myCourseApi } from '../../services/my-course.api';
import type { MyCourse } from '../../services/my-course.api';

// Tải danh sách khóa học mà học viên đang sở hữu.
export const useMyCourses = () => {
    const [courses, setCourses] = useState<MyCourse[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [hasError, setHasError] = useState(false);

    const reload = useCallback(async () => {
        setIsLoading(true);
        setHasError(false);
        try {
            setCourses(await myCourseApi.getMyCourses());
        } catch (error) {
            console.error('Lỗi tải khóa học của tôi:', error);
            setHasError(true);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => { reload(); }, [reload]);

    return { courses, isLoading, hasError, reload };
};
