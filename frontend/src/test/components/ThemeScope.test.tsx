import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import ThemeScope from '../../components/ThemeScope';

const renderAt = (path: string) => render(<MemoryRouter initialEntries={[path]}><ThemeScope /></MemoryRouter>);

describe('ThemeScope', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.colorScheme = '';
  });

  it('uses the saved preference on the landing page (default dark)', () => {
    renderAt('/');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

    localStorage.setItem('theme', 'light');
    renderAt('/');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it.each(['/admin', '/dashboard', '/login', '/register', '/posts'])(
    'forces light on %s without overwriting the saved preference',
    (path) => {
      localStorage.setItem('theme', 'dark');
      renderAt(path);
      expect(document.documentElement).toHaveAttribute('data-theme', 'light');
      expect(document.documentElement.style.colorScheme).toBe('light');
      expect(localStorage.getItem('theme')).toBe('dark');
    },
  );

  it.each([
    '/instructor', '/instructor/courses', '/my-class/create',
    '/lien-he', '/danh-muc-khoa-hoc', '/khoa-hoc/12', '/khoa-hoc/scratch-tu-duy',
  ])(
    'uses the saved preference on %s',
    (path) => {
      localStorage.setItem('theme', 'dark');
      renderAt(path);
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    },
  );
});
