import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import Swal from 'sweetalert2';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CategorySelect } from '../../../pages/instructor/course-builder/components/CategorySelect';
import { CourseImageUploader } from '../../../pages/instructor/course-builder/components/CourseImageUploader';
import BlockRenderer from '../../../pages/instructor/course-builder/components/editor-blocks/BlockRenderer';
import { useCategories } from '../../../pages/instructor/course-builder/store/useCategories';
import { useCourseImageUpload } from '../../../pages/instructor/course-builder/store/useCourseImageUpload';
import { apiClient } from '../../../services/apiClient';

vi.mock('../../../services/apiClient', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(apiClient.get).mockReset();
  vi.mocked(apiClient.post).mockReset();
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const Cover = () => {
  const { fileInputRef, isUploading, openFilePicker, handleFileSelect } = useCourseImageUpload({ onUploaded: () => {} });
  return <CourseImageUploader imageUrl="" isUploading={isUploading} fileInputRef={fileInputRef as any} onOpenFilePicker={openFilePicker} onFileSelect={handleFileSelect} />;
};

describe('cover image', () => {
  it('uses the same 2MB limit as the server and lets the same file be picked again', () => {
    vi.stubGlobal('alert', vi.fn());
    const { container } = render(<Cover />);
    expect(screen.getByText(/Tối đa 2MB/)).toBeInTheDocument();
    const input = container.querySelector('input')!;
    const reset = vi.fn();
    Object.defineProperty(input, 'value', { configurable: true, get: () => 'big.png', set: reset });
    const file = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 2 * 1024 * 1024 + 1 });
    fireEvent.change(input, { target: { files: [file] } });
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('2MB'));
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(reset).toHaveBeenCalledWith('');
  });
});

describe('category', () => {
  const Field = ({ initial }: { initial: string }) => {
    const [value, setValue] = useState(initial);
    return <><CategorySelect value={value} categories={['IT']} onChange={setValue} /><output>{value}</output></>;
  };

  it('shows a saved category that is not in the list', () => {
    render(<Field initial="Âm nhạc" />);
    expect(screen.getByRole('combobox')).toHaveValue('Âm nhạc');
  });

  it('restores the previous category when adding a new one is cancelled', () => {
    render(<Field initial="IT" />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '__new__' } });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Nhá' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.getByRole('combobox')).toHaveValue('IT');
    expect(screen.getByRole('status')).toHaveTextContent('IT');
  });

  it('also offers categories of the teacher\'s own drafts, even if one source fails', async () => {
    vi.mocked(apiClient.get).mockImplementation((url: string) => Promise.resolve({ data: { data:
      url === '/courses' ? [{ category: 'IT' }] : [{ category: 'IT' }, { category: 'Vẽ' }, { category: null }] } }) as never);
    const both = renderHook(() => useCategories());
    await waitFor(() => expect(both.result.current.categories).toEqual(['IT', 'Vẽ']));
    vi.mocked(apiClient.get).mockImplementation((url: string) => (url === '/courses'
      ? Promise.reject(new Error('x')) : Promise.resolve({ data: { data: [{ category: 'Vẽ' }] } })) as never);
    const one = renderHook(() => useCategories());
    await waitFor(() => expect(one.result.current.categories).toEqual(['Vẽ']));
  });
});

describe('deleting a block', () => {
  it('has an always visible button and asks first', async () => {
    const onDelete = vi.fn();
    render(<BlockRenderer block={{ id: 'b', type: 'text', data: {} }} onUpdateBlock={() => {}} onDeleteBlock={onDelete} />);
    const button = screen.getByRole('button', { name: 'Xóa khối này' });
    expect(button.closest('[class*="opacity-0"]')).toBeNull();
    const ask = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false } as never);
    fireEvent.click(button);
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(onDelete).not.toHaveBeenCalled();
    ask.mockResolvedValue({ isConfirmed: true } as never);
    fireEvent.click(button);
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  });
});
