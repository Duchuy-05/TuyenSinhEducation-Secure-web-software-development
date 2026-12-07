import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, LogOut, Menu, UserRound, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../services/api';
import { useDismissibleLayer } from './landing/useDismissibleLayer';
import { supportsDarkTheme } from '../hooks/useTheme';
import ThemeToggle from './ThemeToggle';

interface StoredUser { name?: string; fullName?: string; email?: string }

const links = [
  { label: 'Khóa học', href: '/danh-muc-khoa-hoc' },
  { label: 'Lộ trình', href: '/#learning-paths' },
  { label: 'Giảng viên', href: '/#teachers' },
  { label: 'Liên hệ', href: '/lien-he' },
];

const SCROLL_SURFACE_THRESHOLD = 8;

const readStoredUser = (): StoredUser | null => {
  const value = localStorage.getItem('user');
  if (!value) return null;
  try { return JSON.parse(value) as StoredUser; }
  catch { localStorage.removeItem('user'); return null; }
};

const focusRing = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand focus-visible:rounded-lg';
const menuItem = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-inherit hover:bg-black/5 dark:hover:bg-white/10';

const Navbar = () => {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(() => window.scrollY > SCROLL_SURFACE_THRESHOLD);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileLayerRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const accountLayerRef = useRef<HTMLDivElement>(null);
  useEffect(() => setUser(readStoredUser()), []);
  useEffect(() => {
    const updateScrollSurface = () => setIsScrolled(window.scrollY > SCROLL_SURFACE_THRESHOLD);
    updateScrollSurface();
    window.addEventListener('scroll', updateScrollSurface, { passive: true });
    return () => window.removeEventListener('scroll', updateScrollSurface);
  }, []);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const closeAccount = useCallback(() => setAccountOpen(false), []);
  useDismissibleLayer({ open: mobileOpen, onClose: closeMobile, triggerRef: mobileTriggerRef, layerRef: mobileLayerRef, lockScroll: true, trapFocus: true });
  useDismissibleLayer({ open: accountOpen, onClose: closeAccount, triggerRef: accountTriggerRef, layerRef: accountLayerRef });

  const handleLogout = async () => {
    try { await authApi.logout(); }
    catch (error) { console.error('Không thể gọi API đăng xuất:', error); }
    localStorage.removeItem('user');
    setUser(null);
    navigate('/login');
  };

  const fullName = user?.name || user?.fullName || 'Người dùng';
  const nameParts = fullName.trim().split(/\s+/);
  const initial = nameParts[nameParts.length - 1]?.charAt(0).toUpperCase() || 'U';

  return (
    <header
      data-scrolled={isScrolled ? 'true' : 'false'}
      className={`fixed inset-x-0 top-0 z-[1000] border-b font-display text-[15px] leading-snug text-[#111a18] backdrop-blur-[14px] backdrop-saturate-150 transition-colors duration-200 dark:text-[#eef3f0] ${
        isScrolled
          ? 'border-black/10 bg-[#f6f8f7]/80 dark:border-white/10 dark:bg-ink-950/75'
          : 'border-transparent bg-[#f6f8f7]/60 dark:bg-ink-950/50'
      }`}
    >
      <nav className="grid h-16 grid-cols-[1fr_auto] items-center gap-6 px-[clamp(22px,2.5vw,48px)] md:grid-cols-[1fr_auto_1fr]" aria-label="Điều hướng chính">
        <Link
          to="/"
          aria-label="Đức Huy Education — Trang chủ"
          onClick={() => window.scrollTo(0, 0)}
          className={`justify-self-start whitespace-nowrap text-[23px] font-medium tracking-[-0.03em] text-inherit no-underline md:ml-[15px] md:text-[26px] ${focusRing}`}
        >
          <span className="font-bold text-brand">Đức Huy</span> Education
        </Link>

        <ul
          aria-label="Liên kết chính"
          className="m-0 hidden list-none gap-1.5 rounded-full border border-black/15 bg-white/85 p-1 md:flex dark:border-white/15 dark:bg-white/[0.06]"
        >
          {links.map((item) => (
            <li key={item.href}>
              <Link
                to={item.href}
                className={`group relative block px-3.5 py-2 font-body text-[14.5px] text-inherit no-underline opacity-75 transition-opacity hover:opacity-100 ${focusRing}`}
              >
                {item.label}
                <span aria-hidden="true" className="absolute inset-x-3.5 bottom-0.5 h-0.5 origin-center scale-x-0 rounded-sm bg-brand transition-transform duration-200 group-hover:scale-x-100" />
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-[18px] justify-self-end">
          {supportsDarkTheme(pathname) && <ThemeToggle />}
          {user ? (
            <div className="relative">
              <button
                ref={accountTriggerRef}
                type="button"
                aria-label={`Tài khoản của ${fullName}`}
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                onClick={() => setAccountOpen((value) => !value)}
                className={`inline-flex size-10 cursor-pointer items-center justify-center rounded-full border-0 bg-brand font-body font-bold text-[#17201f] ${focusRing}`}
              >
                {initial}
              </button>
              {accountOpen && (
                <div
                  ref={accountLayerRef}
                  role="menu"
                  className="absolute right-0 top-[calc(100%+10px)] z-[1001] w-64 rounded-2xl border border-black/10 bg-white p-2 text-[#111a18] shadow-xl dark:border-white/10 dark:bg-ink-850 dark:text-[#eef3f0]"
                >
                  <div className="flex flex-col gap-0.5 border-b border-black/10 px-3 pb-3 pt-2 font-body dark:border-white/10">
                    <strong>{fullName}</strong>
                    {user.email && <span className="break-all text-xs opacity-60">{user.email}</span>}
                  </div>
                  <Link role="menuitem" to="/my-courses" onClick={closeAccount} className={`${menuItem} mt-1 font-body no-underline`}>
                    <BookOpen aria-hidden="true" size={18} /> Khóa học của tôi
                  </Link>
                  <button role="menuitem" type="button" onClick={handleLogout} className={`${menuItem} cursor-pointer border-0 bg-transparent font-body`}>
                    <LogOut aria-hidden="true" size={18} /> Đăng xuất
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-[18px]">
              <Link to="/login" className={`hidden whitespace-nowrap font-body text-sm text-inherit no-underline opacity-75 transition-opacity hover:opacity-100 sm:inline ${focusRing}`}>Đăng nhập</Link>
              <Link
                to="/register"
                className={`whitespace-nowrap rounded-[10px] border border-black/25 px-4 py-2 font-body text-sm font-semibold text-inherit no-underline transition-colors hover:border-brand hover:text-brand dark:border-white/30 ${focusRing}`}
              >
                Đăng ký
              </Link>
            </div>
          )}
          <button
            ref={mobileTriggerRef}
            type="button"
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((value) => !value)}
            className={`inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-inherit md:hidden ${focusRing}`}
          >
            {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {mobileOpen && (
        <div className="fixed inset-x-0 bottom-0 top-16 z-[999] bg-black/40 md:hidden">
          <div
            ref={mobileLayerRef}
            role="dialog"
            aria-label="Menu chính"
            aria-modal="true"
            className="flex flex-col gap-1 border-b border-black/10 bg-[#f6f8f7] p-4 font-body text-[#111a18] dark:border-white/10 dark:bg-ink-950 dark:text-[#eef3f0]"
          >
            <div className="flex items-center justify-between px-3 pb-2 text-sm opacity-60">
              <span>Menu</span>
              <UserRound aria-hidden="true" size={18} />
            </div>
            <nav aria-label="Điều hướng di động" className="flex flex-col">
              {links.map((item) => (
                <Link key={item.href} to={item.href} onClick={closeMobile} className="rounded-lg px-3 py-3 text-base text-inherit no-underline hover:bg-black/5 dark:hover:bg-white/10">
                  {item.label}
                </Link>
              ))}
            </nav>
            {!user && (
              <Link to="/login" onClick={closeMobile} className="rounded-lg px-3 py-3 text-base text-inherit no-underline hover:bg-black/5 dark:hover:bg-white/10">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
