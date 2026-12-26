import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { myCourseApi } from '../../services/my-course.api';
import type { MyCourseContent } from '../../services/my-course.api';
import LessonBlock from './LessonBlock';

interface LoadError { status?: number; message: string }

const StudentCoursesDetailPage: React.FC = () => {
    const { id = '' } = useParams<{ id: string }>();
    const [searchParams, setSearchParams] = useSearchParams();
    const [course, setCourse] = useState<MyCourseContent | null>(null);
    const [error, setError] = useState<LoadError | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [hasSaveError, setHasSaveError] = useState(false);
    const topRef = useRef<HTMLDivElement>(null);
    const latestId = useRef(id);

    const load = useCallback(async () => {
        latestId.current = id;
        setCourse(null);
        setError(null);
        try {
            const data = await myCourseApi.getContent(id);
            if (latestId.current === id) setCourse(data);
        } catch (err: unknown) {
            const response = (err as { response?: { status?: number; data?: { message?: string } } })?.response;
            if (latestId.current === id) setError({ status: response?.status, message: response?.data?.message || 'Không tải được khóa học.' });
        }
    }, [id]);

    useEffect(() => { load(); }, [load]);

    const backLink = (
        <Link to="/my-courses" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-[#E5664B]">
            <ArrowLeft size={16} /> Khóa học của tôi
        </Link>
    );

    if (error) {
        return (
            <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
                {backLink}
                <div className="bg-white rounded-xl border border-[#E5E7EB] p-12 text-center">
                    <p className="text-lg font-semibold text-[#1F2937] mb-5">{error.message}</p>
                    {error.status === 403 ? (
                        <Link to={`/khoa-hoc/${id}`} className="inline-block bg-[#E5664B] hover:bg-[#d6553a] text-white font-medium py-2.5 px-6 rounded-lg text-sm">
                            Xem trang khóa học
                        </Link>
                    ) : (
                        <button type="button" onClick={load} className="bg-[#E5664B] hover:bg-[#d6553a] text-white font-medium py-2.5 px-6 rounded-lg text-sm cursor-pointer">
                            Thử lại
                        </button>
                    )}
                </div>
            </div>
        );
    }

    if (!course) return <p className="text-gray-500 text-center py-16">Đang tải khóa học...</p>;

    // Bài đang học nằm trên địa chỉ trang (?bai=...) để tải lại trang không bị quay về bài đầu.
    const lessons = course.units.flatMap((unit) => unit.lessons);
    const currentIndex = Math.max(0, lessons.findIndex((lesson) => lesson.id === searchParams.get('bai')));
    const lesson = lessons[currentIndex];
    const isCompleted = (lessonId: string) => course.completedLessonIds.includes(lessonId);
    const completedCount = lessons.filter((item) => isCompleted(item.id)).length;

    const toggleCompleted = async (lessonId: string) => {
        const completed = !isCompleted(lessonId);
        setIsSaving(true);
        setHasSaveError(false);
        try {
            await myCourseApi.setLessonCompleted(id, lessonId, completed);
            setCourse((current) => current && current.id === course.id ? {
                ...current,
                completedLessonIds: completed
                    ? [...current.completedLessonIds, lessonId]
                    : current.completedLessonIds.filter((item) => item !== lessonId),
            } : current);
        } catch (err) {
            console.error('Lỗi lưu tiến độ học:', err);
            setHasSaveError(true);
        } finally {
            setIsSaving(false);
        }
    };

    const openLesson = (lessonId: string) => {
        setHasSaveError(false);
        setSearchParams({ bai: lessonId }, { replace: true });
        topRef.current?.scrollIntoView?.({ block: 'start' });
    };

    return (
        <div ref={topRef} className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
            <div className="space-y-2">
                {backLink}
                <h1 className="text-2xl font-bold text-[#1F2937] break-words">{course.title}</h1>
                {course.teacher?.fullName && <p className="text-sm text-gray-500">Giảng viên: {course.teacher.fullName}</p>}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
                <article className="bg-white rounded-2xl border border-[#E5E7EB] p-5 lg:p-8 min-w-0">
                    {lesson ? (
                        <>
                            <h2 className="text-xl font-bold text-[#1F2937] mb-6 break-words">{lesson.title}</h2>
                            <div className="space-y-6">
                                {lesson.blocks.length
                                    ? lesson.blocks.map((block) => <LessonBlock key={`${lesson.id}-${block.id}`} courseId={id} block={block} />)
                                    : <p className="text-gray-500">Bài học này chưa có nội dung.</p>}
                            </div>
                            <div className="mt-10 text-center">
                                <button
                                    type="button"
                                    aria-pressed={isCompleted(lesson.id)}
                                    disabled={isSaving}
                                    onClick={() => toggleCompleted(lesson.id)}
                                    className={`inline-flex items-center gap-2 font-medium py-2.5 px-6 rounded-lg text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${isCompleted(lesson.id) ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-[#E5664B] hover:bg-[#d6553a] text-white'}`}
                                >
                                    <CheckCircle size={16} /> {isCompleted(lesson.id) ? 'Đã hoàn thành bài học' : 'Đánh dấu hoàn thành'}
                                </button>
                                {hasSaveError && <p role="alert" className="mt-2 text-sm text-red-600">Chưa lưu được, vui lòng thử lại.</p>}
                            </div>
                            <div className="flex justify-between gap-3 mt-6 pt-5 border-t border-gray-100">
                                <button
                                    type="button"
                                    disabled={currentIndex === 0}
                                    onClick={() => openLesson(lessons[currentIndex - 1].id)}
                                    className="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-[#E5664B] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <ChevronLeft size={16} /> Bài trước
                                </button>
                                <button
                                    type="button"
                                    disabled={currentIndex === lessons.length - 1}
                                    onClick={() => openLesson(lessons[currentIndex + 1].id)}
                                    className="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-[#E5664B] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Bài tiếp theo <ChevronRight size={16} />
                                </button>
                            </div>
                        </>
                    ) : (
                        <p className="text-gray-500">Khóa học này chưa có bài học trực tuyến.</p>
                    )}
                </article>

                <nav aria-label="Nội dung khóa học" className="bg-white rounded-2xl border border-[#E5E7EB] p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-120px)] overflow-y-auto">
                    <h2 className="font-bold text-[#1F2937]">Nội dung khóa học</h2>
                    <p className="text-xs text-gray-500 mt-1 mb-3">Đã hoàn thành {completedCount}/{lessons.length} bài</p>
                    {course.units.map((unit) => (
                        <div key={unit.id} className="mb-4">
                            <h3 className="text-sm font-semibold text-gray-600 mb-1 break-words">{unit.title}</h3>
                            {unit.description && <p className="text-sm text-gray-500 whitespace-pre-wrap break-words">{unit.description}</p>}
                            {unit.lessons.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    aria-current={item.id === lesson?.id ? 'true' : undefined}
                                    onClick={() => openLesson(item.id)}
                                    className={`w-full text-left text-sm px-3 py-2 rounded-lg cursor-pointer break-words ${item.id === lesson?.id ? 'bg-orange-50 text-[#E5664B] font-semibold' : 'text-gray-600 hover:bg-gray-50'}`}
                                >
                                    {isCompleted(item.id) && <CheckCircle size={14} aria-label="Đã hoàn thành" className="inline mr-1.5 text-emerald-600" />}
                                    {item.title}
                                    {item.duration && <span className="ml-2 text-xs text-gray-400">{item.duration}</span>}
                                </button>
                            ))}
                        </div>
                    ))}
                </nav>
            </div>
        </div>
    );
};

export default StudentCoursesDetailPage;
