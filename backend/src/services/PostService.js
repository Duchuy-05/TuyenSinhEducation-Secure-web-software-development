"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostService = void 0;
const DataSource_1 = require("../models/DataSource");
const Post_1 = require("../models/entities/Post");
const { sanitizePostHtml } = require('../utils/sanitize-post-html');
const postRepo = DataSource_1.AppDataSource.getRepository(Post_1.Post);
function sanitizeStoredPost(post) {
    return post && typeof post.content === 'string' ? { ...post, content: sanitizePostHtml(post.content) } : post;
}
class PostService {
    static async getAllPublishedPost() {
        return postRepo.find({
            where: { status: Post_1.PostStatus.PUBLISHED },
            order: { createdAt: 'DESC' },
            select: {
                id: true,
                title: true,
                slug: true,
                thumbnailUrl: true,
                shortDesc: true,
                authorName: true,
                createdAt: true,
            },
        });
    }
    static async getAllPostPagination(page = 1, limit = 10) {
        const [posts, total] = await postRepo.findAndCount({
            order: { createdAt: 'DESC' },
            select: {
                id: true,
                title: true,
                slug: true,
                thumbnailUrl: true,
                shortDesc: true,
                authorName: true,
                status: true,
                createdAt: true,
            },
            take: limit,
            skip: (page - 1) * limit,
        });
        return {
            data: posts,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        };
    }
    static async getBySlug(slug) {
        return sanitizeStoredPost(await postRepo.findOne({ where: { slug } }));
    }
    static async getPostById(id) {
        return sanitizeStoredPost(await postRepo.findOne({ where: { id } }));
    }
    static async createPost(data) {
        if (!data.slug && data.title) {
            data.slug = PostService.generateSlug(data.title);
        }
        // ✅ Sanitize nội dung HTML trước khi lưu vào DB
        if (data.content) {
            data.content = sanitizePostHtml(data.content);
        }
        const post = postRepo.create(data);
        return postRepo.save(post);
    }
    static async updatePost(id, data) {
        // ✅ Sanitize nội dung HTML trước khi cập nhật vào DB
        if (data.content) {
            data.content = sanitizePostHtml(data.content);
        }
        await postRepo.update(id, data);
        return sanitizeStoredPost(await postRepo.findOne({ where: { id } }));
    }
    static async deletePost(id) {
        return postRepo.delete(id);
    }
    static generateSlug(title) {
        return title
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/[^a-z0-9\s-]/g, '')
            .trim()
            .replace(/\s+/g, '-');
    }
}
exports.PostService = PostService;
