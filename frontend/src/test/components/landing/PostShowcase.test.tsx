import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import PostShowcase from '../../../components/landing/PostShowcase';
import type { Post } from '../../../services/post.api';

const post = (id: number) => ({
  id, title: `Bài ${id}`, slug: `bai-${id}`, shortDesc: 'Mô tả', authorName: '', thumbnailUrl: '', createdAt: '2026-12-07T02:38:29.200Z',
}) as Post;
const renderPosts = (loadPosts: () => Promise<Post[]>) => render(<MemoryRouter><PostShowcase loadPosts={loadPosts} /></MemoryRouter>);

describe('PostShowcase', () => {
  it('links each post to its page and shows at most three', async () => {
    const loadPosts = vi.fn(async () => [1, 2, 3, 4].map(post));
    renderPosts(loadPosts);
    expect(await screen.findByRole('link', { name: /Bài 1/ })).toHaveAttribute('href', '/posts/bai-1');
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Xem tất cả bài viết' })).toHaveAttribute('href', '/posts');
  });

  it('shows the empty state when nothing is published', async () => {
    const loadPosts = async () => [];
    renderPosts(loadPosts);
    expect(await screen.findByText('Chưa có bài viết để hiển thị.')).toBeInTheDocument();
  });

  it('can retry after a failure', async () => {
    let failed = false;
    const loadPosts = async () => { if (!failed) { failed = true; throw new Error('network'); } return [post(1)]; };
    renderPosts(loadPosts);
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Bài 1')).toBeInTheDocument();
  });
});
