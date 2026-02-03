---
description: Hướng dẫn chạy dự án Medical Examination Assistant (BE + FE)
---

# 🏥 Medical Examination Assistant - Hướng Dẫn Chạy Dự Án

## 📋 Tổng Quan

Dự án gồm 2 phần:
- **Backend (BE)**: NestJS API - `medical-examination-assistant-be` - chạy trên port `4000`
- **Frontend (FE)**: Next.js App - `medical-examination-assistant-fe` - chạy trên port `3000`

---

## 🔧 Yêu Cầu Hệ Thống

- **Node.js**: >= 18.x (khuyến nghị 20.x hoặc 22.x)
- **npm**: >= 9.x
- **PostgreSQL Database**: Supabase hoặc PostgreSQL server

---

## 📁 Bước 1: Cấu Hình Biến Môi Trường

### 1.1 Backend (.env)

Tạo file `.env` trong thư mục `medical-examination-assistant-be`:

```env
# Database - PostgreSQL (Supabase hoặc local)
POSTGRES_URL=postgresql://postgres:[PASSWORD]@db.[PROJECT_ID].supabase.co:5432/postgres

# AI/ML APIs
GROQ_API_KEY=your_groq_api_key_here
GOOGLE_API_KEY=your_google_api_key_here

# Server Configuration
PORT=4000
CORS_ORIGIN=http://localhost:3000

# Optional
NODE_ENV=development
```

### 1.2 Frontend (.env.local)

Tạo file `.env.local` trong thư mục `medical-examination-assistant-fe`:

```env
# API Backend URL
NEXT_PUBLIC_API_URL=http://localhost:4000

# Supabase Configuration (cho Authentication)
NEXT_PUBLIC_SUPABASE_URL=https://[PROJECT_ID].supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here

# Database
POSTGRES_URL=postgresql://postgres:[PASSWORD]@db.[PROJECT_ID].supabase.co:5432/postgres

# AI/ML APIs
GROQ_API_KEY=your_groq_api_key_here
GOOGLE_API_KEY=your_google_api_key_here

# Optional
NODE_ENV=development
```

---

## 📦 Bước 2: Cài Đặt Dependencies

### 2.1 Cài đặt cho Backend

```powershell
cd d:\Intern_Senlyzer\MEA\medical-examination-assistant-be
npm install
```

### 2.2 Cài đặt cho Frontend

```powershell
cd d:\Intern_Senlyzer\MEA\medical-examination-assistant-fe
npm install
```

---

## 🚀 Bước 3: Chạy Dự Án

### 3.1 Chạy Backend (Terminal 1)

```powershell
cd d:\Intern_Senlyzer\MEA\medical-examination-assistant-be
npm run start:dev
```

Backend sẽ chạy tại: `http://localhost:4000`

### 3.2 Chạy Frontend (Terminal 2 - mới)

```powershell
cd d:\Intern_Senlyzer\MEA\medical-examination-assistant-fe
npm run dev
```

Frontend sẽ chạy tại: `http://localhost:3000`

---

## ✅ Bước 4: Kiểm Tra Hoạt Động

### 4.1 Test Backend API

Truy cập `http://localhost:4000` - Nếu thấy message "Hello World!" hoặc tương tự, backend đã hoạt động.

### 4.2 Test Frontend

Truy cập `http://localhost:3000` - Trang web sẽ hiển thị giao diện Medical Examination Assistant.

---

## ⚠️ Lưu Ý Quan Trọng

### Thứ tự khởi động
1. **Bắt buộc**: Chạy Backend TRƯỚC Frontend
2. Frontend phụ thuộc vào Backend API để hoạt động đúng

### Các lỗi thường gặp

| Lỗi | Nguyên nhân | Giải pháp |
|-----|-------------|-----------|
| `POSTGRES_URL is not set` | Thiếu file .env | Tạo file .env với POSTGRES_URL |
| `CORS error` | Backend chưa chạy hoặc sai CORS | Đảm bảo CORS_ORIGIN trong BE = FE URL |
| `GROQ_API_KEY missing` | Thiếu API key | Thêm GROQ_API_KEY vào .env |
| `Port already in use` | Port đã bị sử dụng | Đổi PORT hoặc kill process cũ |

### Kiểm tra Port

```powershell
# Kiểm tra port 4000 (Backend)
netstat -ano | findstr :4000

# Kiểm tra port 3000 (Frontend)
netstat -ano | findstr :3000

# Kill process theo PID
taskkill /PID <PID> /F
```

---

## 🔑 Cách Lấy API Keys

### GROQ_API_KEY
1. Truy cập https://console.groq.com/keys
2. Đăng nhập/Đăng ký tài khoản
3. Tạo API Key mới và copy

### GOOGLE_API_KEY (cho Google Generative AI)
1. Truy cập https://aistudio.google.com/apikey
2. Đăng nhập với Google Account
3. Tạo API Key mới và copy

### Supabase
1. Truy cập https://supabase.com/dashboard
2. Tạo Project mới hoặc sử dụng Project có sẵn
3. Vào Settings > API để lấy:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Vào Settings > Database để lấy:
   - `POSTGRES_URL` (Connection string)

---

## 📂 Cấu Trúc Dự Án

```
MEA/
├── medical-examination-assistant-be/    # NestJS Backend
│   ├── src/
│   │   ├── agents/         # AI Agents (Scribe, ICD-10, Medical Expert)
│   │   ├── analyze/        # Analysis service
│   │   ├── booking/        # Booking management
│   │   ├── comparison/     # AI vs Doctor comparison
│   │   ├── dashboard/      # Dashboard API
│   │   ├── database/       # Database module (Drizzle ORM)
│   │   ├── his/            # HIS integration
│   │   ├── medical-record/ # Medical records
│   │   ├── patient/        # Patient management
│   │   ├── rag/            # RAG (Retrieval Augmented Generation)
│   │   ├── session/        # Examination sessions
│   │   ├── stt/            # Speech-to-Text
│   │   └── main.ts         # Entry point
│   ├── .env                # Environment variables
│   └── package.json
│
└── medical-examination-assistant-fe/    # Next.js Frontend
    ├── src/
    │   ├── app/            # Next.js App Router
    │   ├── components/     # React components
    │   └── lib/            # Utilities, services, API client
    ├── .env.local          # Environment variables
    └── package.json
```

---

## 🔄 Commands Tham Khảo

### Backend Commands
```powershell
npm run start:dev     # Development mode với hot-reload
npm run start         # Production mode
npm run build         # Build production
npm run lint          # Check linting
npm run test          # Run tests
```

### Frontend Commands
```powershell
npm run dev           # Development mode
npm run build         # Build production
npm run start         # Start production server
npm run lint          # Check linting
```
