const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('legacy SQL post reads sanitize unsafe stored HTML without mutating source', async () => {
  const raw = { id: 1, title: 'Legacy', slug: 'legacy', content: '<p onclick="bad()">Safe<script>alert(1)</script><a href="javascript:bad()">X</a></p>' };
  const repository = { findOne: async () => raw };
  const original = Module._load;
  Module._load = function(request, parent, ...args) {
    if (request === '../models/DataSource') return { AppDataSource: { getRepository: () => repository } };
    return original.call(this, request, parent, ...args);
  };
  let service;
  try { ({ PostService: service } = require('../src/services/PostService')); }
  finally { Module._load = original; }
  for (const result of [await service.getBySlug('legacy'), await service.getPostById(1)]) {
    assert.match(result.content, /Safe/);
    assert.doesNotMatch(result.content, /script|onclick|javascript:/i);
  }
  assert.match(raw.content, /<script>/);
});

test('Mongo post reads sanitize old stored HTML without writing back', async () => {
  const Post = require('../src/models/post.model');
  const service = require('../src/services/post.service');
  const original = Post.findOne;
  const raw = { id: 1, title: 'Legacy', slug: 'legacy', content: '<p onclick="bad()">Safe<script>alert(1)</script></p>' };
  Post.findOne = () => ({ lean: async () => raw });
  try {
    const result = await service.findOne({ id: 1 });
    assert.match(result.content, /Safe/);
    assert.doesNotMatch(result.content, /script|onclick/i);
    assert.match(raw.content, /<script>/);
  } finally { Post.findOne = original; }
});
