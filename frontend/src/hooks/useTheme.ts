import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';

// Chỉ những trang có đủ biến thể `dark:` mới được hiển thị nền tối.
// Các trang còn lại (admin, học viên, đăng nhập, ...) luôn nền sáng.
// Khu vực giảng viên được đổi màu qua lớp `.instructor-scope` (xem index.css).
// Trang khóa học (danh mục, chi tiết, Scratch) và Liên hệ dùng token màu trong LandingPage.css
// hoặc lớp `.catalog-scope` (xem index.css).
// Danh sách này phải khớp script trong index.html.
const DARK_CAPABLE_PATHS = ['/', '/my-class/create', '/lien-he', '/danh-muc-khoa-hoc'];
const DARK_CAPABLE_PREFIXES = ['/instructor', '/khoa-hoc'];

export const supportsDarkTheme = (pathname: string): boolean =>
  DARK_CAPABLE_PATHS.includes(pathname) ||
  DARK_CAPABLE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));

export const readPreferredTheme = (): Theme => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'dark';
  } catch {
    return 'dark';
  }
};

export const applyTheme = (theme: Theme) => {
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme;
};

const readTheme = (): Theme =>
  document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === 'light' ? 'dark' : 'light';
      try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage bị chặn: bỏ qua */ }
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}
