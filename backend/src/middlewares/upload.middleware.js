const path = require('node:path');
const multer = require('multer');
const sharp = require('sharp');
const cloudinary = require('../config/cloudinary.config');
const { AppError } = require('../utils/app-error');

const MAX_FILE_SIZE = 2 * 1024 * 1024;
const MAX_PIXELS = 16_000_000;
const MAX_DIMENSION = 8192;
const MAX_ACTIVE_UPLOADS = 4;
let activeUploads = 0;
const IMAGE_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function detectImageType(bytes) {
  if (bytes.length >= 12 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9) return 'image/jpeg';
  const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
  const pngEnd = Buffer.from('0000000049454e44ae426082', 'hex');
  if (bytes.length >= 45 && bytes.subarray(0, 8).equals(pngSignature) && bytes.readUInt32BE(8) === 13 && bytes.toString('ascii', 12, 16) === 'IHDR' && bytes.includes(Buffer.from('IDAT')) && bytes.subarray(-12).equals(pngEnd)) return 'image/png';
  if (bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.readUInt32LE(4) === bytes.length - 8 && bytes.toString('ascii', 8, 12) === 'WEBP' && ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16))) return 'image/webp';
  return null;
}

function invalidImage() {
  const error = new Error('Chỉ chấp nhận ảnh JPG, PNG hoặc WebP hợp lệ');
  error.code = 'INVALID_IMAGE';
  return error;
}

function createStorage(folder) {
  return {
    _handleFile(req, file, callback) {
      if (activeUploads >= MAX_ACTIVE_UPLOADS) return callback(new AppError(503, 'Máy chủ đang xử lý ảnh, vui lòng thử lại'));
      activeUploads++;
      const chunks = [];
      let finished = false;
      const done = (error, info) => {
        if (finished) return;
        finished = true;
        activeUploads--;
        callback(error, info);
      };
      file.stream.on('data', chunk => chunks.push(chunk));
      file.stream.once('error', done);
      file.stream.once('end', async () => {
        if (finished) return;
        if (file.stream.truncated) return done(new multer.MulterError('LIMIT_FILE_SIZE'));
        const bytes = Buffer.concat(chunks);
        const expected = IMAGE_TYPES[path.extname(file.originalname).toLowerCase()];
        if (!expected || expected !== file.mimetype || detectImageType(bytes) !== expected) return done(invalidImage());
        let normalized;
        try {
          const image = sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: 'warning' });
          const meta = await image.metadata();
          const actual = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[meta.format];
          if (actual !== expected || !meta.width || !meta.height || meta.width > MAX_DIMENSION || meta.height > MAX_DIMENSION || (meta.pages || 1) > 1) return done(invalidImage());
          normalized = await image.resize({ width: 800, withoutEnlargement: true }).toFormat(meta.format).toBuffer();
        } catch { return done(invalidImage()); }
        try {
          const stream = cloudinary.uploader.upload_stream({
            folder: `tri-anh-education/${folder}`,
            allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
            transformation: [{ width: 800, quality: 'auto' }],
          }, (error, result) => {
            if (error) return done(error);
            if (!result?.secure_url || !result?.public_id) return done(new Error('Cloudinary returned an invalid upload response'));
            return done(null, { path: result.secure_url, filename: result.public_id, size: result.bytes });
          });
          stream.once('error', done);
          stream.end(normalized);
        } catch (error) { done(error); }
      });
    },
    _removeFile(req, file, callback) {
      if (!file.filename) return callback(null);
      cloudinary.uploader.destroy(file.filename, callback);
    },
  };
}

function createUploader(folder) {
  return multer({ storage: createStorage(folder), limits: { fileSize: MAX_FILE_SIZE, files: 1 } });
}

module.exports = {
  uploadAvatar: createUploader('avatars'),
  uploadCourseImage: createUploader('courses'),
};
