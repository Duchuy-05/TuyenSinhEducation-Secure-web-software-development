const { PayOS } = require('@payos/node');
const { getRequiredEnvValue } = require('./env');

// Tạo client PayOS mỗi lần gọi, đọc khóa từ biến môi trường lúc chạy.
function getPayOS() {
  return new PayOS({
    clientId: getRequiredEnvValue('PAYOS_CLIENT_ID'),
    apiKey: getRequiredEnvValue('PAYOS_API_KEY'),
    checksumKey: getRequiredEnvValue('PAYOS_CHECKSUM_KEY'),
  });
}

module.exports = { getPayOS };
