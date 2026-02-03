# Backend Service - Doctor Voice Assistant

## 📖 Giới thiệu
Đây là Backend API được xây dựng bằng **NestJS**, đóng vai trò trung tâm xử lý logic của hệ thống Trợ lý Bác sĩ. Service này chịu trách nhiệm:
- Quản lý dữ liệu bệnh nhân và phiên khám (Medical Records).
- Xử lý hàng đợi (Queue) cho các tác vụ AI nặng.
- Tích hợp với **PhoWhisper** (STT Service) và các **AI Model** (Ollama/Groq) qua LangChain.
- Cung cấp API cho Frontend.

## 🛠 Tech Stack
- **Framework:** [NestJS](https://nestjs.com/) (Module-based architecture).
- **Database:** PostgreSQL (kết nối qua [Drizzle ORM](https://orm.drizzle.team/)).
- **Message Queue:** BullMQ (trên nền Redis).
- **AI Orchestration:** LangChain / LangGraph.
- **Validation:** class-validator, class-transformer.

## ⚙️ Cài đặt & Chạy Local

### 1. Yêu cầu tiên quyết
- Node.js >= 18
- PostgreSQL (đang chạy)
- Redis (đang chạy)
- Python Service (nếu muốn test full flow STT)

### 2. Cài đặt dependencies
```bash
npm install
```

### 3. Cấu hình biến môi trường
Tạo file `.env` từ `.env.example`:
```bash
cp .env.example .env
```
Cập nhật các thông số quan trọng:
- `DATABASE_URL`: Connection string tới Postgres.
- `REDIS_HOST`, `REDIS_PORT`: Kết nối Redis.
- `WHISPER_URL`: URL của service Python STT (mặc định `http://localhost:8000` nếu chạy local).
- `OLLAMA_URL`: URL của Ollama service.

### 4. Chạy Database Migrations (Drizzle)
```bash
npx drizzle-kit push
```

### 5. Khởi chạy Server
```bash
# Development mode (watch changes)
npm run start:dev

# Production mode
npm run build
npm run start:prod
```
Server sẽ chạy tại: `http://localhost:3000`

## 📂 Cấu trúc Module chính
- `src/agents`: Chứa logic AI Agents (Scribe, ICD-10, Medical Expert).
- `src/stt`: Module xử lý Speech-to-Text (nhận audio, gọi Python service).
- `src/patient`: Quản lý thông tin bệnh nhân.
- `src/medical-record`: Quản lý hồ sơ bệnh án.
- `src/database`: Cấu hình Drizzle ORM và Schema.

## 🧪 Testing
```bash
# Unit tests
npm run test

# e2e tests
npm run test:e2e
```