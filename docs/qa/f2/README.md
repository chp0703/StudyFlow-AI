# Bộ Kiểm thử QA 2 Vòng — Feature 2 (Learning Assessment & Adaptive Revision)

Thư mục này chứa quy trình QA **2 giai đoạn (khóa trần 2 vòng — không mở Vòng 3)**, bộ script kiểm thử tự động (Auto-QA E2E, UI Chaos/Layout, Step-Load Test) và các biểu mẫu theo dõi dành cho Feature 2 trên nhánh `main @ 02414eb`.

## Chạy nhanh trong 2 phút

> **Lưu ý Windows:** Trên máy có cả MSYS2 Python và Python 3.12, hãy dùng `py -B` hoặc đường dẫn đầy đủ `C:\Users\ADMIN\AppData\Local\Programs\Python\Python312\python.exe`. Không bao giờ dùng project cloud `phomrutsdhdgejlskwcb`.

```bash
# --- VÒNG 1: Bắt lỗi nhanh (--trials 3) ---
# 1. Auto-QA E2E (chế độ embedded không cần Docker, hoặc --mode live nếu đã bật Supabase local)
py -B docs/qa/f2/run_f2_auto_qa.py --mode embedded --env-file .env.local --trials 3
# py -B docs/qa/f2/run_f2_auto_qa.py --mode live --env-file .env.local --trials 3

# 2. Auto-QA Giao diện & Mapper (Tầng 1 tĩnh + pure-TS unit tests; thêm --browser để chạy Playwright 1366x820)
node docs/qa/f2/run_f2_ui_qa.mjs
# node docs/qa/f2/run_f2_ui_qa.mjs --browser --url http://127.0.0.1:5173 --email <qa-email> --password <qa-pass>

# --- VÒNG 2: Hồi quy, đo lặp 10/10 & Đo tải ---
# 3. Chạy lặp 10 lượt độc lập cho độ tin cậy Bảng 3.2 (10/10)
py -B docs/qa/f2/run_f2_auto_qa.py --mode live --env-file .env.local --trials 10

# 4. Đo tải bậc thang CCU (1 -> 10 -> 20 -> 40) & hiệu năng chấm điểm
py -B docs/qa/f2/run_f2_load_test.py --mode embedded

# 5. Bộ kiểm thử hợp đồng, Backend & Database local (chạy khi Docker/Supabase local đang bật)
py -B contracts/check_contract.py
py -B -m unittest discover -s backend/tests/acceptance_api_sol -p "test_*_http.py" -t . -v
supabase test db   # gồm 20_f2_b2_materials.sql .. 24_f2_b5_response_version.sql, 28_orchestrator_cross_feature.sql
py -B -m unittest discover -s supabase/tests_concurrency -v
```

> Báo cáo kết quả (`.json` và `.md`) tự động lưu tại `logs/f2-qa-reports/` (đã nằm trong `.gitignore`). Ảnh chụp màn hình Chrome (`1366x820`, `1920x948`, `390x844`) lưu tại `docs/qa/f2/figures/`.

## Danh mục 9 tệp cốt lõi trong `docs/qa/f2/`

1. **[README.md](README.md)** — Bảng lệnh chạy nhanh 2 phút và chỉ mục tài liệu.
2. **[F2_Huong_Dan_QA_Quy_Trinh_2_Vong.md](F2_Huong_Dan_QA_Quy_Trinh_2_Vong.md)** — Sổ tay quy trình 2 giai đoạn, Hard Release Gates, khung SRE (`SLI / SLO / Error Budget / SLA`) và phân công QA chéo 100% cho **Hương, Hùng, Hiển, Khang** (kèm **Phát & Khôi**).
3. **[F2_QA_Master_Tracker.csv](F2_QA_Master_Tracker.csv)** — **1 tệp UTF-8 BOM duy nhất** import Google Sheets dùng xuyên suốt cả Vòng 1 và Vòng 2 (`18` ca Auto-QA + `24` ca QA tay).
4. **[F2_V1_Tong_Hop_Loi_Va_Nghiem_Thu.md](F2_V1_Tong_Hop_Loi_Va_Nghiem_Thu.md)** — Đặc tả gom lỗi Vòng 1 cho DEV (`1 nguyên nhân gốc = 1 mã F2-FIX`) + bảng nghiệm thu 3 cột tiếng Việt cho QA (`Mã lỗi | Thao tác / Câu gõ | Tiêu chí để đạt`).
5. **[F2_V1_Bang_Nghiem_Thu_Fix.csv](F2_V1_Bang_Nghiem_Thu_Fix.csv)** — Sheet tick nghiệm thu bản vá Vòng 1 (`F2-FIX-01`..`F2-FIX-04`+).
6. **[F2_V2_Kho_Luu_Tru_Loi_Va_Khung_Bao_Cao.md](F2_V2_Kho_Luu_Tru_Loi_Va_Khung_Bao_Cao.md)** — Kho lưu trữ lỗi/hạn chế còn lại sau Vòng 2 (không mở Vòng 3) + Khung báo cáo 5 chương chuẩn HCMUS (`Chương 2: Đánh giá mức độ đáp ứng...`, Bảng 3.2 `10/10`, Bảng 5.1 ngắn gọn).
7. **[run_f2_auto_qa.py](run_f2_auto_qa.py)** — Script Auto-QA 8 nhóm `F2-E01`..`F2-E08` (`18` kịch bản E2E, hỗ trợ `--mode embedded|live` và `--trials 3|10`).
8. **[run_f2_ui_qa.mjs](run_f2_ui_qa.mjs)** — Script kiểm tra UI 2 tầng (`Layer 1` tĩnh + pure-TS unit tests; `Layer 2 --browser` Playwright `1366x820` & `390x844`).
9. **[run_f2_load_test.py](run_f2_load_test.py)** — Script đo tải bậc thang API F2 và hiệu năng chấm điểm `grade_attempt`.
