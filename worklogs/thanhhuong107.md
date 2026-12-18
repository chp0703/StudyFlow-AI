# Worklog — thanhhuong107

## 2026-11-13 — Backend Planner BE-03: dữ liệu xác nhận lịch đầy đủ

**Mục tiêu:** trả cho giao diện toàn bộ dữ liệu cần thiết để người dùng kiểm tra lịch đề xuất trước khi duyệt, đồng thời giữ quyết định duyệt gắn với đúng proposal/version/revision.

**Đã làm**

- Mở rộng contract với `ScheduleConfirmation`, gồm snapshot lịch đầy đủ, task ID/tên/màu, ngày/giờ/thời lượng, added/changed/removed, cảnh báo và phần việc chưa xếp.
- Sinh DTO xác nhận trực tiếp từ snapshot/diff phía server trong `backend/app/f1/planning/generate.py` và đưa nguyên trạng vào `ActionPresentation` cho luồng tạo/xem lại proposal.
- Bổ sung kiểm tra semantic, fixture hợp đồng, migration schema sinh tự động, tài liệu Planner và cập nhật các fixture pgTAP dùng `ActionPresentation`.
- Thêm acceptance test cho lịch có block thay đổi/xóa và lịch xếp được một phần; bổ sung assertion cho luồng HTTP tạo, trình bày và duyệt proposal.

**Kết quả:** nhánh `feat/be-03-complete-schedule-confirmation`; contract checker pass (126 definitions, 104 fixtures), migration generator check pass, 44 unit tests, 35 scheduler acceptance tests và 47 HTTP contract acceptance tests pass; planner evaluation pass với kết quả xác định và không vi phạm hard constraint.

**Ghi chú**

- Đã đồng bộ `supabase/tests/14_wp2c1_plan_reads.sql`, `15_wp2c2_persist_proposal.sql`, `16_wp2c3_approve_reject_plan.sql` và `supabase/tests_concurrency/harness.py` với trường `schedule_confirmation` bắt buộc; `test_transactions.py` dùng fixture chung nên không cần sửa.
- Bổ sung negative fixture chứng minh `PlanProposal.payload` thiếu `schedule_confirmation` bị từ chối.
- Kiểm tra local bằng Supabase CLI 3.0.0 và Docker/PostgreSQL thật: clean reset PASS; 15 file pgTAP/479 test PASS; upgrade route từ `202611050008` lên HEAD có schema hash trùng clean replay; 12 HTTP integration test và 6 concurrency test PASS.
- Chạy lại toàn bộ kiểm tra Python: contract checker PASS (126 definitions, 105 fixtures, OpenAPI 3.1), migration generator PASS, 44 unit test, 35 scheduler acceptance test, 47 HTTP contract acceptance test PASS; planner evaluation deterministic và có 0 hard-constraint violation.
- Chỉ dùng local Supabase; không truy cập hoặc thay đổi cloud project `phomrutsdhdgejlskwcb`.

## 2026-11-17 — F2 B6: thống kê tỷ lệ lỗi theo chủ đề

**Mục tiêu:** cung cấp thống kê từ câu trả lời hợp lệ đã chấm, phân biệt rõ thiếu dữ liệu và không suy diễn mức thành thạo.

**Đã làm**

- Thêm `backend/app/assessment/stats.py`, endpoint `GET /v1/assessment/topics/stats`, và đăng ký `get_topic_stats` là RPC chỉ đọc.
- Thêm migration mới `202611190001_f2_b6_topic_stats.sql`: thống kê từ dữ liệu DB bền vững, theo owner JWT và từng cặp tài liệu/chủ đề; không tính bài chưa nộp hoặc response `OMITTED`/`INVALID`.
- Trả `INSUFFICIENT_DATA`, count 0 và rate/time null nếu chưa có response hợp lệ; kiểm tra contract và tính nhất quán của kết quả RPC ở backend.
- Bổ sung unit, HTTP acceptance, integration sau restart backend, pgTAP cho cách ly người dùng, nhiều attempt, chủ đề trùng tên giữa tài liệu, và danh sách RPC công khai; cập nhật tài liệu assessment.

**Kết quả:** [issue #47](https://github.com/chp0703/StudyFlow-AI/issues/47), tiếp tục trên nhánh `feat/f2-b5-attempt-grading`; clean reset/replay PASS; 19 file / 618 pgTAP test PASS; 22 HTTP integration test PASS; 124 unit test và 72 HTTP acceptance test PASS; contract checker PASS (187 definitions, 126 fixtures), generated schema migration `--check` và `git diff --check` PASS.

**Ghi chú**

- DB test chạy trên Docker/PostgreSQL thật với Supabase CLI 3.2.0, project local cô lập `studyflow-b6-validation`; integration dùng auth/DB thật và mock model.
- Không chạy DeepSeek thật vì B6 không gọi model.
- Commit dùng `thanhhuong107 <224420045+thanhhuong107@users.noreply.github.com>` theo tài khoản được người dùng chỉ định.

## 2026-11-18 — Giao diện pastel và nhãn màu trên lịch

**Mục tiêu:** giúp người dùng phân biệt nhóm công việc trên lịch và làm mới giao diện StudyFlow AI.

**Đã làm**

- Mở rộng bảng màu pastel, thêm điểm nhấn cho các màn hình và đưa logo StudyFlow AI vào màn chào.
- Thêm lựa chọn nhãn màu khi tạo công việc, hiển thị nhãn trong bảng công việc và dùng chữ đậm cùng tông trên lịch tuần và lịch tháng.

**Kết quả:** nhánh `fix/planner-event-color-contrast`. Build frontend, TypeScript và 81 bài kiểm thử đạt.

**Ghi chú**

- Kiểm thử màu bằng luồng demo và render lịch. Chưa xác minh lưu màu qua API thật.

## 2026-11-18 — Hoàn thiện giao diện và đưa thay đổi vào PR

**Mục tiêu:** đưa giao diện đã chỉnh và tính năng nhãn màu lên nhánh để nhóm xem xét.

**Đã làm**

- Khôi phục nền xanh ngọc và vàng nhạt cùng kiểu ba thẻ tổng quan ban đầu.
- Giữ logo gốc của StudyFlow AI và nhãn màu công việc trên lịch tuần, lịch tháng.

**Kết quả:** nhánh `style/restore-original-summary-cards`. Build frontend, TypeScript và 81 bài kiểm thử đạt.

**Ghi chú**

- Chưa xác minh lưu nhãn màu qua API thật.

## 2026-11-20 — Chốt hợp đồng F3 M0

**Mục tiêu.** Cung cấp hợp đồng Daily AI Learning để Backend và Frontend review trước khi triển khai.

**Đã làm**

- Công bố OpenAPI 1.0.0, JSON Schema và 35 fixture hợp lệ hoặc không hợp lệ.
- Sinh migration schema từ hợp đồng và chốt embedding cục bộ multilingual-e5-small, 384 chiều.
- Ghi quy ước về trích dẫn theo trang, mức gợi ý, xác nhận kết quả phiên và tương thích với Assessment.

**Kết quả.** Issue #63 và nhánh `feat/f3-m0-learning-contract`. Kiểm tra OpenAPI và 170 fixture đạt. Bộ unit backend chạy 163 ca, bỏ qua 2 ca. Supabase cục bộ xác minh 32 fixture SQL trong giao dịch rollback.

**Ghi chú**

- Endpoint runtime, lưu trữ và chạy model embedding thuộc các mốc triển khai sau.

## 2026-11-20 — Sửa hợp đồng F3 M0 theo review của Hiển

**Mục tiêu.** Thống nhất các điều kiện để Backend và Frontend triển khai M1.

**Đã làm**

- Chốt dùng kho tài liệu chung với Assessment và trả xung đột khi tài liệu còn tham chiếu F2.
- Phân biệt lỗi upload trước khi tạo bản ghi, lỗi indexing có ID, và cách retry theo idempotency key.
- Đồng bộ phản hồi quyết định với OrchestratorReply, sửa regex upload và tách dependency embedding.

**Kết quả.** PR #64. 175 fixture hợp đồng, 37 fixture schema trên Supabase cục bộ và bài kiểm tra JavaScript ở đúng 5 MiB đều đạt.

## 2026-11-27 — Sửa bổ sung sau nghiệm thu F1

**Mục tiêu.** Giúp người dùng tạo việc đúng giờ và mở được bản web QA ổn định.

**Đã làm**

- Sửa trích xuất giờ bắt đầu, giờ đính chính và hạn mặc định trong `backend/app/nlu/extractor.py`.
- Hiện cảnh báo và nút mở rộng khi có khung giờ bị ẩn trên Lịch Tuần.
- Tách cache phụ thuộc Vite cho từng checkout để tránh trang trắng khi chạy song song.

**Kết quả.** Nhánh `fix/f1-planner-qa-followups`. Backend 224 bài đạt. Frontend 145 bài, TypeScript và build đạt. Ca live đính chính giờ đạt 3/3 sau sửa. Chrome đã tải trang chủ sau đăng nhập.

## 2026-11-27 — Mở rộng giờ hiển thị Lịch Tuần

**Mục tiêu.** Hiển thị trọn ngày để người dùng nhìn thấy buổi học sáng sớm và buổi tối.

**Đã làm**

- Đổi mặc định của cả bảy ngày sang 00:00–24:00.
- Chuyển cấu hình mặc định cũ sang khung mới và giữ các khung đã tùy chỉnh.

**Kết quả.** PR #82. Frontend 145 bài kiểm thử, TypeScript và build đều đạt.

## 2026-11-27 — Xếp lịch theo thời gian trống

**Mục tiêu.** Cho phép tìm giờ học khi người dùng chưa khai báo khung giờ rảnh.

**Đã làm**

- Dùng toàn bộ phạm vi lập lịch làm khung khả dụng và giữ kiểm tra giờ bận, các buổi đã xếp và hạn công việc.
- Bỏ bước bắt buộc thiết lập giờ rảnh trước khi tìm buổi học.

**Kết quả.** PR #82. Backend 224 bài và frontend 145 bài đạt. Ba ca live xếp lịch từ giờ trống, tránh giờ bận và lập lại lịch đều đạt.

## 2026-12-06 — Trang Hướng dẫn sử dụng

**Mục tiêu.** Giúp người dùng mới tìm được tính năng và biết cách bắt đầu trên StudyFlow AI.

**Đã làm**

- Thêm mục Hướng dẫn vào menu với các bước dùng Planner, Đánh giá kiến thức và Học cùng AI.
- Viết nội dung riêng cho chế độ demo và kết nối. Cập nhật phần tìm giờ học theo hành vi hiện tại của Planner.
- Bổ sung bố cục co giãn, thẻ tính năng và lối tắt điều hướng.

**Kết quả.** Nhánh `feat/guide-page` dựa trên `main` tại `60c214d`. 202 test frontend, TypeScript và build đạt. Lượt thử trình duyệt trước khi chuyển sang nhánh PR đã kiểm tra nút Planner bằng Enter và nút Học tập bằng chuột.

**Ghi chú**

- Chưa kiểm lại sau đăng nhập API hoặc trên màn hình điện thoại.

## 2026-12-09 — Tích hợp Hướng dẫn với phần giao diện của Kent

**Mục tiêu.** Đưa trang Hướng dẫn vào cùng nhánh giao diện nhóm và thương hiệu.

**Đã làm**

- Chuyển đích PR #104 sang `feat/team-brand-experience` của PR #103.
- Giải quyết xung đột tại `App.tsx`, giữ điều hướng của Kent và thêm mục Hướng dẫn.

**Kết quả.** TypeScript, build và 213 test frontend đều đạt trên bản tích hợp.

## 2026-12-09 — Hộp thoại hướng dẫn khi vào ứng dụng

- Đặt Hướng dẫn và Giới thiệu ngay trên Cài đặt.
- Hiện hộp thoại chào mừng khi người dùng lần đầu vào giao diện chính. Trình duyệt ghi nhớ khi người dùng đóng hộp thoại.
- Kiểm thử trên trình duyệt ở chế độ demo: hộp thoại xuất hiện lần đầu, nút Xem hướng dẫn mở đúng trang, ba mục cuối menu đúng thứ tự và tải lại trang không hiện hộp thoại.
- TypeScript, build và 213 test frontend đều đạt. Chưa kiểm thử sau đăng nhập API.

## Hướng dẫn từng bước cho lần đầu sử dụng

- Mở hộp thoại có năm bước khi lần đầu vào giao diện chính. Mỗi bước có thao tác cụ thể và nội dung phù hợp chế độ demo hoặc API.
- Thêm nút mở lại từ trang Hướng dẫn. Dùng khóa lưu trạng thái mới để người đã xem hộp thoại chào mừng cũ vẫn thấy hướng dẫn mới.
- Thử trên trình duyệt demo: xem đủ năm bước, quay lại, hoàn tất, tải lại và mở hướng dẫn từ đầu. TypeScript, build và 213 test frontend đạt. Chưa kiểm thử trên luồng đăng nhập API.

## Hướng dẫn tương tác trên từng trang

- Chuyển hộp thoại tĩnh thành hướng dẫn sáu điểm dừng trên giao diện thật. Mỗi bước điều hướng đến đúng màn hình, đánh dấu vùng thao tác và giữ các điều khiển trên trang dùng được.
- Kiểm thử demo qua cả sáu bước, chọn và chấm một câu trắc nghiệm, mở khu tài liệu, mở và đóng Cài đặt, quay lại, hoàn tất, tải lại và mở lại tour.
- TypeScript, build và 213 test frontend đạt. Chưa thử luồng đăng nhập API.

- Thêm lớp phủ tối 42% cho phần ngoài vùng thao tác trong tour. Kiểm tra trên trình duyệt demo rằng vùng sáng khớp ô đang hướng dẫn sau khi cuộn, ô vẫn nhập được và lớp phủ biến mất khi thoát.

## 2026-12-18 — Điều khiển Trang chủ và lối tắt Hướng dẫn

- Đặt lại Phiên tập trung sẽ dừng đồng hồ và đưa thời gian về 00:00:00.
- Thẻ Deadline mặc định lọc 7 ngày. Nút chọn nhỏ cho phép đổi từ 1 đến 7 ngày.
- Các nút trong Hướng dẫn mở trực tiếp Lập kế hoạch, Đánh giá kiến thức và Học cùng AI trên giao diện hiện tại của main.
- TypeScript, build và 228 test frontend đạt. Đã thử bộ chọn, đặt lại đồng hồ và ba lối tắt trên bản demo.
