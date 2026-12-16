"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailService = void 0;
const axios = require('axios');
const emailTemplates_1 = require("../utils/emailTemplates"); // import hàm tạo template email
const { validateRequiredEnv } = require('../config/env');
// Gửi mail qua Brevo HTTP API (HTTPS/443) vì Railway chặn SMTP outbound.
// EMAIL_USER phải là email người gửi đã được xác minh trong Brevo.
const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
class EmailService {
    static async sendOtpEmail(toEmail, otp) {
        validateRequiredEnv(['EMAIL_USER', 'BREVO_API_KEY']);
        const currentYear = new Date().getFullYear();
        await axios.post(BREVO_URL, {
            sender: { name: 'Đức Huy Education', email: process.env.EMAIL_USER },
            to: [{ email: toEmail }],
            subject: "Mã xác nhận tài khoản Đức Huy Education",
            htmlContent: (0, emailTemplates_1.getOtpEmailTemplate)(otp, currentYear),
        }, { headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' }, timeout: 10000 });
    }
}
exports.EmailService = EmailService;
