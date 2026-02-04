const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const amqp = require("amqplib"); // Thư viện RabbitMQ
const connectDB = require("./config/db");
const Message = require("./models/Message");
require("dotenv").config();

const app = express();
app.use(cors());

// Kết nối DB
connectDB();

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"],
    },
});

// --- CẤU HÌNH RABBITMQ ---
// --- CẤU HÌNH RABBITMQ (Đã sửa để tự động thử lại) ---
const RABBIT_URL =
    process.env.RABBIT_URL || "amqp://guest:guest@localhost:5672";
const QUEUE_NAME = "chat_messages_queue";
let channel = null;

async function connectRabbitMQ() {
    try {
        console.log("🐰 Đang kết nối tới RabbitMQ...");
        const connection = await amqp.connect(RABBIT_URL);
        channel = await connection.createChannel();
        await channel.assertQueue(QUEUE_NAME, { durable: true });

        console.log("✅ RabbitMQ Connected Success!");

        // --- CONSUMER (WORKER) ---
        channel.consume(QUEUE_NAME, async (data) => {
            if (data !== null) {
                const msgData = JSON.parse(data.content.toString());
                try {
                    await Message.create(msgData);
                    channel.ack(data);
                } catch (err) {
                    console.error("Lỗi lưu DB từ Queue:", err);
                }
            }
        });

        // Xử lý trường hợp đang chạy mà bị mất kết nối đột ngột
        connection.on("error", (err) => {
            console.error("❌ RabbitMQ Connection Lost:", err.message);
            // Thử kết nối lại nếu bị đứt
            setTimeout(connectRabbitMQ, 5000);
        });
    } catch (err) {
        console.error(`❌ Kết nối thất bại: ${err.message}`);
        console.log("⏳ Sẽ thử lại sau 5 giây...");

        // --- QUAN TRỌNG: Đệ quy gọi lại chính nó sau 5s ---
        setTimeout(connectRabbitMQ, 5000);
    }
}

// Gọi hàm kết nối
connectRabbitMQ();

// --- SOCKET.IO LOGIC ---
io.on("connection", (socket) => {
    // console.log("⚡ Client connected:", socket.id);

    // 1. Tham gia sự kiện
    socket.on("join-event", async ({ username, eventId, role }) => {
        socket.join(eventId);
        socket.currentEvent = eventId;
        socket.username = username;

        // Đếm số người
        const room = io.sockets.adapter.rooms.get(eventId);
        const count = room ? room.size : 0;
        io.to(eventId).emit("update-user-count", count);

        // Lấy lịch sử chat (Vẫn lấy trực tiếp từ DB để user mới vào xem được ngay)
        try {
            const messages = await Message.find({ eventId })
                .sort({ createdAt: 1 })
                .limit(50);
            socket.emit("chat-history", messages);
        } catch (err) {
            console.error(err);
        }
    });

    // 2. Chat message (SỬ DỤNG RABBITMQ)
    socket.on("chat-message", async (msgText) => {
        if (!socket.currentEvent) return;

        const msgData = {
            username: socket.username,
            text: msgText,
            eventId: socket.currentEvent,
            createdAt: new Date(),
        };

        // BƯỚC A: Gửi ngay lập tức cho mọi người (Real-time)
        // Không cần đợi DB lưu xong mới gửi -> Chat cực nhanh
        io.to(socket.currentEvent).emit("chat-message", msgData);

        // Gửi cho Admin dashboard
        io.emit("admin-new-message", msgData);

        // BƯỚC B: Đẩy vào Message Queue để lưu DB sau (Async)
        if (channel) {
            channel.sendToQueue(
                QUEUE_NAME,
                Buffer.from(JSON.stringify(msgData)),
                { persistent: true },
            );
        } else {
            // Fallback: Nếu RabbitMQ chết thì lưu trực tiếp để không mất tin
            await Message.create(msgData);
        }
    });

    // 3. Admin xóa event
    socket.on("admin-delete-event", (eventId) => {
        io.to(eventId).emit("admin-event-deleted", eventId);
    });

    // 4. Ngắt kết nối
    socket.on("disconnect", () => {
        if (socket.currentEvent) {
            const room = io.sockets.adapter.rooms.get(socket.currentEvent);
            const count = room ? room.size : 0;
            io.to(socket.currentEvent).emit("update-user-count", count);
        }
    });
});

const PORT = process.env.PORT || 5003;
server.listen(PORT, "0.0.0.0", () => {
    console.log(`💬 Chat Service running on port ${PORT}`);
});
