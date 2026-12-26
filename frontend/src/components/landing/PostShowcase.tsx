import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { postApi, type Post } from '../../services/post.api';
import fallbackImage from '../../assets/course-fallback.svg';
import AsyncSectionState, { type AsyncStatus } from './AsyncSectionState';

// Backend trả bài mới nhất trước; trang chủ chỉ hiện vài bài, xem đủ ở /posts.
const MAX_POSTS = 3;

export default function PostShowcase({ loadPosts = postApi.getAllPublishedPosts }: { loadPosts?: () => Promise<Post[]> }) {
  const [status, setStatus] = useState<AsyncStatus>('loading');
  const [posts, setPosts] = useState<Post[]>([]);
  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const list = await loadPosts();
      const safe = Array.isArray(list) ? list.slice(0, MAX_POSTS) : [];
      setPosts(safe);
      setStatus(safe.length ? 'success' : 'empty');
    } catch {
      setStatus('error');
    }
  }, [loadPosts]);
  useEffect(() => { void load(); }, [load]);

  return (
    <section id="posts" className="bg-[#f6f8f7] px-[clamp(22px,5vw,64px)] py-[clamp(64px,9vw,112px)] font-body text-[#111a18] dark:bg-ink-950 dark:text-[#eef3f0]" aria-labelledby="posts-title">
      <div className="mx-auto max-w-[1160px]">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-3 mt-0 font-display text-xs font-semibold uppercase leading-none tracking-[0.14em] text-[#d6401a] dark:text-brand">Kiến thức &amp; chia sẻ</p>
            <h2 id="posts-title" className="m-0 scroll-mt-24 font-display text-[clamp(30px,4.6vw,52px)] font-bold leading-[1.05] tracking-[-0.035em]">
              Bài viết <span className="bg-gradient-to-r from-[#e0431a] to-[#ff7a4d] bg-clip-text text-transparent dark:from-brand dark:to-brand-soft">mới nhất</span>
            </h2>
          </div>
          <Link className="font-semibold text-inherit underline decoration-current/45 underline-offset-[6px] hover:decoration-current" to="/posts">Xem tất cả bài viết</Link>
        </div>

        <AsyncSectionState status={status} title="Bài viết" onRetry={load}>
          <div className="grid gap-[22px] sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <Link
                className="group flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-inherit no-underline transition duration-200 hover:-translate-y-1 hover:border-brand/55 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-white/10 dark:bg-ink-850"
                key={post.id}
                to={`/posts/${post.slug}`}
              >
                <img
                  className="block aspect-video w-full bg-[#e1e8e5] object-cover dark:bg-[#1d2827]"
                  src={post.thumbnailUrl || fallbackImage}
                  alt=""
                  loading="lazy"
                  onError={(event) => { event.currentTarget.src = fallbackImage; }}
                />
                <div className="flex flex-1 flex-col px-[22px] py-5">
                  <p className="mb-2 mt-0 text-[13px] opacity-70">
                    {new Date(post.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                    {post.authorName && ` · ${post.authorName}`}
                  </p>
                  <h3 className="mb-2 mt-0 line-clamp-2 font-display text-[19px] font-bold leading-tight tracking-[-0.02em]">{post.title}</h3>
                  {post.shortDesc && <p className="mb-4 mt-0 line-clamp-3 text-[13.5px] opacity-70">{post.shortDesc}</p>}
                  <span className="mt-auto text-[13.5px] font-semibold text-[#d6401a] dark:text-brand">Đọc tiếp →</span>
                </div>
              </Link>
            ))}
          </div>
        </AsyncSectionState>
      </div>
    </section>
  );
}
