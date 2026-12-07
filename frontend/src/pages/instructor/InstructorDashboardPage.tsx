import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { School, Users, BookOpen, BarChart, FileText } from 'lucide-react';

const InstructorDashboardPage: React.FC = () => {
    const userStr = localStorage.getItem('user');
    let user: any = null;
    try {
        user = userStr ? JSON.parse(userStr) : null;
    } catch {
        user = null;
    }

    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 60_000);
        return () => clearInterval(timer);
    }, []);

    const hour = now.getHours();
    const greeting = hour < 11 ? 'Chào buổi sáng' : hour < 14 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
    const displayName = (user?.fullName || user?.name || '').trim().split(' ').pop() || 'Giảng viên';
    const dateLabel = now.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
        + ' · ' + now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    const quickActions = [
        { name: 'Tạo khóa học', icon: <BookOpen size={24} />, bg: 'bg-blue-50', color: 'text-blue-600', link: '/instructor/courses' },
        { name: 'Quản lý học viên', icon: <Users size={24} />, bg: 'bg-emerald-50', color: 'text-emerald-600', link: '/instructor/students' },
        { name: 'Bài tập', icon: <FileText size={24} />, bg: 'bg-purple-50', color: 'text-purple-600', link: '/instructor/assignments' },
        { name: 'Xem doanh thu', icon: <BarChart size={24} />, bg: 'bg-indigo-50', color: 'text-indigo-600', link: '/instructor/revenue' },
    ];

    return (
        <div className="max-w-7xl mx-auto p-4 lg:p-8 space-y-8 pb-32">

            {/* Welcome Hero Card */}
            <section className="group relative isolate overflow-hidden rounded-3xl p-px shadow-xl shadow-orange-500/20 bg-[#E5664B] dark:bg-[#E5664B]/60 dark:shadow-black/40">
                <div className="relative overflow-hidden rounded-[calc(1.5rem-1px)] bg-[#E5664B] dark:bg-[#1f1411]">
                    {/* Ánh sáng nền chuyển động (tắt khi người dùng giảm chuyển động) */}
                    <div className="pointer-events-none absolute -top-28 -right-20 size-96 rounded-full bg-white/25 blur-3xl motion-safe:animate-orb-a dark:hidden"></div>
                    <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]"></div>

                    <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8 p-6 lg:p-10">
                        <div className="max-w-2xl space-y-5 text-center md:text-left">
                            <span className="inline-flex items-center gap-2 -translate-y-14 md:-translate-y-[60px] rounded-full border border-white/25 bg-white/15 px-[16px] py-[5px] text-[15.6px] font-semibold text-white backdrop-blur-sm">
                                {dateLabel}
                            </span>

                            <div>
                                <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-white drop-shadow-sm">
                                    {greeting}, <span className="dark:text-[#FF7A59]">{displayName}</span>
                                </h1>
                                <p className="mt-2 text-sm lg:text-base text-white/85 dark:text-white/70">
                                    Chào mừng bạn quay trở lại hệ thống quản lý giảng dạy. Bắt đầu một ngày làm việc hiệu quả nhé!
                                </p>
                            </div>
                        </div>

                        {/* Minh họa */}
                        <div className="hidden md:flex relative size-52 shrink-0 items-center justify-center">
                            <div className="absolute inset-0 rounded-full border border-white/20 motion-safe:animate-[spin_24s_linear_infinite] [border-style:dashed]"></div>
                            <div className="absolute inset-5 rounded-full bg-white/10 backdrop-blur-sm ring-1 ring-white/25 dark:bg-white/5"></div>
                            <div className="absolute size-28 rounded-full bg-white/20 opacity-30 motion-safe:animate-ping"></div>
                            <School size={84} strokeWidth={1.6} className="relative z-10 text-white drop-shadow-lg transition-transform duration-500 group-hover:scale-110" />
                        </div>
                    </div>
                </div>
            </section>

            {/* Quick Actions */}
            <div>
                <h2 className="text-lg font-bold text-[#1F2937] mb-4">Thao tác nhanh</h2>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {quickActions.map((action) => (
                        <Link
                            key={action.link}
                            to={action.link}
                            className="bg-white rounded-2xl p-4 shadow-sm border border-[#E5E7EB] hover:-translate-y-1.5 hover:shadow-md transition-all duration-300 flex flex-col items-center justify-center text-center gap-3"
                        >
                            <div className={`p-3 rounded-xl ${action.bg} ${action.color}`}>
                                {action.icon}
                            </div>
                            <span className="text-sm font-medium text-gray-700">{action.name}</span>
                        </Link>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default InstructorDashboardPage;
