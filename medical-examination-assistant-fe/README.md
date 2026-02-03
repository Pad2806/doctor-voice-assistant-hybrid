# Frontend Web App - Doctor Voice Assistant

## 📖 Giới thiệu
Ứng dụng Web dành cho Bác sĩ, được xây dựng bằng **Next.js 16 (App Router)**. Giao diện hiện đại, tối ưu trải nghiệm ghi âm và hiển thị kết quả phân tích AI theo thời gian thực.

## 🛠 Tech Stack
- **Framework:** [Next.js 16](https://nextjs.org/) (React 19 RC).
- **Styling:** Tailwind CSS v4.0.
- **Icons:** Lucide React.
- **Data Fetching:** React Server Components & Server Actions.
- **Database/Auth Client:** Supabase SSR (kết nối trực tiếp hoặc qua Backend).
- **Audio Recorder:** Custom hook xử lý ghi âm browser.

## ⚙️ Cài đặt & Chạy Local

### 1. Yêu cầu tiên quyết
- Node.js >= 18
- Backend service (đang chạy tại port 3000 hoặc qua Docker).

### 2. Cài đặt dependencies
```bash
npm install
```

### 3. Cấu hình biến môi trường
Tạo file `.env.local` từ `.env.example`:
```bash
cp .env.example .env.local
```
Cập nhật các thông số:
- `NEXT_PUBLIC_API_URL`: URL của Backend API (VD: `http://localhost:3000` hoặc `https://your-domain.com/api`).
- `NEXT_PUBLIC_SUPABASE_URL`: (Tùy chọn) Nếu dùng trực tiếp Supabase.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: (Tùy chọn) Key anon public.

### 4. Khởi chạy Development Server
```bash
npm run dev
```
Truy cập ứng dụng tại: `http://localhost:3011` (hoặc port mặc định đang set).

## 📂 Cấu trúc dự án (App Router)
```
src/
├── app/
│   ├── api/            # Next.js API Routes (nếu có proxy)
│   ├── (dashboard)/    # Layout chính sau khi login
│   ├── login/          # Trang đăng nhập
│   └── globals.css     # Tailwind imports
├── components/
│   ├── ui/             # Reusable UI components (Button, Input...)
│   ├── features/       # Components theo tính năng (Recorder, PatientList...)
│   └── layout/         # Header, Sidebar
├── lib/                # Utilities, API client
└── services/           # Logic gọi API Backend
```

## 🎨 UI/UX Features
- **Mic Visualizer:** Hiển thị sóng âm khi đang ghi âm.
- **Real-time Transcription:** Hiển thị văn bản hội thoại ngay khi có kết quả.
- **Diff View:** So sánh kết quả AI chẩn đoán và chẩn đoán của bác sĩ.
- **Responsive:** Tương thích tốt trên Desktop và Tablet.