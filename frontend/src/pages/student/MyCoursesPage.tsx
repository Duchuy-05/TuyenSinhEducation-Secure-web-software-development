import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, PlayCircle, Search, User } from 'lucide-react';
import { useMyCourses } from './useMyCourses';

const primaryButton = 'inline-block bg-[#E5664B] hover:bg-[#d6553a] text-white font-medium py-2.5 px-6 rounded-lg text-sm transition-colors text-center cursor-pointer';

const MyCoursesPage: React.FC = () => {
    const { courses, isLoading, hasError, reload } = useMyCourses();
    const [searchTerm, setSearchTerm] = useState('');

    const keyword = searchTerm.trim().toLowerCase();
    const filteredCourses = courses.filter((course) => course.title.toLowerCase().includes(keyword));

    const renderContent = () => {
        if (isLoading) return <p className="text-gray-500 text-center py-16">Đang tải khóa học của bạn...</p>;

        if (hasError) {
            return (
                <div className="bg-white rounded-xl border border-[#E5E7EB] p-12 text-center">
                    <p className="text-gray-600 mb-4">Không tải được khóa học của bạn.</p>
                    <button type="button" onClick={reload} className={primaryButton}>Thử lại</button>
                </div>
            );
        }

        if (!courses.length) {
            return (
                <div className="bg-white rounded-xl border border-[#E5E7EB] p-12 flex flex-col items-center text-center">
                    <BookOpen size={56} className="text-[#E5664B] opacity-50 mb-4" />
                    <h3 className="text-xl font-bold text-[#1F2937] mb-2">Bạn chưa có khóa học nào</h3>
                    <p className="text-gray-500 mb-6 max-w-md">Khóa học sẽ xuất hiện ở đây ngay sau khi thanh toán thành công.</p>
                    <Link to="/danh-muc-khoa-hoc" className={primaryButton}>Khám phá khóa học</Link>
                </div>
            );
        }

        if (!filteredCourses.length) return <p className="text-gray-500 text-center py-16">Không có khóa học nào khớp với từ khóa.</p>;

        return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {filteredCourses.map((course) => (
                    <div key={course.id} className="bg-white rounded-2xl shadow-sm border border-[#E5E7EB] overflow-hidden hover:shadow-lg transition-shadow flex flex-col">
                        <div className="aspect-video bg-orange-50 flex items-center justify-center overflow-hidden">
                            {course.imageUrl
                                ? <img src={course.imageUrl} alt="" className="w-full h-full object-cover" />
                                : <BookOpen size={40} className="text-[#E5664B] opacity-50" />}
                        </div>
                        <div className="p-5 flex flex-col flex-1">
                            {course.category && <span className="text-xs font-semibold text-[#E5664B] mb-1">{course.category}</span>}
                            <h3 className="font-bold text-[#1F2937] text-base mb-3 line-clamp-2 leading-snug">{course.title}</h3>
                            <div className="mt-auto space-y-1.5 text-sm text-gray-500 mb-4">
                                {course.teacher?.fullName && (
                                    <p className="flex items-center gap-1.5"><User size={14} /> {course.teacher.fullName}</p>
                                )}
                                {course.lessonCount > 0 && (
                                    <p className="flex items-center gap-1.5"><PlayCircle size={14} /> {course.lessonCount} bài học</p>
                                )}
                            </div>
                            <Link to={`/my-courses/${course.id}`} className={primaryButton}>Vào học</Link>
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    return (
        <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-bold text-[#1F2937]">Khóa học của tôi</h1>
                    <p className="text-gray-500 mt-2 text-sm lg:text-base">Các khóa học bạn đã sở hữu.</p>
                </div>
                {courses.length > 0 && (
                    <div className="relative w-full md:w-64">
                        <input
                            type="text"
                            placeholder="Tìm kiếm khóa học..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 border border-[#E5E7EB] rounded-lg text-sm bg-white focus:outline-none focus:border-[#E5664B] focus:ring-1 focus:ring-[#E5664B]"
                        />
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    </div>
                )}
            </div>
            {renderContent()}
        </div>
    );
};

export default MyCoursesPage;
