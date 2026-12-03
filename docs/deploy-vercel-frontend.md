# Hướng dẫn Triển khai Frontend lên Vercel & Kết nối Backend Docker

Tài liệu này mô tả cấu hình triển khai giao diện React/Vite (`frontend/`) lên Vercel để giữ nguyên cả chế độ Demo lẫn chế độ API đầy đủ kết nối với FastAPI backend chạy trong Docker container.

## 1. Cấu hình Project trên Vercel

Repository `chp0703/StudyFlow-AI` là monorepo, vì vậy khi tạo project trên Vercel cần trỏ `Root Directory` vào `frontend`:

- **Framework Preset:** `Vite`
- **Root Directory:** `frontend`
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Routing:** Đã cấu hình trong `frontend/vercel.json` (`rewrites` mọi đường dẫn về `/index.html`).

## 2. Biến môi trường trên Vercel (API Mode vs Demo Mode)

Theo `frontend/src/api/config.ts`:
- Nếu **chưa cấu hình đủ** cả 3 biến dưới đây, bản deploy trên Vercel tự chạy **Demo Mode** (không đăng nhập, dùng dữ liệu mẫu cục bộ).
- Khi **đã có URL HTTPS public** của Backend Docker và Supabase, cấu hình đủ 3 biến sau trong **Vercel Project Settings -> Environment Variables** (`Production` và `Preview` nếu cần):

| Biến môi trường | Giá trị mẫu | Ghi chú |
|---|---|---|
| `VITE_API_BASE_URL` | `https://api.studyflow.example.com` | URL HTTPS public trỏ tới FastAPI backend (không có dấu `/` ở cuối, không dùng `http://localhost`). |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` | URL HTTPS của Supabase Auth dùng cho môi trường triển khai (team tự cấu hình, không lưu trong Git). |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | Publishable key (hoặc anon key) công khai phía client. |

> **Quan trọng:** Vite nhúng biến `VITE_*` vào bundle tại **thời điểm build**. Sau mỗi lần thêm hoặc thay đổi biến môi trường trên Vercel, bắt buộc phải bấm **Redeploy** thì giao diện mới nhận cấu hình mới.

## 3. Yêu cầu phía Backend Docker Image để kết nối với Vercel

Giao diện trên Vercel gọi **trực tiếp qua HTTPS + CORS** tới FastAPI backend thay vì đi qua Vercel Function proxy, nhằm tránh giới hạn payload `4.5 MB` của Vercel Serverless (upload tài liệu F2 lên tới `10 MB`, F3 lên tới `5 MiB`) và tránh timeout trong lúc lập chỉ mục CPU `intfloat/multilingual-e5-small` (tối đa `90s`).

Thành viên đóng gói Backend Docker image cần bảo đảm 4 mục sau:

1. **Expose HTTPS public:** Bọc FastAPI (`uvicorn backend.app.main:create_app --factory`) sau reverse proxy có TLS/HTTPS hợp lệ (Caddy, Nginx + Certbot, Cloudflare Tunnel, Render/Railway/Cloud Run...) để tránh trình duyệt chặn lỗi *Mixed Content* khi trang Vercel đang chạy trên `https://`.
2. **Cấu hình `CORS_ORIGINS`:** Đặt biến môi trường trong container Docker trùng chính xác với origin của Vercel (nhiều domain cách nhau bằng dấu phẩy, không có dấu `/` cuối):
   ```env
   CORS_ORIGINS=https://<project-cua-ban>.vercel.app,http://localhost:5173,http://127.0.0.1:5173
   ```
   *(Lưu ý: `backend/app/main.py` đã mở sẵn các method `GET, POST, PUT, DELETE, OPTIONS`, các header `Authorization, Idempotency-Key, Content-Type` và expose `X-Request-ID, Idempotency-Replayed, Retry-After`.)*
3. **Khóa ký RPC & biến môi trường Backend:** Container Docker cần có đủ `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `RPC_SIGNING_KEY_ID`, `RPC_SIGNING_SECRET_BASE64`, `DEEPSEEK_API_KEY` và cấu hình CORS ở trên.
4. **Supabase Auth Redirect URLs:** Thành viên quản lý Supabase tự thêm `https://<project-cua-ban>.vercel.app/**` vào **Authentication -> URL Configuration -> Redirect URLs** (và **Site URL** nếu cần).

## 4. Kiểm tra nhanh sau khi gắn Backend vào Vercel

1. Mở `https://<domain-backend>/v1/tasks` (không kèm token) -> phải trả `HTTP 401` dạng JSON `{"error": {"code": "UNAUTHENTICATED", ...}}`.
2. Kiểm tra preflight CORS từ origin Vercel:
   ```bash
   curl -i -X OPTIONS "https://<domain-backend>/v1/tasks" \
     -H "Origin: https://<project-cua-ban>.vercel.app" \
     -H "Access-Control-Request-Method: GET" \
     -H "Access-Control-Request-Headers: authorization,idempotency-key,content-type"
   ```
   Phản hồi phải có `Access-Control-Allow-Origin: https://<project-cua-ban>.vercel.app`.
3. Mở trang Vercel trên trình duyệt -> đăng nhập bằng tài khoản Supabase Auth -> thử tải tài liệu F2/F3 và gửi tin nhắn ở trang chủ để xác nhận không có lỗi CORS hoặc 401/503.

## 5. Tự động triển khai từ GitHub Actions

Workflow [`.github/workflows/deploy-frontend-vercel.yml`](../.github/workflows/deploy-frontend-vercel.yml) tự động kiểm tra TypeScript, build và deploy `frontend/` lên Vercel production mỗi khi có push vào nhánh `main` chạm tới `frontend/**` (hoặc chạy thủ công qua nút **Run workflow** trên GitHub Actions).

Cần cấu hình đủ 3 repository secrets trong **Settings → Secrets and variables → Actions** của GitHub repo:
- `VERCEL_TOKEN`: Token tạo từ tài khoản Vercel quản lý project.
- `VERCEL_ORG_ID`: ID tổ chức/tài khoản Vercel (`team_...`).
- `VERCEL_PROJECT_ID`: ID project Vercel (`prj_...`).
