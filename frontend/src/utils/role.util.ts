// Tài khoản tạo từ hệ thống cũ có role "user", tương đương học viên.
export const normalizeRole = (role?: string): string | undefined => (role === 'user' ? 'student' : role);

// Trang chính của từng vai trò.
export const homePathFor = (role?: string): string => {
    switch (normalizeRole(role)) {
        case 'admin': return '/admin';
        case 'teacher': return '/instructor';
        case 'student': return '/my-courses';
        default: return '/';
    }
};
