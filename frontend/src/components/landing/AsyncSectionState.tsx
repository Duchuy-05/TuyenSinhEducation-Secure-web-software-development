import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type AsyncStatus = 'loading' | 'error' | 'empty' | 'success';
type Props = { status: AsyncStatus; title: string; onRetry?: () => void; children?: ReactNode; emptyAction?: { label: string; href: string } };

const skeletonClass = 'h-72 animate-skeleton rounded-2xl bg-[linear-gradient(100deg,#e6ecea_30%,#f3f6f5_50%,#e6ecea_70%)] bg-[length:200%_100%] motion-reduce:animate-none dark:bg-[linear-gradient(100deg,#161f1e_30%,#1f2b2a_50%,#161f1e_70%)]';
const stateClass = 'rounded-2xl border border-dashed border-black/25 px-6 py-14 text-center dark:border-white/20';

export default function AsyncSectionState({ status, title, onRetry, children, emptyAction }: Props) {
  if (status === 'success') return <>{children}</>;
  if (status === 'loading') {
    return (
      <div className="grid gap-[22px] sm:grid-cols-2 lg:grid-cols-3" role="status" aria-busy="true">
        <span className={skeletonClass} />
        <span className={skeletonClass} />
        <span className={`${skeletonClass} hidden lg:block`} />
        <span className="sr-only">Đang tải {title}</span>
      </div>
    );
  }
  if (status === 'error') {
    return (
      <div className={stateClass} role="alert">
        <p className="mb-4 mt-0">Không thể tải {title.toLowerCase()} lúc này.</p>
        {onRetry && (
          <button className="cursor-pointer rounded-[10px] border-0 bg-brand px-5 py-2.5 font-bold text-[#17201f] transition-colors hover:bg-white" type="button" onClick={onRetry}>
            Thử lại
          </button>
        )}
      </div>
    );
  }
  return (
    <div className={stateClass}>
      <p className="mb-4 mt-0">Chưa có {title.toLowerCase()} để hiển thị.</p>
      {emptyAction && <Link className="font-semibold text-brand underline underline-offset-4" to={emptyAction.href}>{emptyAction.label}</Link>}
    </div>
  );
}
