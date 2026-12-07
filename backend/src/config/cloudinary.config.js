const cloudinary = require('cloudinary').v2;
const { getRequiredEnvValue } = require('./env');

// Chỉ đọc biến môi trường đã được server.js nạp và kiểm tra, không tự nạp .env ở đây.
cloudinary.config({
  cloud_name: getRequiredEnvValue('CLOUDINARY_CLOUD_NAME'),
  api_key: getRequiredEnvValue('CLOUDINARY_API_KEY'),
  api_secret: getRequiredEnvValue('CLOUDINARY_API_SECRET'),
});

module.exports = cloudinary;
