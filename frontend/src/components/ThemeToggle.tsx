import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isLight ? 'Chuyển sang nền tối' : 'Chuyển sang nền sáng'}
      title={isLight ? 'Nền tối' : 'Nền sáng'}
      className={`inline-flex size-[38px] cursor-pointer items-center justify-center rounded-full text-inherit transition-colors hover:text-brand focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand ${className}`}
    >
      {isLight ? <Moon aria-hidden="true" size={18} /> : <Sun aria-hidden="true" size={18} />}
    </button>
  );
}
