# Bộ Kiểm thử QA 2 Vòng — Feature 3 (Daily AI Learning)

Thư mục này chứa quy trình QA **2 giai đoạn (khóa trần 2 vòng — không mở Vòng 3)**, bộ script kiểm thử tự động (Auto-QA tích hợp CPU `intfloat/multilingual-e5-small` + DeepSeek thật, UI Chaos/Layout, Step-Load Test & E5 Cold/Warm Benchmark) và các biểu mẫu theo dõi dành cho Feature 3 trên nhánh `main @ 02414eb`.

## Chạy nhanh trong 2 phút

> **Yêu cầu môi trường CPU Embedding:** Cài sẵn `torch` CPU và `backend/requirements-embedding.txt` (`sentence-transformers==5.1.2`) vào Python 3.12 (`C:\Users\ADMIN\AppData\Local\Programs\Python\Python312\python.exe`). Không bao giờ dùng project cloud `phomrutsdhdgejlskwcb`.

```bash
# --- VÒNG 1: Bắt lỗi nhanh (--trials 3) ---
# 1. Auto-QA E2E (dùng E5 CPU thật + DeepSeek thật; --mode embedded không cần Docker, --mode live cần Supabase local)
py -B docs/qa/f3/run_f3_auto_qa.py --mode embedded --env-file .env.local --trials 3
# py -B docs/qa/f3/run_f3_auto_qa.py --mode live --env-file .env.local --trials 3

# 2. Auto-QA Giao diện & Adapter (Tầng 1 kiểm tra F3-FIX-01..05 + pure-TS unit tests; thêm --browser chạy Playwright 1366x820)
node docs/qa/f3/run_f3_ui_qa.mjs
# node docs/qa/f3/run_f3_ui_qa.mjs --browser --url http://127.0.0.1:5173 --email <qa-email> --password <qa-pass>

# --- VÒNG 2: Hồi quy, đo lặp 10/10 & Đo tải CPU E5 ---
# 3. Chạy lặp 10 lượt độc lập cho độ tin cậy Bảng 3.2 (10/10)
py -B docs/qa/f3/run_f3_auto_qa.py --mode live --env-file .env.local --trials 10

# 4. Đo tải bậc thang CCU + Benchmark CPU E5 Cold-Start / Warm Query / Index < 90s (theo contracts/LEARNING.md)
py -B docs/qa/f3/run_f3_load_test.py --mode embedded

# 5. Bộ kiểm thử hợp đồng, Backend & Database local (khi Docker/Supabase local đang bật)
py -B contracts/check_contract.py
node --test contracts/tests/learning-upload.test.mjs
py -B -m unittest discover -s backend/tests/acceptance_api_sol -p "test_learning_http.py" -t . -v
supabase test db   # gồm 25_f3_m1_materials.sql .. 27_f3_m4_m5_learning_outcome.sql, 28_orchestrator_cross_feature.sql
```

> Báo cáo kết quả (`.json` và `.md`) tự động lưu tại `logs/f3-qa-reports/` (đã nằm trong `.gitignore`). Ảnh chụp màn hình Chrome (`1366x820`, `1920x948`, `390x844`) lưu tại `docs/qa/f3/figures/`.

## Danh mục 9 tệp cốt lõi trong `docs/qa/f3/`

1. **[README.md](README.md)** — Bảng lệnh chạy nhanh 2 phút và chỉ mục tài liệu.
2. **[F3_Huong_Dan_QA_Quy_Trinh_2_Vong.md](F3_Huong_Dan_QA_Quy_Trinh_2_Vong.md)** — Sổ tay quy trình 2 giai đoạn, Hard Release Gates, khung SRE (`< 90s` indexing SLA, ngưỡng `0.82` cosine grounding) và phân công QA chéo 100% cho **Hương, Hùng, Hiển, Khang** (kèm **Phát & Khôi**).
3. **[F3_QA_Master_Tracker.csv](F3_QA_Master_Tracker.csv)** — **1 tệp UTF-8 BOM duy nhất** import Google Sheets dùng xuyên suốt cả Vòng 1 và Vòng 2 (`18` ca Auto-QA + `24` ca QA tay).
4. **[F3_V1_Tong_Hop_Loi_Va_Nghiem_Thu.md](F3_V1_Tong_Hop_Loi_Va_Nghiem_Thu.md)** — Đặc tả gom lỗi Vòng 1 cho DEV (`1 nguyên nhân gốc = 1 mã F3-FIX`) + bảng nghiệm thu 3 cột tiếng Việt cho QA (`Mã lỗi | Thao tác / Câu gõ | Tiêu chí để đạt`).
5. **[F3_V1_Bang_Nghiem_Thu_Fix.csv](F3_V1_Bang_Nghiem_Thu_Fix.csv)** — Sheet tick nghiệm thu bản vá Vòng 1 (`F3-FIX-01`..`F3-FIX-08`).
6. **[F3_V2_Kho_Luu_Tru_Loi_Va_Khung_Bao_Cao.md](F3_V2_Kho_Luu_Tru_Loi_Va_Khung_Bao_Cao.md)** — Kho lưu trữ lỗi/hạn chế còn lại sau Vòng 2 (không mở Vòng 3) + Khung báo cáo 5 chương chuẩn HCMUS (`Chương 2: Đánh giá mức độ đáp ứng...`, Bảng 3.2 `10/10`, Benchmark CPU E5, Bảng 5.1).
7. **[run_f3_auto_qa.py](run_f3_auto_qa.py)** — Script Auto-QA 8 nhóm `F3-L01`..`F3-L08` (`18` kịch bản E2E, chạy mô hình E5 CPU thật + DeepSeek thật).
8. **[run_f3_ui_qa.mjs](run_f3_ui_qa.mjs)** — Script kiểm tra UI 2 tầng (`Layer 1` bắt điểm nóng F3 + pure-TS unit tests; `Layer 2 --browser` Playwright `1366x820` & `390x844`).
9. **[run_f3_load_test.py](run_f3_load_test.py)** — Script đo tải API F3 và benchmark hiệu năng CPU `intfloat/multilingual-e5-small` (cold-start, warm query, index 1–50 trang).
