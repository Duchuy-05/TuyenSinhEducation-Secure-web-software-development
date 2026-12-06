import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import LandingHero from '../../../components/landing/LandingHero';

describe('LandingHero', () => {
  it('names the technology course offer and provides conversion routes', () => {
    render(<MemoryRouter><LandingHero /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: 'Khóa học về công nghệ' })).toBeInTheDocument();
    expect(screen.getByTestId('landing-title-line-1')).toHaveTextContent('Khóa học về');
    expect(screen.getByTestId('landing-title-line-2')).toHaveTextContent('công nghệ');
    expect(screen.getByRole('link', { name: /Khám phá khóa học/i })).toHaveAttribute('href', '/danh-muc-khoa-hoc');
    expect(screen.getByRole('link', { name: /Nhận tư vấn/i })).toHaveAttribute('href', '/lien-he');
  });

  it('keeps both title lines in one selectable inline flow', () => {
    render(<MemoryRouter><LandingHero /></MemoryRouter>);

    expect(screen.getByTestId('landing-title-line-1')).toHaveClass('inline');
    expect(screen.getByTestId('landing-title-line-2')).toHaveClass('inline');
    expect(screen.getByRole('heading', { level: 1 }).querySelector('br')).toBeInTheDocument();
  });

  it('exposes the roadmap graphic and is the target of the learning-paths anchor', () => {
    const { container } = render(<MemoryRouter><LandingHero /></MemoryRouter>);

    expect(screen.getByRole('img', { name: /lộ trình học qua bốn chặng/i })).toBeInTheDocument();
    expect(container.querySelector('#learning-paths')).toHaveAttribute('aria-labelledby', 'landing-title');
  });

  it('does not render selectable whitespace between the title lines', () => {
    render(<MemoryRouter><LandingHero /></MemoryRouter>);

    const heading = screen.getByRole('heading', { level: 1 });
    const blankTextNodes = Array.from(heading.childNodes).filter(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() === '',
    );

    expect(blankTextNodes).toHaveLength(0);
  });
});
