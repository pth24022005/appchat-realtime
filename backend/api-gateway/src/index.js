const express = require("express");
const { createProxyMiddleware } = require("http-proxy-middleware");
const cors = require("cors");
require("dotenv").config();

const app = express();
app.use(cors()); // Cho phép Frontend gọi vào Gateway

// Lấy biến môi trường từ docker-compose
const AUTH_URL = process.env.AUTH_SERVICE_URL || "http://localhost:5001";
const EVENT_URL = process.env.EVENT_SERVICE_URL || "http://localhost:5002";
const CHAT_URL = process.env.CHAT_SERVICE_URL || "http://localhost:5003";

// --- CẤU HÌNH PROXY (Sửa lỗi lồng app.use) ---

// 1. Auth Service
app.use(
    "/api/auth",
    createProxyMiddleware({
        target: AUTH_URL,
        changeOrigin: true,
        pathRewrite: {
            // Nếu service auth của bạn không có prefix /api/auth thì giữ nguyên dòng này
            // Nếu service auth của bạn bắt đầu bằng /, bạn có thể cần rewrite
            // '^/api/auth': '',
        },
    }),
);

// 2. Event Service
app.use(
    "/api/events",
    createProxyMiddleware({
        target: EVENT_URL,
        changeOrigin: true,
    }),
);

// 3. Chat Service (Proxy cho các API REST như lấy lịch sử chat)
// Socket.io thường sẽ nối thẳng port 5003 hoặc cần cấu hình ws: true
app.use(
    "/api/chat",
    createProxyMiddleware({
        target: CHAT_URL,
        changeOrigin: true,
    }),
);

// Route kiểm tra sức khỏe Gateway
app.get("/", (req, res) => {
    res.send("🚀 API Gateway is running!");
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, "0.0.0.0", () =>
    console.log(`🚀 API Gateway running on port ${PORT}`),
);
