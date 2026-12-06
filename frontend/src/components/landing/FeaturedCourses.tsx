import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { courseApi, type Course } from '../../services/course.api';
import AsyncSectionState, { type AsyncStatus } from './AsyncSectionState';
import CourseProductCard from './CourseProductCard';
import { isPublishedCourse, toCourseCardViewModel } from './courseViewModel';

export const FEATURED_COURSE_PAGE_SIZE = 3;

export function getFeaturedCoursePage<T>(items: T[], requestedPage: number, pageSize = FEATURED_COURSE_PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const start = (page - 1) * pageSize;
  return { page, totalPages, items: items.slice(start, start + pageSize) };
}

const arrowButton = 'size-11 cursor-pointer rounded-full border border-black/25 bg-transparent text-lg text-inherit transition-colors hover:enabled:border-brand hover:enabled:text-brand disabled:cursor-not-allowed disabled:opacity-30 dark:border-white/30';

export default function FeaturedCourses({ loadCourses = courseApi.getAllCourses, onSettled }: { loadCourses?: () => Promise<Course[]>; onSettled?: () => void }) {
  const [status, setStatus] = useState<AsyncStatus>('loading');
  const [courses, setCourses] = useState<Course[]>([]);
  const [page, setPage] = useState(1);
  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const result = await loadCourses();
      const safe = Array.isArray(result) ? result.filter(isPublishedCourse) : [];
      setCourses(safe);
      setPage(1);
      setStatus(safe.length ? 'success' : 'empty');
    } catch {
      setStatus('error');
    } finally {
      onSettled?.();
    }
  }, [loadCourses, onSettled]);
  useEffect(() => { void load(); }, [load]);
  const coursePage = getFeaturedCoursePage(courses, page);
  const hasMultiplePages = status === 'success' && coursePage.totalPages > 1;

  return (
    <section id="courses" className="bg-[#f6f8f7] px-[clamp(22px,5vw,64px)] py-[clamp(64px,9vw,112px)] font-body text-[#111a18] dark:bg-ink-950 dark:text-[#eef3f0]" aria-labelledby="featured-courses-title">
      <div className="mx-auto max-w-[1160px]">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-3 mt-0 font-display text-xs font-semibold uppercase leading-none tracking-[0.14em] text-[#d6401a] dark:text-brand">Học qua dự án</p>
            <h2 id="featured-courses-title" className="m-0 scroll-mt-24 font-display text-[clamp(30px,4.6vw,52px)] font-bold leading-[1.05] tracking-[-0.035em]">
              Khóa học <span className="bg-gradient-to-r from-[#e0431a] to-[#ff7a4d] bg-clip-text text-transparent dark:from-brand dark:to-brand-soft">nổi bật</span>
            </h2>
          </div>
          <Link className="font-semibold text-inherit underline decoration-current/45 underline-offset-[6px] hover:decoration-current" to="/danh-muc-khoa-hoc">Xem tất cả khóa học</Link>
        </div>

        <AsyncSectionState status={status} title="Khóa học" onRetry={load} emptyAction={{ label: 'Xem tất cả khóa học', href: '/danh-muc-khoa-hoc' }}>
          <div className="grid gap-[22px] sm:grid-cols-2 lg:grid-cols-3" key={coursePage.page}>
            {coursePage.items.map(toCourseCardViewModel).map((course) => <CourseProductCard key={course.id} course={course} />)}
          </div>
          {hasMultiplePages && (
            <nav className="mt-9 flex items-center justify-center gap-[18px] text-sm" aria-label="Phân trang khóa học nổi bật">
              <button type="button" className={arrowButton} onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={coursePage.page === 1} aria-label="Khóa học trước">←</button>
              <p className="m-0 opacity-85" aria-live="polite">Trang {coursePage.page} / {coursePage.totalPages}</p>
              <button type="button" className={arrowButton} onClick={() => setPage((current) => Math.min(coursePage.totalPages, current + 1))} disabled={coursePage.page === coursePage.totalPages} aria-label="Khóa học tiếp theo">→</button>
            </nav>
          )}
        </AsyncSectionState>
      </div>
    </section>
  );
}
