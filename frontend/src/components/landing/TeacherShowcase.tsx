import { useCallback, useEffect, useState } from 'react';
import { teacherApi, type Teacher } from '../../services/teacher.api';
import fallbackImage from '../../assets/course-fallback.svg';
import AsyncSectionState, { type AsyncStatus } from './AsyncSectionState';

export default function TeacherShowcase({ loadTeachers = teacherApi.getAllTeachers }: { loadTeachers?: () => Promise<Teacher[]> }) {
  const [status, setStatus] = useState<AsyncStatus>('loading');
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const list = await loadTeachers();
      const safe = Array.isArray(list) ? list : [];
      setTeachers(safe);
      setStatus(safe.length ? 'success' : 'empty');
    } catch {
      setStatus('error');
    }
  }, [loadTeachers]);
  useEffect(() => { void load(); }, [load]);

  return (
    <section id="teachers" className="border-y border-black/10 bg-[#edf1ef] px-[clamp(22px,5vw,64px)] py-[clamp(64px,9vw,112px)] font-body text-[#111a18] dark:border-white/10 dark:bg-ink-900 dark:text-[#eef3f0]" aria-labelledby="teachers-title">
      <div className="mx-auto max-w-[1160px]">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-3 mt-0 font-display text-xs font-semibold uppercase leading-none tracking-[0.14em] text-[#d6401a] dark:text-brand">Người đồng hành</p>
            <h2 id="teachers-title" className="m-0 scroll-mt-24 font-display text-[clamp(30px,4.6vw,52px)] font-bold leading-[1.05] tracking-[-0.035em]">
              Đội ngũ <span className="bg-gradient-to-r from-[#e0431a] to-[#ff7a4d] bg-clip-text text-transparent dark:from-brand dark:to-brand-soft">giảng viên</span>
            </h2>
          </div>
          <a className="font-semibold text-inherit underline decoration-current/45 underline-offset-[6px] hover:decoration-current" href="#lien-he">Liên hệ tư vấn</a>
        </div>

        <AsyncSectionState status={status} title="Giảng viên" onRetry={load} emptyAction={{ label: 'Liên hệ tư vấn', href: '/lien-he' }}>
          <div className="grid gap-[22px] sm:grid-cols-2 lg:grid-cols-4">
            {teachers.map((teacher) => (
              <article className="rounded-2xl border border-black/10 bg-white px-[22px] py-6 text-center transition duration-200 hover:-translate-y-1 hover:border-brand/55 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-white/10 dark:bg-ink-850" key={teacher.id}>
                <img
                  className="mx-auto mb-4 block size-28 rounded-full border-[3px] border-brand/50 bg-[#e1e8e5] object-cover dark:bg-[#1d2827]"
                  src={teacher.avatarUrl || fallbackImage}
                  alt={teacher.fullName}
                  loading="lazy"
                  onError={(event) => { event.currentTarget.src = fallbackImage; }}
                />
                <h3 className="mb-1 mt-0 font-display text-[19px] font-bold leading-tight tracking-[-0.02em]">{teacher.fullName}</h3>
                {(teacher.title || teacher.specialization) && <p className="mb-3 mt-0 text-[13px] font-semibold text-[#d6401a] dark:text-brand">{teacher.title || teacher.specialization}</p>}
                {teacher.experience && <p className="mb-1.5 mt-0 text-[13.5px] opacity-70">Kinh nghiệm: {teacher.experience}</p>}
                {teacher.bio && <p className="mb-1.5 mt-0 line-clamp-3 text-[13.5px] opacity-70">{teacher.bio}</p>}
              </article>
            ))}
          </div>
        </AsyncSectionState>
      </div>
    </section>
  );
}
