import { BookOpen, Clock, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import fallbackImage from '../../assets/course-fallback.svg';
import type { CourseCardViewModel } from './courseViewModel';

export default function CourseProductCard({ course }: { course: CourseCardViewModel }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white transition duration-200 hover:-translate-y-1 hover:border-brand/55 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-white/10 dark:bg-ink-850">
      <img
        className="block aspect-[16/10] w-full bg-[#e1e8e5] object-cover dark:bg-[#1d2827]"
        src={course.imageUrl || fallbackImage}
        alt={`Khóa học ${course.title}`}
        loading="lazy"
        onError={(event) => { event.currentTarget.src = fallbackImage; }}
      />
      <div className="flex flex-1 flex-col px-[22px] pb-[22px] pt-5">
        {course.category && (
          <p className="mb-2 mt-0 font-display text-[11px] font-semibold uppercase leading-none tracking-[0.12em] text-[#d6401a] dark:text-brand">
            {course.category}
          </p>
        )}
        <h3 className="mb-2 mt-0 font-display text-xl font-bold leading-tight tracking-[-0.02em]">
          <Link to={`/khoa-hoc/${course.id}`} className="text-inherit no-underline hover:text-brand">{course.title}</Link>
        </h3>
        {(course.outcome || course.description) && (
          <p className="mb-4 mt-0 line-clamp-3 text-sm opacity-70">{course.outcome || course.description}</p>
        )}
        <ul className="m-0 mb-[18px] flex list-none flex-wrap gap-x-3.5 gap-y-1.5 p-0 text-[13px] opacity-60">
          {course.duration && <li className="inline-flex items-center gap-1.5"><Clock aria-hidden="true" size={14} /><span className="sr-only">Thời lượng: </span>{course.duration}</li>}
          {course.curriculumCount > 0 && <li className="inline-flex items-center gap-1.5"><BookOpen aria-hidden="true" size={14} /><span className="sr-only">Nội dung: </span>{course.curriculumCount} chương</li>}
          {course.teacherName && <li className="inline-flex items-center gap-1.5"><UserRound aria-hidden="true" size={14} /><span className="sr-only">Giảng viên: </span>{course.teacherName}</li>}
        </ul>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-black/10 pt-4 dark:border-white/10">
          {course.priceLabel && (
            <p className="m-0 font-display text-xl font-bold leading-none">
              {course.priceLabel}
              {course.originalPriceLabel && <del className="ml-2 font-body text-[13px] font-normal opacity-50">{course.originalPriceLabel}</del>}
            </p>
          )}
          <Link to={`/khoa-hoc/${course.id}`} className="whitespace-nowrap text-sm font-semibold text-[#d6401a] no-underline hover:underline hover:underline-offset-4 dark:text-brand">
            Xem khóa học <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
