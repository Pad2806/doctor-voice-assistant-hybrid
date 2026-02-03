# 🚀 Hướng Dẫn Deploy Lên Dokploy - Complete Guide

Hướng dẫn chi tiết từng bước deploy ứng dụng Next.js (Frontend) và NestJS (Backend) lên Dokploy sử dụng GitHub Actions và GitHub Container Registry (ghcr.io).

---

# 📦 PHẦN 1: DEPLOY BACKEND (NestJS)

Quy trình hoàn chỉnh từ viết Dockerfile đến deploy Backend thành công.

---

## Bước 1.1: Tạo Dockerfile cho Backend

Tạo file `Dockerfile` trong thư mục gốc của Backend project:

```dockerfile
# ================================
# Stage 1: Build
# ================================
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including devDependencies for build)
RUN npm ci --only=production=false

# Copy source code
COPY . .

# Build the application
RUN npm run build

# ================================
# Stage 2: Production
# ================================
FROM node:20-alpine AS production

WORKDIR /app

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copy package files
COPY package*.json ./

# Install only production dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist

# Copy data folder if exists (for RAG/embeddings, static files, etc.)
# ⚠️ LƯU Ý: Bỏ dòng này nếu project không có folder data
COPY --chown=nestjs:nodejs data ./data

# Set ownership
RUN chown -R nestjs:nodejs /app

# Switch to non-root user
USER nestjs

# Expose port
EXPOSE 4000

# Set environment variables
ENV NODE_ENV=production
ENV PORT=4000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:4000/ || exit 1

# Start the application
CMD ["node", "dist/main.js"]
```

### ⚠️ LƯU Ý Bước 1.1:

| # | Lưu ý | Giải thích |
|---|-------|------------|
| 1 | `EXPOSE 4000` | Port mà NestJS lắng nghe, phải khớp với `PORT` trong `main.ts` |
| 2 | `COPY data ./data` | Chỉ cần nếu có folder data (RAG, embeddings). **Xóa dòng này nếu không có** |
| 3 | `node:20-alpine` | Image nhẹ (~50MB), phù hợp production |
| 4 | Multi-stage build | Giảm image size, không chứa devDependencies |
| 5 | `USER nestjs` | Bảo mật: không chạy container với root |

---

## Bước 1.2: Tạo file .dockerignore cho Backend

Tạo file `.dockerignore` trong thư mục gốc:

```
# Dependencies
node_modules

# Build outputs
dist

# Environment files
.env
.env.*

# Git
.git
.gitignore

# IDE
.vscode
.idea

# Logs
*.log
logs

# Test
coverage
test

# Misc
README.md
.prettierrc
.eslintrc*
```

### ⚠️ LƯU Ý Bước 1.2:

| # | Lưu ý |
|---|-------|
| 1 | **PHẢI** ignore `node_modules` để tránh conflict và giảm thời gian build |
| 2 | **PHẢI** ignore `.env` vì sẽ dùng Environment Variables trong Dokploy |

---

## Bước 1.3: Tạo GitHub Actions Workflow cho Backend

Tạo file `.github/workflows/deploy.yml`:

```yaml
name: Build and Deploy Backend

on:
  push:
    branches:
      - main
      - master
  workflow_dispatch:  # Cho phép trigger thủ công

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  build-and-push:
    name: Build and Push Docker Image
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
      id-token: write
      attestations: write
    
    outputs:
      image_tag: ${{ steps.meta.outputs.tags }}
      image_digest: ${{ steps.build.outputs.digest }}

    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Log in to GitHub Container Registry
        uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Extract metadata for Docker
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=ref,event=branch
            type=sha,prefix=
            type=raw,value=latest,enable={{is_default_branch}}

      - name: Build and push Docker image
        id: build
        uses: docker/build-push-action@v5
        with:
          context: .
          file: ./Dockerfile
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
          platforms: linux/amd64

      - name: Generate artifact attestation
        uses: actions/attest-build-provenance@v1
        continue-on-error: true
        with:
          subject-name: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          subject-digest: ${{ steps.build.outputs.digest }}
          push-to-registry: true

  trigger-dokploy:
    name: Trigger Dokploy Deployment
    runs-on: ubuntu-latest
    needs: build-and-push
    if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/master'
    
    steps:
      - name: Trigger Dokploy Webhook
        run: |
          if [ -z "${{ secrets.DOKPLOY_WEBHOOK_URL }}" ]; then
            echo "⚠️ DOKPLOY_WEBHOOK_URL not set. Skipping Dokploy trigger."
            echo "Docker image has been pushed to: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest"
            exit 0
          fi
          
          echo "🚀 Triggering Dokploy deployment..."
          
          response=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${{ secrets.DOKPLOY_WEBHOOK_URL }}")
          
          if [ "$response" -eq 200 ] || [ "$response" -eq 201 ] || [ "$response" -eq 204 ]; then
            echo "✅ Dokploy deployment triggered successfully! (HTTP $response)"
          else
            echo "⚠️ Dokploy webhook returned HTTP $response"
          fi

      - name: Deployment Summary
        run: |
          echo "## 🚀 Backend Deployment Summary" >> $GITHUB_STEP_SUMMARY
          echo "" >> $GITHUB_STEP_SUMMARY
          echo "| Item | Value |" >> $GITHUB_STEP_SUMMARY
          echo "|------|-------|" >> $GITHUB_STEP_SUMMARY
          echo "| **Image** | \`${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest\` |" >> $GITHUB_STEP_SUMMARY
          echo "| **Branch** | ${{ github.ref_name }} |" >> $GITHUB_STEP_SUMMARY
          echo "| **Commit** | \`${{ github.sha }}\` |" >> $GITHUB_STEP_SUMMARY
```

### ⚠️ LƯU Ý Bước 1.3:

| # | Lưu ý | Giải thích |
|---|-------|------------|
| 1 | **Backend KHÔNG cần build-args** | Khác với Frontend, Backend dùng runtime ENV |
| 2 | `DOKPLOY_WEBHOOK_URL` là optional | Nếu không set, vẫn build image thành công, chỉ cần deploy thủ công |
| 3 | `GITHUB_TOKEN` tự động có sẵn | Không cần tạo secret riêng |

---

## Bước 1.4: Cấu hình GitHub Repository

### 1.4.1 Bật GitHub Packages

1. Vào GitHub repo → **Settings** → **Actions** → **General**
2. Scroll xuống **Workflow permissions**
3. Chọn **Read and write permissions**
4. Check ✅ **Allow GitHub Actions to create and approve pull requests**
5. Click **Save**

### 1.4.2 Thêm Secrets (Optional)

Chỉ cần thêm nếu muốn auto-deploy:

1. Vào repo → **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret**
3. Thêm:

| Secret Name | Value | Bắt buộc |
|-------------|-------|----------|
| `DOKPLOY_WEBHOOK_URL` | Webhook URL từ Dokploy | ❌ Optional |

### ⚠️ LƯU Ý Bước 1.4:

| # | Lưu ý |
|---|-------|
| 1 | **PHẢI** bật "Read and write permissions" nếu không sẽ lỗi push image |
| 2 | Webhook URL lấy sau khi tạo app trong Dokploy |

---

## Bước 1.5: Push Code và Build Image

```bash
# 1. Commit changes
git add .
git commit -m "Add Docker and GitHub Actions for deployment"

# 2. Push to GitHub
git push origin main
```

Sau khi push:
1. Vào **GitHub** → **Actions**
2. Xem workflow **"Build and Deploy Backend"** đang chạy
3. Đợi hoàn thành (~3-5 phút)

### ⚠️ LƯU Ý Bước 1.5:

| # | Lưu ý | Cách fix |
|---|-------|----------|
| 1 | Lỗi `npm ci` fail | Kiểm tra `package-lock.json` có commit không |
| 2 | Lỗi `unauthorized` | Kiểm tra Workflow permissions đã bật |

---

## Bước 1.6: Tạo Personal Access Token (PAT)

Cần PAT để Dokploy pull image từ ghcr.io:

1. Vào GitHub → **Settings** (của account) → **Developer settings**
2. **Personal access tokens** → **Tokens (classic)**
3. Click **Generate new token (classic)**
4. Đặt tên: `dokploy-registry`
5. Chọn scopes:
   - ✅ `read:packages`
6. Click **Generate token**
7. **⚠️ COPY TOKEN NGAY** - sẽ không thể xem lại!

---

## Bước 1.7: Cấu hình Dokploy

### 1.7.1 Thêm Registry (nếu chưa có)

1. Đăng nhập **Dokploy Dashboard**
2. Vào **Settings** → **Registry** → **Add Registry**
3. Điền:
   - **Registry URL**: `ghcr.io`
   - **Username**: GitHub username của bạn
   - **Password**: PAT vừa tạo ở Bước 1.6
4. Click **Save**

### 1.7.2 Tạo Application

1. Click **Create Application** → **Application**
2. Đặt tên: `mea-backend` (hoặc tên tùy ý)
3. Click **Create**

### 1.7.3 Cấu hình Docker Provider

1. Vào app vừa tạo → **General** → **Provider**
2. Chọn **Docker**
3. Điền:
   - **Docker Image**: `ghcr.io/YOUR_USERNAME/medical-examination-assistant-be:latest`
   - **Registry**: Chọn registry ghcr.io vừa thêm

### 1.7.4 Cấu hình Environment Variables

Vào **Environment** → thêm các biến:

```env
# Database
DATABASE_URL=postgresql://user:password@host:5432/dbname
# Hoặc nếu dùng internal DB trong Dokploy:
# DATABASE_URL=postgresql://root:123456@bookingclinic-db-oeeoow:5432/booking_clinic_db

# Supabase (nếu dùng)
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# AI/ML API Keys
GROQ_API_KEY=your_groq_api_key
GOOGLE_API_KEY=your_google_api_key

# App
NODE_ENV=production
PORT=4000
```

### 1.7.5 Cấu hình Domain

1. Vào **Domains** → **Add Domain**
2. Click **Generate Domain** (tự tạo subdomain .traefik.me)
3. **⚠️ QUAN TRỌNG**: Container Port = `4000`
4. Click **Save**

### ⚠️ LƯU Ý Bước 1.7:

| # | Lưu ý | Giải thích |
|---|-------|------------|
| 1 | **Container Port PHẢI là 4000** | Nếu sai sẽ gặp lỗi "Bad Gateway" |
| 2 | **KHÔNG cần Published Port** | Traefik tự xử lý routing qua Domain |
| 3 | Database URL | Dùng internal hostname nếu DB cùng server |

---

## Bước 1.8: Deploy Backend

1. Vào app → **Deployments**
2. Click **Deploy**
3. Đợi deployment hoàn thành
4. Kiểm tra **Logs** nếu có lỗi

---

## Bước 1.9: Verify Backend

1. Truy cập URL Backend:
   ```
   https://your-backend-xxx.traefik.me
   ```
2. Phải thấy response (có thể là 404 hoặc JSON tùy app)
3. **KHÔNG được thấy "Bad Gateway"**

### ⚠️ LƯU Ý Bước 1.9:

| Lỗi | Nguyên nhân | Cách fix |
|-----|-------------|----------|
| Bad Gateway | Container Port sai | Domains → Edit → Container Port = 4000 |
| Bad Gateway | Container crash | Xem Logs để debug |
| 404 Not Found | Bình thường nếu không có route `/` | Test endpoint khác như `/health` |

---

## ✅ Hoàn thành Deploy Backend!

Sau khi hoàn thành, bạn có:
- ✅ Docker image tại: `ghcr.io/YOUR_USERNAME/medical-examination-assistant-be:latest`
- ✅ Backend URL: `https://your-backend-xxx.traefik.me`

**⚠️ LƯU LẠI Backend URL** - sẽ cần cho Frontend!

---
---
---

# 🎨 PHẦN 2: DEPLOY FRONTEND (Next.js)

Quy trình hoàn chỉnh từ viết Dockerfile đến deploy Frontend thành công.

**⚠️ QUAN TRỌNG**: Deploy Backend TRƯỚC, lấy Backend URL, rồi mới deploy Frontend!

---

## Bước 2.1: Cấu hình Next.js cho Docker

**BẮT BUỘC** cập nhật `next.config.ts` (hoặc `next.config.js`):

```typescript
// next.config.ts
import { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",  // ⚠️ BẮT BUỘC cho Docker deployment
  
  // Prevents Next.js from looking for dependencies in parent directory
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
```

### ⚠️ LƯU Ý Bước 2.1:

| # | Lưu ý | Giải thích |
|---|-------|------------|
| 1 | **`output: "standalone"` là BẮT BUỘC** | Không có sẽ không thể build Docker |
| 2 | Tạo `server.js` độc lập | Giảm image size từ ~500MB xuống ~50MB |

---

## Bước 2.2: Tạo Dockerfile cho Frontend

Tạo file `Dockerfile` trong thư mục gốc của Frontend project:

```dockerfile
# ================================
# Stage 1: Dependencies
# ================================
FROM node:20-slim AS deps

WORKDIR /app

# Install OpenSSL for Prisma/Drizzle (if needed)
RUN apt-get update && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# Copy package files and npmrc
COPY package*.json ./
COPY .npmrc* ./

# Install dependencies with legacy peer deps (nếu có conflict)
RUN npm ci --legacy-peer-deps

# ================================
# Stage 2: Build
# ================================
FROM node:20-slim AS builder

WORKDIR /app

# Copy dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# ⚠️ QUAN TRỌNG: Build-time environment variables
# Các biến NEXT_PUBLIC_* phải được set tại đây vì chúng được BAKE vào build
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ARG NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder

ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY

# Disable Next.js telemetry
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Build the application
RUN npm run build

# ================================
# Stage 3: Production
# ================================
FROM node:20-slim AS production

WORKDIR /app

# Install wget for healthcheck
RUN apt-get update && apt-get install -y wget && rm -rf /var/lib/apt/lists/*

# Create non-root user for security
RUN groupadd -g 1001 nodejs && \
    useradd -u 1001 -g nodejs nextjs

# Set environment
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV NEXT_TELEMETRY_DISABLED=1

# Copy necessary files from builder (standalone output)
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Set ownership
RUN chown -R nextjs:nodejs /app

# Switch to non-root user
USER nextjs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/ || exit 1

# Start the application
CMD ["node", "server.js"]
```

### ⚠️ LƯU Ý Bước 2.2 (RẤT QUAN TRỌNG):

| # | Lưu ý | Giải thích |
|---|-------|------------|
| 1 | **`ARG NEXT_PUBLIC_*`** | Nhận giá trị từ GitHub Actions build-args |
| 2 | **NEXT_PUBLIC_* được BAKE vào build** | KHÔNG thể thay đổi sau khi build xong |
| 3 | `HOSTNAME="0.0.0.0"` | Cho phép truy cập từ bên ngoài container |
| 4 | `--legacy-peer-deps` | Cần nếu có dependency conflict |
| 5 | 3-stage build | deps → builder → production để tối ưu |

---

## Bước 2.3: Tạo file .dockerignore cho Frontend

Tạo file `.dockerignore` trong thư mục gốc:

```
# Dependencies
node_modules

# Build outputs
.next

# Environment files (sử dụng build-args thay vì)
.env
.env.*
.env.local

# Git
.git
.gitignore

# IDE
.vscode
.idea

# Misc
README.md
*.log
```

### ⚠️ LƯU Ý Bước 2.3:

| # | Lưu ý |
|---|-------|
| 1 | **PHẢI** ignore `.env.local` vì sẽ dùng build-args |
| 2 | **PHẢI** ignore `.next` để build fresh |

---

## Bước 2.4: Tạo GitHub Actions Workflow cho Frontend

Tạo file `.github/workflows/deploy.yml`:

```yaml
name: Build and Deploy Frontend

on:
  push:
    branches:
      - main
      - master
  workflow_dispatch:  # Cho phép trigger thủ công

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  build-and-push:
    name: Build and Push Docker Image
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
      id-token: write
      attestations: write
    
    outputs:
      image_tag: ${{ steps.meta.outputs.tags }}
      image_digest: ${{ steps.build.outputs.digest }}

    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Log in to GitHub Container Registry
        uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Extract metadata for Docker
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=ref,event=branch
            type=sha,prefix=
            type=raw,value=latest,enable={{is_default_branch}}

      - name: Build and push Docker image
        id: build
        uses: docker/build-push-action@v5
        with:
          context: .
          file: ./Dockerfile
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
          platforms: linux/amd64
          # ⚠️ QUAN TRỌNG: Pass build-args cho NEXT_PUBLIC_* variables
          build-args: |
            NEXT_PUBLIC_API_URL=${{ secrets.NEXT_PUBLIC_API_URL }}
            NEXT_PUBLIC_SUPABASE_URL=${{ secrets.NEXT_PUBLIC_SUPABASE_URL }}
            NEXT_PUBLIC_SUPABASE_ANON_KEY=${{ secrets.NEXT_PUBLIC_SUPABASE_ANON_KEY }}

      - name: Generate artifact attestation
        uses: actions/attest-build-provenance@v1
        continue-on-error: true
        with:
          subject-name: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          subject-digest: ${{ steps.build.outputs.digest }}
          push-to-registry: true

  trigger-dokploy:
    name: Trigger Dokploy Deployment
    runs-on: ubuntu-latest
    needs: build-and-push
    if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/master'
    
    steps:
      - name: Trigger Dokploy Webhook
        run: |
          if [ -z "${{ secrets.DOKPLOY_WEBHOOK_URL }}" ]; then
            echo "⚠️ DOKPLOY_WEBHOOK_URL not set. Skipping Dokploy trigger."
            echo "Docker image has been pushed to: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest"
            exit 0
          fi
          
          echo "🚀 Triggering Dokploy deployment..."
          
          response=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${{ secrets.DOKPLOY_WEBHOOK_URL }}")
          
          if [ "$response" -eq 200 ] || [ "$response" -eq 201 ] || [ "$response" -eq 204 ]; then
            echo "✅ Dokploy deployment triggered successfully! (HTTP $response)"
          else
            echo "⚠️ Dokploy webhook returned HTTP $response"
          fi

      - name: Deployment Summary
        run: |
          echo "## 🚀 Frontend Deployment Summary" >> $GITHUB_STEP_SUMMARY
          echo "" >> $GITHUB_STEP_SUMMARY
          echo "| Item | Value |" >> $GITHUB_STEP_SUMMARY
          echo "|------|-------|" >> $GITHUB_STEP_SUMMARY
          echo "| **Image** | \`${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest\` |" >> $GITHUB_STEP_SUMMARY
          echo "| **Branch** | ${{ github.ref_name }} |" >> $GITHUB_STEP_SUMMARY
          echo "| **Commit** | \`${{ github.sha }}\` |" >> $GITHUB_STEP_SUMMARY
```

### ⚠️ LƯU Ý Bước 2.4 (KHÁC VỚI BACKEND):

| # | Lưu ý | Giải thích |
|---|-------|------------|
| 1 | **CÓ `build-args`** | Backend KHÔNG có, Frontend PHẢI có |
| 2 | **NEXT_PUBLIC_API_URL** | Phải set backend URL đã deploy ở Phần 1 |
| 3 | Secrets được pass vào build | Bake vào image lúc build |

---

## Bước 2.5: Cấu hình GitHub Repository

### 2.5.1 Bật GitHub Packages

(Giống Bước 1.4.1)

1. Vào GitHub repo → **Settings** → **Actions** → **General**
2. Scroll xuống **Workflow permissions**
3. Chọn **Read and write permissions**
4. Check ✅ **Allow GitHub Actions to create and approve pull requests**
5. Click **Save**

### 2.5.2 Thêm Secrets (BẮT BUỘC cho Frontend)

1. Vào repo → **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret**
3. Thêm các secrets:

| Secret Name | Value | Bắt buộc |
|-------------|-------|----------|
| `NEXT_PUBLIC_API_URL` | `https://your-backend-xxx.traefik.me` | ✅ **BẮT BUỘC** |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxx.supabase.co` | Tùy project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGc...` | Tùy project |
| `DOKPLOY_WEBHOOK_URL` | Webhook URL từ Dokploy | ❌ Optional |

### ⚠️ LƯU Ý Bước 2.5 (RẤT QUAN TRỌNG):

| # | Lưu ý | Giải thích |
|---|-------|------------|
| 1 | **`NEXT_PUBLIC_API_URL` là BẮT BUỘC** | Nếu không set, FE sẽ gọi `localhost:4000` |
| 2 | **URL KHÔNG có `/` ở cuối** | ✅ `https://abc.traefik.me` ❌ `https://abc.traefik.me/` |
| 3 | **Thay đổi URL = Rebuild image** | NEXT_PUBLIC_* được bake vào, không đổi runtime được |

---

## Bước 2.6: Push Code và Build Image

```bash
# 1. Commit changes
git add .
git commit -m "Add Docker and GitHub Actions for deployment"

# 2. Push to GitHub
git push origin main
```

Sau khi push:
1. Vào **GitHub** → **Actions**
2. Xem workflow **"Build and Deploy Frontend"** đang chạy
3. Đợi hoàn thành (~5-8 phút, lâu hơn BE)

### ⚠️ LƯU Ý Bước 2.6:

| # | Lỗi | Cách fix |
|---|-----|----------|
| 1 | `npm ci` fail | Kiểm tra `package-lock.json` có commit không |
| 2 | Build fail "standalone" | Kiểm tra `next.config.ts` có `output: "standalone"` |
| 3 | Cannot find module | Thêm `--legacy-peer-deps` vào Dockerfile |

---

## Bước 2.7: Cấu hình Dokploy

### 2.7.1 Tạo Application

1. Click **Create Application** → **Application**
2. Đặt tên: `mea-frontend` (hoặc tên tùy ý)
3. Click **Create**

### 2.7.2 Cấu hình Docker Provider

1. Vào app vừa tạo → **General** → **Provider**
2. Chọn **Docker**
3. Điền:
   - **Docker Image**: `ghcr.io/YOUR_USERNAME/medical-examination-assistant-fe:latest`
   - **Registry**: Chọn registry ghcr.io đã thêm

### 2.7.3 Cấu hình Environment Variables (Runtime)

Vào **Environment** → thêm các biến **KHÔNG phải** NEXT_PUBLIC_*:

```env
# AI/ML API Keys (runtime variables)
GROQ_API_KEY=your_groq_api_key
GOOGLE_API_KEY=your_google_api_key

# Database (if FE connects directly)
POSTGRES_URL=postgresql://user:pass@host:5432/db

# Node
NODE_ENV=production
PORT=3000
HOSTNAME=0.0.0.0
```

### ⚠️ LƯU Ý Bước 2.7.3:

| Loại biến | Khi nào apply | Set ở đâu |
|-----------|--------------|-----------|
| `NEXT_PUBLIC_*` | Build time | GitHub Secrets → Rebuild |
| Các biến khác | Runtime | Dokploy Environment |

### 2.7.4 Cấu hình Domain

1. Vào **Domains** → **Add Domain**
2. Click **Generate Domain**
3. **⚠️ QUAN TRỌNG**: Container Port = `3000`
4. Click **Save**

### 2.7.5 XÓA Port Mapping (QUAN TRỌNG)

1. Vào **Advanced** → **Ports**
2. **XÓA TẤT CẢ** port mapping
3. Click **Save**

### ⚠️ LƯU Ý Bước 2.7:

| # | Lưu ý | Giải thích |
|---|-------|------------|
| 1 | **Container Port = 3000** | Nếu sai → Bad Gateway |
| 2 | **PHẢI xóa Port Mapping** | Port 3000 đã bị Dokploy Dashboard chiếm |
| 3 | Traefik xử lý routing | Không cần Published Port |

---

## Bước 2.8: Deploy Frontend

1. Vào app → **Deployments**
2. Click **Deploy**
3. Đợi deployment hoàn thành
4. Kiểm tra **Logs** nếu có lỗi

### ⚠️ LƯU Ý Bước 2.8:

| Lỗi | Nguyên nhân | Cách fix |
|-----|-------------|----------|
| `port '3000' already in use` | Chưa xóa Port Mapping | Bước 2.7.5 |
| Container restart loop | Check Logs | Debug lỗi trong app |

---

## Bước 2.9: Verify Frontend

1. Truy cập URL Frontend:
   ```
   https://your-frontend-xxx.traefik.me
   ```
2. Phải thấy giao diện app
3. Mở **DevTools** → **Console**
4. Kiểm tra:
   - ❌ **KHÔNG** có `ERR_CONNECTION_REFUSED`
   - ❌ **KHÔNG** có request đến `localhost:4000`
   - ✅ Request đến URL Backend đã deploy

### ⚠️ LƯU Ý Bước 2.9:

| Lỗi | Nguyên nhân | Cách fix |
|-----|-------------|----------|
| `ERR_CONNECTION_REFUSED` | NEXT_PUBLIC_API_URL sai | Set secret đúng → Rebuild |
| Request đến `localhost:4000` | Chưa set secret | Thêm secret → Rebuild |
| Bad Gateway | Container Port sai | Domains → Container Port = 3000 |

---

## ✅ Hoàn thành Deploy Frontend!

Sau khi hoàn thành, bạn có:
- ✅ Docker image tại: `ghcr.io/YOUR_USERNAME/medical-examination-assistant-fe:latest`
- ✅ Frontend URL: `https://your-frontend-xxx.traefik.me`
- ✅ Frontend kết nối được Backend

---
---
---

# 📋 TỔNG KẾT

## Sự khác biệt giữa Backend và Frontend

| Aspect | Backend (NestJS) | Frontend (Next.js) |
|--------|-----------------|-------------------|
| Dockerfile Port | `4000` | `3000` |
| Build-time ENV | ❌ Không cần | ✅ Cần `ARG NEXT_PUBLIC_*` |
| GitHub Secrets | Optional | **BẮT BUỘC** `NEXT_PUBLIC_API_URL` |
| next.config.ts | Không có | Cần `output: "standalone"` |
| Environment Variables | Dokploy runtime | Build-time (NEXT_PUBLIC_*) + Dokploy runtime |
| Deploy trước | ✅ Deploy trước | Deploy sau khi có Backend URL |

## Thứ tự Deploy

```
1. Database (nếu có)  →  Lấy connection string
       ↓
2. Backend            →  Lấy Backend URL
       ↓
3. Frontend           →  Set NEXT_PUBLIC_API_URL = Backend URL
       ↓
4. Test tất cả
```

## Quick Troubleshooting

| Lỗi | Nguyên nhân | Fix |
|-----|-------------|-----|
| Bad Gateway | Container Port sai | Domains → Edit → Container Port đúng |
| ERR_CONNECTION_REFUSED (FE) | NEXT_PUBLIC_API_URL sai | Set GitHub Secret → Rebuild FE |
| Port already in use | Port conflict | Advanced → Ports → Xóa tất cả |
| Webhook exit code 60 | Chưa set webhook | Deploy thủ công trong Dokploy |
| Image not found | Registry auth | Kiểm tra PAT và Registry |
| npm ci fail | package-lock.json | Commit package-lock.json |

---

## Cấu trúc thư mục hoàn chỉnh

### Backend

```
medical-examination-assistant-be/
├── .github/
│   └── workflows/
│       └── deploy.yml
├── Dockerfile
├── .dockerignore
├── package.json
├── package-lock.json
├── data/                    # Optional
└── src/
```

### Frontend

```
medical-examination-assistant-fe/
├── .github/
│   └── workflows/
│       └── deploy.yml
├── Dockerfile
├── .dockerignore
├── next.config.ts           # output: "standalone"
├── package.json
├── package-lock.json
└── src/
```

---

*Cập nhật lần cuối: 30/01/2026*
