import { useLocation } from 'react-router-dom';
import { applyTheme, readPreferredTheme, supportsDarkTheme } from '../hooks/useTheme';

// Đặt giao diện theo trang: trang hỗ trợ nền tối dùng lựa chọn đã lưu của người dùng,
// các trang khác luôn nền sáng (không ghi đè lựa chọn đã lưu).
// Chạy ngay trong lúc render (thao tác idempotent) để các component con phía sau
// như ThemeToggle đọc đúng giao diện hiện tại khi vừa mount.
export default function ThemeScope() {
  const { pathname } = useLocation();
  applyTheme(supportsDarkTheme(pathname) ? readPreferredTheme() : 'light');
  return null;
}
