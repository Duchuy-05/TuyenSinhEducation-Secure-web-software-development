// Đổi link YouTube (watch, youtu.be, shorts, embed, live) sang link nhúng; trả về null nếu không phải YouTube.
export const getYouTubeEmbedUrl = (url: string): string | null => {
    if (!url) return null;
    const match = url.match(/^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=|shorts\/|live\/)([^#&?]*).*/);
    return match && match[2].length === 11 ? `https://www.youtube.com/embed/${match[2]}` : null;
};
