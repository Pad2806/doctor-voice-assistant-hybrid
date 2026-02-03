# 🚀 Hướng Dẫn Deploy Frontend lên Dokploy (Docker Provider)

## 📋 Tổng Quan

Workflow này sử dụng:
1. **GitHub Actions** để build Docker image và push lên **GitHub Container Registry (ghcr.io)**
2. **Dokploy** pull image từ ghcr.io và deploy (Provider: Docker)

---

## 🔧 Bước 1: Chuẩn Bị Repository

### 1.1 Tạo GitHub Repository

1. Tạo repository mới trên GitHub: `medical-examination-assistant-fe`
2. Push code:
   ```bash
   cd medical-examination-assistant-fe
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/medical-examination-assistant-fe.git
   git push -u origin main
   ```

### 1.2 Bật GitHub Packages

1. Vào GitHub repo → **Settings** → **Actions** → **General**
2. Scroll xuống **Workflow permissions**
3. Chọn **Read and write permissions**
4. Check ✅ **Allow GitHub Actions to create and approve pull requests**
5. Click **Save**

### 1.3 Thêm Build Secrets (Optional)

Nếu cần đặt `NEXT_PUBLIC_*` variables lúc build:

1. Vào repo → **Settings** → **Secrets** → **Actions**
2. Thêm:
   - `NEXT_PUBLIC_API_URL`: `https://your-backend-domain.com`
   - `NEXT_PUBLIC_SUPABASE_URL`: (nếu cần)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: (nếu cần)

---

## 🐳 Bước 2: Build Image Lần Đầu

Push code hoặc trigger workflow thủ công:

1. Vào repo → **Actions** → **Build and Deploy Frontend**
2. Click **Run workflow** → **Run workflow**
3. Đợi workflow hoàn thành

Sau khi hoàn thành, image sẽ có tại:
```
ghcr.io/YOUR_USERNAME/medical-examination-assistant-fe:latest
```

---

## 🔐 Bước 3: Tạo GitHub Personal Access Token (PAT)

*(Bỏ qua nếu đã tạo cho Backend)*

1. Vào GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)**
2. Click **Generate new token (classic)**
3. Đặt tên: `dokploy-registry`
4. Chọn scopes:
   - ✅ `read:packages`
5. Click **Generate token**
6. **Copy token**

---

## 🖥️ Bước 4: Thiết Lập Trên Dokploy

### 4.1 Registry (bỏ qua nếu đã thêm)

Nếu chưa thêm registry ghcr.io:
1. **Settings** → **Registry** → **Add Registry**
2. Điền: `ghcr.io`, username, PAT

### 4.2 Tạo Application

1. Click **Create Application** → **Application**
2. Đặt tên: `mea-frontend`

### 4.3 Cấu Hình Docker Provider

1. Vào app → **General** → **Provider**
2. Chọn **Docker**
3. Điền:
   - **Docker Image**: `ghcr.io/YOUR_USERNAME/medical-examination-assistant-fe:latest`
   - **Registry**: Chọn registry ghcr.io

### 4.4 Cấu Hình Environment Variables

Vào **Environment** → thêm:

```env
# API Backend URL (External nếu khác server, Internal nếu cùng server)
NEXT_PUBLIC_API_URL=https://your-backend-domain.com

# Supabase (nếu cần)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key

# Database (Internal URL)
POSTGRES_URL=postgresql://root:123456@bookingclinic-db-oeeoow:5432/booking_clinic_db

# AI/ML API Keys
GROQ_API_KEY=your_groq_api_key
GOOGLE_API_KEY=your_google_api_key

# Node
NODE_ENV=production
PORT=3000
HOSTNAME=0.0.0.0
```

### 4.5 Cấu Hình Port

Vào **Advanced** → **Ports**:
- **Published Port**: `3000`
- **Target Port**: `3000`

### 4.6 Cấu Hình Domain (Optional)

1. Vào **Domains**
2. Thêm domain của bạn
3. Enable HTTPS (Let's Encrypt)

### 4.7 Lấy Webhook URL (Optional)

1. Vào **Deployments** → **Webhook**
2. Copy **Webhook URL**
3. Thêm vào GitHub secrets: `DOKPLOY_WEBHOOK_URL`

---

## 🚀 Bước 5: Deploy

### Option 1: Manual Deploy
- Vào Dokploy → app → **Deployments** → **Deploy**

### Option 2: Auto Deploy
- Push code lên `main` → GitHub Actions build → Dokploy pull & deploy

---

## ✅ Kiểm Tra

1. Vào app → **Logs** để xem log
2. Truy cập domain/URL của app
3. Test các tính năng

---

## ⚠️ Lưu Ý Quan Trọng

### NEXT_PUBLIC_* Variables

- Các biến `NEXT_PUBLIC_*` được **bake vào image** lúc build
- Nếu thay đổi, cần **rebuild image** (push code hoặc re-run workflow)
- Hoặc set trong GitHub Secrets để build với giá trị mới

### Thứ Tự Deploy

1. **Database** (đã có sẵn)
2. **Backend** → lấy URL
3. **Frontend** → set `NEXT_PUBLIC_API_URL` = URL backend

---

## 🔄 Docker Image URL Format

```
ghcr.io/YOUR_USERNAME/medical-examination-assistant-fe:latest
ghcr.io/YOUR_USERNAME/medical-examination-assistant-fe:main
ghcr.io/YOUR_USERNAME/medical-examination-assistant-fe:<commit_sha>
```

---

## 🔧 Troubleshooting

### Lỗi "unauthorized"
- Kiểm tra Registry credentials
- PAT cần permission `read:packages`

### API calls thất bại
- Kiểm tra `NEXT_PUBLIC_API_URL` đúng chưa
- Backend đã deploy và chạy chưa
- CORS đã cấu hình đúng chưa

### Page không load
- Kiểm tra logs trong Dokploy
- Đảm bảo `PORT=3000` và `HOSTNAME=0.0.0.0`
