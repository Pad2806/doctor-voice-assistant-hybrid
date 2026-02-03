# 🚀 Hướng Dẫn Deploy Lên Dokploy - Complete Guide

## 📋 Mục Lục

1. [Viết Dockerfile cho Frontend (Next.js)](#-1-viết-dockerfile-cho-frontend-nextjs)
2. [Viết Dockerfile cho Backend (NestJS)](#-2-viết-dockerfile-cho-backend-nestjs)
3. [Viết GitHub Actions Workflow](#-3-viết-github-actions-workflow)
4. [Cấu hình Next.js cho Docker](#-4-cấu-hình-nextjs-cho-docker)
5. [Truy cập Web đã Deploy](#-5-truy-cập-web-đã-deploy)
6. [Các lỗi thường gặp và cách khắc phục](#-6-các-lỗi-thường-gặp-và-cách-khắc-phục)
7. [Checklist trước khi Deploy](#-7-checklist-trước-khi-deploy)
8. [Quy trình Deploy hoàn chỉnh](#-8-quy-trình-deploy-hoàn-chỉnh)

---

## 🐳 1. Viết Dockerfile cho Frontend (Next.js)

### 1.1 Cấu trúc Multi-stage Build

Next.js cần multi-stage build để tối ưu image size và bảo mật:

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
# Các biến NEXT_PUBLIC_* phải được set tại đây vì chúng được bake vào build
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

### 1.2 Giải thích các phần quan trọng

| Phần | Giải thích |
|------|-----------|
| `node:20-slim` | Base image nhẹ, phù hợp production |
| `ARG NEXT_PUBLIC_*` | Nhận biến từ GitHub Actions build-args |
| `output: standalone` | Next.js tạo server.js độc lập |
| `HOSTNAME="0.0.0.0"` | Cho phép truy cập từ bên ngoài container |
| `USER nextjs` | Bảo mật: không chạy root |
| `HEALTHCHECK` | Dokploy kiểm tra container healthy |

### 1.3 Lưu ý quan trọng cho Next.js

⚠️ **NEXT_PUBLIC_* Variables**: Các biến này được **bake vào lúc build**, KHÔNG thể thay đổi runtime!

```
✅ Đúng cách: Set trong GitHub Secrets → Pass qua build-args
❌ Sai cách: Set trong Dokploy Environment Variables
```

---

## 🐳 2. Viết Dockerfile cho Backend (NestJS)

### 2.1 Cấu trúc Multi-stage Build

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
# Bỏ dòng này nếu không có folder data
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

### 2.2 So sánh Frontend vs Backend Dockerfile

| Aspect | Frontend (Next.js) | Backend (NestJS) |
|--------|-------------------|------------------|
| Base image | `node:20-slim` | `node:20-alpine` |
| Port | `3000` | `4000` |
| Build output | `.next/standalone` + `server.js` | `dist/main.js` |
| Build-time ENV | ✅ Cần `ARG NEXT_PUBLIC_*` | ❌ Không cần (dùng runtime ENV) |
| Start command | `node server.js` | `node dist/main.js` |

### 2.3 Lưu ý cho Backend

- **Runtime ENV**: Backend có thể nhận ENV từ Dokploy Environment Variables
- **Database URL**: Set trong Dokploy, không cần bake vào image
- **API Keys**: Set trong Dokploy Environment Variables

---

## 📜 3. Viết GitHub Actions Workflow

### 3.1 Workflow cho Frontend

Tạo file: `.github/workflows/deploy.yml`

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

### 3.2 Workflow cho Backend

Tạo file: `.github/workflows/deploy.yml`

```yaml
name: Build and Deploy Backend

on:
  push:
    branches:
      - main
      - master
  workflow_dispatch:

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
          # Backend không cần build-args vì dùng runtime ENV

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

### 3.3 So sánh Frontend vs Backend Workflow

| Aspect | Frontend | Backend |
|--------|----------|---------|
| `build-args` | ✅ Cần pass `NEXT_PUBLIC_*` | ❌ Không cần |
| GitHub Secrets cần thiết | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chỉ `DOKPLOY_WEBHOOK_URL` (optional) |

### 3.4 Cấu hình GitHub Repository

#### Bước 1: Bật GitHub Packages

1. Vào GitHub repo → **Settings** → **Actions** → **General**
2. Scroll xuống **Workflow permissions**
3. Chọn **Read and write permissions**
4. Check ✅ **Allow GitHub Actions to create and approve pull requests**
5. Click **Save**

#### Bước 2: Thêm Secrets

1. Vào repo → **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret**
3. Thêm các secrets:

**Cho Frontend:**
| Secret Name | Value | Bắt buộc |
|-------------|-------|----------|
| `NEXT_PUBLIC_API_URL` | `https://your-backend.traefik.me` | ✅ |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxx.supabase.co` | Tùy project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGc...` | Tùy project |
| `DOKPLOY_WEBHOOK_URL` | Webhook URL từ Dokploy | Optional |

**Cho Backend:**
| Secret Name | Value | Bắt buộc |
|-------------|-------|----------|
| `DOKPLOY_WEBHOOK_URL` | Webhook URL từ Dokploy | Optional |

---

## ⚙️ 4. Cấu hình Next.js cho Docker

### 4.1 Cập nhật next.config.ts

**BẮT BUỘC** phải có `output: "standalone"` để Next.js tạo server.js độc lập:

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

### 4.2 Tại sao cần `output: standalone`?

| Không có standalone | Có standalone |
|---------------------|---------------|
| Cần cả `node_modules` (~500MB+) | Chỉ cần files cần thiết (~50MB) |
| `npm start` | `node server.js` |
| Chậm hơn | Nhanh hơn |
| Image size lớn | Image size nhỏ |

### 4.3 Tạo file .dockerignore

Tạo file `.dockerignore` để tránh copy files không cần thiết:

```
# Dependencies
node_modules

# Build outputs
.next

# Environment files (sử dụng build-args thay vì)
.env*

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

---

## 🌐 5. Truy Cập Web Đã Deploy

### 5.1 Sử dụng Domain do Traefik tự động tạo

Dokploy sử dụng **Traefik** làm reverse proxy và tự động tạo domain có format:

```
https://<app-name>-<random-id>-<server-ip>.traefik.me
```

**Ví dụ:**
- Backend: `https://bookingclinic-meabe-ohsw4g-627a72-104-248-157-70.traefik.me`
- Frontend: `https://bookingclinic-meafe-hhl2hb-b73897-104-248-157-70.traefik.me`

### 5.2 Tìm URL trong Dokploy

1. Đăng nhập vào **Dokploy Dashboard**
2. Vào **Application** (Frontend hoặc Backend)
3. Click tab **Domains**
4. URL sẽ hiển thị ở đây

### 5.3 Tạo Domain (nếu chưa có)

1. Vào app → **Domains** → **Add Domain**
2. Chọn **Generate Domain** để Dokploy tự tạo subdomain `.traefik.me`
3. Hoặc nhập domain riêng nếu bạn có
4. **Quan trọng**: Điền đúng **Container Port**:
   - Frontend (Next.js): `3000`
   - Backend (NestJS): `4000`
5. Click **Save**
6. Click **Deploy**

---

## ⚠️ 6. Các Lỗi Thường Gặp và Cách Khắc Phục

### 🔴 Lỗi 1: Bad Gateway (502)

**Triệu chứng:**
- Truy cập URL hiển thị "Bad Gateway"

**Nguyên nhân:**
- Container không chạy
- Port mapping sai (Container Port trong Domain không đúng)
- Health check fail

**Cách khắc phục:**

```
1. Kiểm tra Container đang chạy:
   → App → Logs → Xem có lỗi không

2. Kiểm tra Domain Port:
   → App → Domains → Edit
   → Container Port phải đúng:
     • Frontend: 3000
     • Backend: 4000
   → Save → Redeploy

3. Kiểm tra Health Check:
   → App → Logs → Tìm "health check"
```

---

### 🔴 Lỗi 2: Frontend không kết nối được Backend

**Triệu chứng:**
- Console hiển thị: `net::ERR_CONNECTION_REFUSED`
- API calls đến `localhost:4000` thay vì Backend URL
- Lỗi: `ApiClientError: Network error: Unable to connect to server`

**Nguyên nhân:**
- `NEXT_PUBLIC_API_URL` bị bake vào image với giá trị mặc định `http://localhost:4000`
- Chưa set GitHub Secret trước khi build

**⚠️ Quan trọng:** Với Next.js, biến `NEXT_PUBLIC_*` được **bake vào lúc build**, KHÔNG thể thay đổi runtime bằng Environment Variables trong Dokploy!

**Cách khắc phục:**

```
Bước 1: Thêm GitHub Secret
   → GitHub Repo → Settings → Secrets → Actions
   → New repository secret:
     Name: NEXT_PUBLIC_API_URL
     Value: https://your-backend-url.traefik.me
     (KHÔNG có dấu / ở cuối!)

Bước 2: Rebuild Image
   → GitHub → Actions → Build and Deploy Frontend
   → Run workflow

Bước 3: Redeploy trên Dokploy
   → Dokploy → Frontend App → Deploy
```

---

### 🔴 Lỗi 3: Port Already In Use

**Triệu chứng:**
```
(HTTP code 400) unexpected - rpc error: code = InvalidArgument 
desc = port '3000' is already in use by service 'dokploy'
```

**Nguyên nhân:**
- Port 3000 đã bị Dokploy Dashboard chiếm dụng
- Đang cố publish port trùng với service khác

**Cách khắc phục:**

```
Cách 1: Xóa Port Mapping (Khuyến nghị khi dùng Domain)
   → App → Advanced → Ports
   → Xóa tất cả port mapping
   → Save → Deploy
   
   ✅ Traefik sẽ tự route traffic qua Domain

Cách 2: Đổi Published Port
   → App → Advanced → Ports
   → Đổi Published Port: 3000 → 3001 (hoặc port khác)
   → Target Port: giữ nguyên 3000
   → Save → Deploy
```

**Lưu ý:**
- **Target Port** = Port container lắng nghe (định nghĩa trong Dockerfile)
- **Published Port** = Port expose ra host (phải unique trên server)
- Khi dùng **Domain + Traefik**, thường **không cần** Published Port

---

### 🔴 Lỗi 4: GitHub Actions Webhook Fail (Exit code 60)

**Triệu chứng:**
- Build and Push Docker Image ✅ thành công
- Trigger Dokploy Deployment ❌ fail với exit code 60

**Nguyên nhân:**
- Chưa set `DOKPLOY_WEBHOOK_URL` secret
- SSL certificate issue
- Network timeout

**Cách khắc phục:**

```
Option 1: Deploy thủ công (Nhanh)
   → Image đã build thành công
   → Vào Dokploy → App → Deploy
   
Option 2: Cấu hình Webhook (Auto-deploy)
   Bước 1: Lấy Webhook URL
      → Dokploy → App → Deployments → Webhook
      → Copy URL
   
   Bước 2: Thêm GitHub Secret
      → GitHub → Settings → Secrets → Actions
      → New secret:
        Name: DOKPLOY_WEBHOOK_URL
        Value: <Webhook URL>
```

---

## ✅ 7. Checklist Trước Khi Deploy

### Backend Checklist

| # | Kiểm tra | Giá trị đúng |
|---|----------|-------------|
| 1 | Dockerfile EXPOSE port | `4000` |
| 2 | Domain Container Port | `4000` |
| 3 | Environment Variables | Database URL, API Keys, etc. |
| 4 | Logs không có lỗi | ✅ |

### Frontend Checklist

| # | Kiểm tra | Giá trị đúng |
|---|----------|-------------|
| 1 | Dockerfile EXPOSE port | `3000` |
| 2 | `next.config.ts` có `output: "standalone"` | ✅ |
| 3 | Domain Container Port | `3000` |
| 4 | GitHub Secret `NEXT_PUBLIC_API_URL` | Backend URL (không có `/` cuối) |
| 5 | Image đã rebuild với API URL đúng | ✅ Re-run GitHub Actions |
| 6 | Không có Port conflict | Xóa hoặc đổi Published Port |

---

## 🔄 8. Quy Trình Deploy Hoàn Chỉnh

### Thứ tự Deploy

```
1. Database (nếu có)  →  Lấy connection string
       ↓
2. Backend            →  Lấy Backend URL
       ↓
3. Frontend           →  Set NEXT_PUBLIC_API_URL = Backend URL
```

### Quy trình chi tiết

#### Bước 1: Deploy Backend

```bash
# 1. Push code lên GitHub (trigger GitHub Actions)
git add .
git commit -m "Deploy backend"
git push origin main

# 2. Đợi GitHub Actions build xong

# 3. Vào Dokploy
#    → Create Application
#    → Provider: Docker
#    → Image: ghcr.io/YOUR_USERNAME/medical-examination-assistant-be:latest
#    → Domains: Add Domain → Container Port: 4000

# 4. Deploy
```

#### Bước 2: Cấu hình GitHub Secrets cho Frontend

```
GitHub → medical-examination-assistant-fe → Settings → Secrets → Actions

Thêm các secrets:
├── NEXT_PUBLIC_API_URL = https://your-backend.traefik.me
├── NEXT_PUBLIC_SUPABASE_URL = https://xxx.supabase.co
└── NEXT_PUBLIC_SUPABASE_ANON_KEY = your_anon_key
```

#### Bước 3: Deploy Frontend

```bash
# 1. Push code hoặc trigger workflow thủ công
git push origin main
# Hoặc: GitHub → Actions → Run workflow

# 2. Đợi build xong

# 3. Vào Dokploy
#    → Create Application
#    → Provider: Docker  
#    → Image: ghcr.io/YOUR_USERNAME/medical-examination-assistant-fe:latest
#    → Domains: Add Domain → Container Port: 3000
#    → Advanced → Ports: XÓA tất cả (để Traefik xử lý)

# 4. Deploy
```

#### Bước 4: Verify

```
1. Truy cập Backend URL → Phải thấy API response
2. Truy cập Frontend URL → Phải load được app
3. Mở DevTools → Console → Không có ERR_CONNECTION_REFUSED
4. Test tính năng (Dashboard, Tạo bệnh nhân, etc.)
```

---

## 📝 9. Lưu Ý Quan Trọng

### NEXT_PUBLIC_* Variables

| Loại biến | Khi nào apply | Cách set |
|-----------|--------------|----------|
| `NEXT_PUBLIC_*` | Build time | GitHub Secrets → Rebuild image |
| Các biến khác (GROQ_API_KEY, GOOGLE_API_KEY, etc.) | Runtime | Dokploy Environment Variables |

### Khi nào cần Rebuild Frontend

- ✅ Thay đổi `NEXT_PUBLIC_API_URL` → **Phải rebuild**
- ✅ Thay đổi Supabase URL/Key → **Phải rebuild**
- ❌ Thay đổi `GROQ_API_KEY`, `GOOGLE_API_KEY` → Chỉ cần redeploy

### Port Reference

| Service | Container Port | Published Port |
|---------|---------------|----------------|
| Dokploy Dashboard | 3000 | 3000 (reserved) |
| Frontend (Next.js) | 3000 | Không cần (dùng Domain) |
| Backend (NestJS) | 4000 | Không cần (dùng Domain) |
| Database (PostgreSQL) | 5432 | 5432 (nếu cần external access) |

---

## 🆘 10. Troubleshooting Quick Reference

| Lỗi | Nguyên nhân | Fix nhanh |
|-----|-------------|-----------|
| Bad Gateway | Port sai | Đổi Container Port trong Domains |
| ERR_CONNECTION_REFUSED | API URL sai | Rebuild FE với đúng NEXT_PUBLIC_API_URL |
| Port already in use | Port conflict | Xóa Published Port trong Advanced → Ports |
| Webhook exit code 60 | Chưa set webhook | Deploy thủ công hoặc thêm secret |
| Image not found | Registry auth fail | Kiểm tra PAT và Registry trong Dokploy |
| Health check fail | App crash | Xem Logs để debug |

---

## 📚 11. Tài Liệu Liên Quan

- [DEPLOY_FE.md](./DEPLOY_FE.md) - Hướng dẫn deploy Frontend chi tiết
- [DEPLOY_BE.md](./DEPLOY_BE.md) - Hướng dẫn deploy Backend chi tiết

---

## 🎯 12. Cấu trúc thư mục cần có

### Frontend (Next.js)

```
medical-examination-assistant-fe/
├── .github/
│   └── workflows/
│       └── deploy.yml          # GitHub Actions workflow
├── Dockerfile                   # Multi-stage Dockerfile
├── .dockerignore               # Ignore files khi build
├── next.config.ts              # Phải có output: "standalone"
├── package.json
└── src/
    └── ...
```

### Backend (NestJS)

```
medical-examination-assistant-be/
├── .github/
│   └── workflows/
│       └── deploy.yml          # GitHub Actions workflow
├── Dockerfile                   # Multi-stage Dockerfile
├── .dockerignore               # Ignore files khi build
├── package.json
├── data/                        # Optional: static files, RAG data
└── src/
    └── ...
```

---

*Cập nhật lần cuối: 30/01/2026*

