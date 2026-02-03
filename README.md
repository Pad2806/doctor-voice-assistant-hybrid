# Medical Examination Assistant (Doctor Voice)

Hệ thống trợ lý bác sĩ thông minh, hỗ trợ ghi âm, chuyển đổi giọng nói thành văn bản (STT) tiếng Việt và tự động trích xuất thông tin y tế, tóm tắt bệnh án, gợi ý điều trị bằng AI.

## Tính năng chính

- **Voice-to-Text (STT):** Chuyển đổi giọng nói bác sĩ/bệnh nhân thành văn bản với độ chính xác cao (sử dụng PhoWhisper).
- **AI Agent:** Phân tích hội thoại, trích xuất triệu chứng, chẩn đoán sơ bộ và đề xuất phác đồ điều trị (sử dụng LangChain + Ollama/Llama3).
- **Quản lý bệnh án:** Lưu trữ thông tin khám bệnh, lịch sử khám, quản lý bệnh nhân.
- **Microservices-ready:** Kiến trúc Docker Compose với các service tách biệt (FE, BE, AI, DB, Queue, Gateway).

---

## Công nghệ sử dụng

### 1. Backend Service (`/medical-examination-assistant-be`)
- **Framework:** [NestJS](https://nestjs.com/) (TypeScript)
- **Database:** PostgreSQL
- **ORM:** [Drizzle ORM](https://orm.drizzle.team/)
- **Queue:** BullMQ (Redis)
- **AI Integration:** LangGraph, LangChain (Google GenAI, Groq, local Ollama)

### 2. Frontend Service (`/medical-examination-assistant-fe`)
- **Framework:** [Next.js 16](https://nextjs.org/) (App Router)
- **UI:** React 19, TailwindCSS v4, Lucide React
- **Auth/DB Client:** Supabase SSR

### 3. AI Service (`/ai-whisper`)
- **Core:** Python
- **Model:** PhoWhisper (Vietnamese ASR)
- **Served via:** FastServer / Custom Python Script

### 4. Infrastructure
- **Containerization:** Docker & Docker Compose
- **Gateway:** Nginx (đóng vai trò Reverse Proxy & SSL Termination)
- **LLM Engine:** Ollama (Self-hosted Llama 3 models)
- **Database Tools:** Adminer (DB Management UI)

---

## Cài đặt và Chạy dự án

### Yêu cầu hệ thống
- **Docker Desktop** (đã bật WSL 2 trên Windows)
- **RAM:** Tối thiểu 16GB (do chạy model AI local)
- **GPU:** Khuyên dùng NVIDIA GPU (để chạy PhoWhisper và Ollama mượt mà)

### Bước 1: Clone dự án
```bash
git clone <your-repo-url>
cd Doctor_Voice_Local
```

### Bước 2: Cài đặt biến môi trường
Copy file `.env.example` thành `.env` và cập nhật các thông số (nếu cần):
*(Nếu chưa có file gốc, bạn có thể tham khảo file `.env.example` trong thư mục root hoặc backend/frontend)*

### Bước 3: Tải Model AI
Dự án cần các model AI nặng (~3-5GB), hãy chạy script sau để tải về thư mục `models/`:
```powershell
./scripts/download-models.ps1
```
*(Nếu dùng macOS/Linux, bạn cần cấp quyền execute cho script tương ứng hoặc tải thủ công)*

### Bước 4: Khởi chạy hệ thống
Sử dụng Docker Compose để build và start toàn bộ services:
```bash
docker-compose up -d --build
```
*Lần đầu chạy sẽ mất khoảng 10-15 phút để build images và tải dependencies.*

### Bước 5: Truy cập
Sau khi hệ thống khởi động thành công:
- **Frontend (Web App):** `http://localhost:80` (hoặc `https://localhost` nếu đã config SSL)
- **Backend API:** `http://localhost:80/api` (qua Nginx) hoặc `http://localhost:3000` (trực tiếp)
- **Adminer (Quản lý DB):** `http://localhost:8080` hoặc có thể dùng DBeaver
- **Portainer/Dokploy (nếu có):** Tùy chỉnh config

---

## Cấu trúc dự án
```
Doctor_Voice_Local/
├── ai-whisper/             # Python Service cho STT (PhoWhisper)
├── medical-...-be/         # NestJS Backend
├── medical-...-fe/         # Next.js Frontend
├── database_init/          # Script SQL khởi tạo DB
├── models/                 # Chứa model AI (không push lên git)
├── nginx/                  # Valid Nginx Config
├── docs/                   # Tài liệu hướng dẫn deploy
└── docker-compose.yml      # Orchestration
```

## Lưu ý phát triển
- Code được tổ chức theo mô hình **Monorepo**.
- Khi cài thêm thư viện cho BE/FE, hãy `cd` vào thư mục tương ứng để chạy `npm install`.
- **Tuyệt đối không** push folder `models/` hoặc file `.env` lên Git.
