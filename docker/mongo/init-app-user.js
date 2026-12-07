// Script khởi tạo MongoDB trong Docker. Chạy bằng mongosh với tài khoản root (service mongo-init).
// 1) Khởi tạo replica set rs0 nếu chưa có (backend dùng transaction nên cần replica set).
// 2) Tạo user ứng dụng web_security với quyền readWrite trên database tuyensinh_education.
// Script có thể chạy lại nhiều lần: nếu user đã tồn tại thì chỉ cập nhật mật khẩu và quyền.

const APP_DB = 'tuyensinh_education';
const APP_USER = 'web_security';
const APP_PASSWORD = process.env.MONGO_APP_PASSWORD;

if (!APP_PASSWORD) {
  throw new Error('Thiếu biến MONGO_APP_PASSWORD trong .env ở thư mục gốc');
}

// Khởi tạo replica set nếu chưa được khởi tạo (rs.status() ném lỗi khi chưa có).
let alreadyInitiated = true;
try {
  rs.status();
} catch (error) {
  alreadyInitiated = false;
}
if (!alreadyInitiated) {
  rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'mongo:27017' }] });
}

// Chờ node trở thành PRIMARY (myState = 1) trước khi ghi user.
for (let attempt = 0; attempt < 60; attempt++) {
  try {
    if (rs.status().myState === 1) break;
  } catch (error) {
    // Bỏ qua và thử lại sau 1 giây.
  }
  sleep(1000);
}

// Tạo hoặc cập nhật user ứng dụng trong database tuyensinh_education.
const appDb = db.getSiblingDB(APP_DB);
const roles = [{ role: 'readWrite', db: APP_DB }];

if (appDb.getUser(APP_USER)) {
  appDb.updateUser(APP_USER, { pwd: APP_PASSWORD, roles });
  print(`Đã cập nhật user ${APP_USER} trong ${APP_DB}`);
} else {
  appDb.createUser({ user: APP_USER, pwd: APP_PASSWORD, roles });
  print(`Đã tạo user ${APP_USER} trong ${APP_DB}`);
}
