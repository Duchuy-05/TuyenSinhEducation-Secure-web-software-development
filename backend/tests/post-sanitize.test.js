// Kiểm thử sanitize HTML khi đọc bài viết cũ có nội dung nguy hiểm (MongoDB).
const { test } = require('node:test');
const assert = require('node:assert/strict');

test('Mongo post reads sanitize old stored HTML without writing back', async () => {
  const Post = require('../src/models/post.model');
  const service = require('../src/services/post.service');
  const original = Post.findOne;
  const raw = { id: 1, title: 'Legacy', slug: 'legacy', content: '<p onclick="bad()">Safe<script>alert(1)</script></p>' };
  // Giả lập truy vấn Mongoose: findOne(...).lean() trả về bản ghi thô.
  Post.findOne = () => ({ lean: async () => raw });
  try {
    const result = await service.findOne({ id: 1 });
    // Nội dung trả về đã được làm sạch: giữ chữ "Safe", bỏ script và thuộc tính sự kiện.
    assert.match(result.content, /Safe/);
    assert.doesNotMatch(result.content, /script|onclick/i);
    // Bản ghi gốc không bị ghi đè, nên dữ liệu cũ vẫn nguyên để đối soát.
    assert.match(raw.content, /<script>/);
  } finally {
    Post.findOne = original;
  }
});
