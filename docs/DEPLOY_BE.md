# 🚀 Hướng Dẫn Deploy Backend lên Dokploy (Docker Provider)

## 📋 Tổng Quan

Workflow này sử dụng:
1. **GitHub Actions** để build Docker image và push lên **GitHub Container Registry (ghcr.io)**
2. **Dokploy** pull image từ ghcr.io và deploy (Provider: Docker)

---

## 🔧 Bước 1: Chuẩn Bị Repository

### 1.1 Tạo GitHub Repository

1. Tạo repository mới trên GitHub: `medical-examination-assistant-be`
2. Push code:
   ```bash
   cd medical-examination-assistant-be
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/medical-examination-assistant-be.git
   git push -u origin main
   ```

### 1.2 Bật GitHub Packages

1. Vào GitHub repo → **Settings** → **Actions** → **General**
2. Scroll xuống **Workflow permissions**
3. Chọn **Read and write permissions**
4. Check ✅ **Allow GitHub Actions to create and approve pull requests**
5. Click **Save**

---

## 🐳 Bước 2: Build Image Lần Đầu

Push code hoặc trigger workflow thủ công:

1. Vào repo → **Actions** → **Build and Deploy Backend**
2. Click **Run workflow** → **Run workflow**
3. Đợi workflow hoàn thành

Sau khi hoàn thành, image sẽ có tại:
```
ghcr.io/YOUR_USERNAME/medical-examination-assistant-be:latest
```

---

## 🔐 Bước 3: Tạo GitHub Personal Access Token (PAT)

Dokploy cần token để pull image từ ghcr.io:

1. Vào GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)**
2. Click **Generate new token (classic)**
3. Đặt tên: `dokploy-registry`
4. Chọn scopes:
   - ✅ `read:packages`
5. Click **Generate token**
6. **Copy token** (chỉ hiển thị 1 lần!)

---

## 🖥️ Bước 4: Thiết Lập Trên Dokploy

### 4.1 Thêm Registry

1. Vào **Dokploy Dashboard** → **Settings** → **Registry**
2. Click **Add Registry**
3. Điền thông tin:
   - **Registry URL**: `ghcr.io`
   - **Username**: `YOUR_GITHUB_USERNAME`
   - **Password**: `YOUR_GITHUB_PAT` (token vừa tạo)
4. Click **Save**

### 4.2 Tạo Application

1. Click **Create Application** → **Application**
2. Đặt tên: `mea-backend`

### 4.3 Cấu Hình Docker Provider

1. Vào app → **General** → **Provider**
2. Chọn **Docker**
3. Điền:
   - **Docker Image**: `ghcr.io/YOUR_USERNAME/medical-examination-assistant-be:latest`
   - **Registry**: Chọn registry vừa thêm

### 4.4 Cấu Hình Environment Variables

Vào **Environment** → thêm:

```env
# Database (Internal URL)
POSTGRES_URL=postgresql://root:123456@bookingclinic-db-oeeoow:5432/booking_clinic_db

# AI/ML API Keys
GROQ_API_KEY=your_groq_api_key
GOOGLE_API_KEY=your_google_api_key

# Server
PORT=4000
NODE_ENV=production

# CORS (URL Frontend sau khi deploy)
CORS_ORIGIN=https://your-frontend-domain.com
```

### 4.5 Cấu Hình Port

Vào **Advanced** → **Ports**:
- **Published Port**: `4000`
- **Target Port**: `4000`

### 4.6 Lấy Webhook URL (Optional - cho auto deploy)

1. Vào **Deployments** → **Webhook**
2. Copy **Webhook URL**
3. Thêm vào GitHub repo:
   - **Settings** → **Secrets** → **Actions**
   - Thêm: `DOKPLOY_WEBHOOK_URL` = `<webhook_url>`

---

## 🚀 Bước 5: Deploy

### Option 1: Manual Deploy
- Vào Dokploy → app → **Deployments** → **Deploy**

### Option 2: Auto Deploy (nếu đã cấu hình webhook)
- Push code lên `main` branch
- GitHub Actions sẽ build image mới
- Dokploy tự động pull và deploy

---

## ✅ Kiểm Tra

1. Vào app → **Logs** để xem log container
2. Vào app → **Monitoring** để xem metrics
3. Test API: `https://your-backend-domain.com/`

---

## 🔄 Docker Image URL Format

```
ghcr.io/YOUR_USERNAME/medical-examination-assistant-be:latest
ghcr.io/YOUR_USERNAME/medical-examination-assistant-be:main
ghcr.io/YOUR_USERNAME/medical-examination-assistant-be:<commit_sha>
```

---

## 🔧 Troubleshooting

### Lỗi "unauthorized" khi pull image

- Kiểm tra Registry credentials trong Dokploy
- Đảm bảo PAT có permission `read:packages`
- Image phải public hoặc user có quyền access

### Lỗi kết nối Database

- Sử dụng **Internal URL** (container name)
- Đảm bảo database và app trong cùng Docker network

### Image không cập nhật

- Kiểm tra GitHub Actions đã chạy thành công chưa
- Trong Dokploy, click **Redeploy** để pull image mới
