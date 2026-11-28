# Tổng hợp Lỗi QA Vòng 1 & Bảng Nghiệm thu Fix — Feature 2

- **Nhánh fix duy nhất của Vòng 1:** `fix/f2-qa-round1` (tách từ `main`, merge xong mới chuyển sang Vòng 2).
- **Quy tắc gom lỗi (`1 nguyên nhân gốc = 1 mã F2-FIX`):** Mọi ca trùng nguyên nhân trên Chrome, Auto-QA hay Unit test đều gom vào 1 mã duy nhất bên dưới để DEV sửa gọn một lần.

---

## Phần 1. Đặc tả Lỗi cho DEV (Đã soi sẵn trên `main @ 02414eb`)

| Mã lỗi | Mức độ | Tầng | Tóm tắt nguyên nhân gốc & Vị trí chính xác trên `main @ 02414eb` | Ca bị ảnh hưởng | Cách sửa kỳ vọng |
|---|---|---|---|---|---|
| `F2-FIX-01` | **P1** | FE | Ở trạng thái `recommendationState === "candidate_details"` (`frontend/src/features/assessment/AssessmentWorkspace.tsx:1664-1736`), biểu mẫu `"Bổ sung thời gian cho công việc nháp"` chỉ có nút `"Xem công việc trước khi xác nhận"`, **không có nút `(Hủy)`**. Khi người dùng đã bấm `(Chấp nhận đề xuất)` (tạo `pending_action` ở DB) nhưng đổi ý không điền giờ mà quay lại Bước 2 tạo câu hỏi mới, server chặn `409 ACTION_REVIEW_REQUIRED`. *(Lưu ý: `backend/app/assessment/recommendations.py:111-115` giữ `action_reference = None` ở `NEEDS_CLARIFICATION` theo hợp đồng `test_revision_recommendations.py`, trong khi `pending_action` có sẵn trong `result.data`.)* | `F2-M-HUONG-04` | Bổ sung nút `(Hủy)` ngay tại bước `candidate_details`, gọi `decideRecommendation("REJECT")` với `action_reference` dựng từ `recommendation.pending_action` (target `PENDING_ACTION` hoặc `TASK_CANDIDATE`) hoặc làm mới thao tác chờ duyệt để thoát kẹt `409`. |
| `F2-FIX-02` | **P2** | FE (CSS) | Trong `frontend/src/styles/study.css:923-932`, selector `.main-content:has(.study-assessment-container)` và `.study-page-wrapper:has(.study-assessment-container)` thiếu điều kiện `:not([hidden])`, dễ giữ sai thuộc tính `overflow`/`height` khi chuyển tab trong khung học tập. | `F2-M-HIEN-05`, `F2-UI-02` | Đổi thành `:has(.study-assessment-container:not([hidden]))` và kiểm tra lại thanh cuộn ở `1366x820`. |
| `F2-FIX-03` | **P1** | FE + BE | **(1) FE (`frontend/src/api/mappers.ts:747-763`):** Thẻ đề xuất ôn tập hiển thị qua khung Chat rò tiền tố tiếng Anh thô (`${r.confidence_limit.level}: ...` như `"LOW: ..."`) và phơi nguyên mảng UUID 36 ký tự (`attempt_ids.join(", ")`, `chunk_id`). **(2) BE (`backend/app/orchestrator/chat.py:269-276`):** `write_learning` bắt buộc `slots["topic"]` phải khác rỗng dù dòng `276` ngay sau đó ghi đè bằng `material.get("course_label") or DEFAULT_MATERIAL_TOPIC`. | `F2-M-KHANG-02`, `F2-E05-03`, `F2-UI-03` | Dịch `LOW/MEDIUM/HIGH` sang tiếng Việt thân thiện, ẩn UUID nội bộ ở `mappers.ts` (giữ tên tài liệu + số trang/đoạn), và ở `chat.py` tự dùng `course_label`/chủ đề tài liệu nếu câu chat chỉ nhắc tên tài liệu. |
| `F2-FIX-04` | **P1** | FE | `frontend/src/features/assessment/AssessmentWorkspace.tsx:111-139` giữ `stage`, `material`, `attempt` thuần trong React state. Bấm `F5` giữa Bước 2–4 làm giao diện quay về Bước 1 `"Tài liệu"`. | `F2-M-HIEN-04`, `F2-UI-04` | Lưu `material_id` / `attempt_id` đang làm theo `userId` vào `sessionStorage`/`localStorage` để khôi phục mượt mà sau `F5` (vẫn cô lập theo `userId` để không rò giữa tài khoản A và B). |

> *Ghi chú mở rộng Vòng 1:* Nếu trong quá trình QA Vòng 1 trên Chrome (`--mode live`) phát sinh thêm lỗi mới ở `F2-E01`..`F2-E08` hoặc `1366x820`, QA Lead ghi nối tiếp từ `F2-FIX-05` trở đi vào bảng này và `F2_V1_Bang_Nghiem_Thu_Fix.csv`.

---

## Phần 2. Bảng Nghiệm thu Bản vá dành cho QA (3 cột rõ ràng)

> QA kéo nhánh `fix/f2-qa-round1`, kiểm đúng các bước sau và tick `TRUE` ở cột `QA_da_duyet` trong [F2_V1_Bang_Nghiem_Thu_Fix.csv](F2_V1_Bang_Nghiem_Thu_Fix.csv).

| Mã lỗi | Thao tác / Câu gõ | Tiêu chí để đạt |
|---|---|---|
| `F2-FIX-01` | Làm sai ít nhất 1 câu -> vào tab **Kết quả**, bấm `(Tải thống kê)` -> bấm `(Đề xuất ôn tập)` -> bấm `(Chấp nhận đề xuất)` để hiện khung bổ sung giờ cho công việc nháp -> bấm nút `(Hủy)` ở ngay khung này -> quay lại Bước 2 bấm `(Tạo 5 câu hỏi)`. | Khung bổ sung giờ hủy được ngay lập tức, chuyển sang trạng thái đã hủy, không tạo công việc nháp trên Planner và Bước 2 tạo câu hỏi bình thường (không bị kẹt lỗi `409`). |
| `F2-FIX-02` | Mở Chrome ở kích thước `1366x820`, chuyển qua lại giữa tab **Học tập hằng ngày** và **Đánh giá & Ôn tập**, mở tất cả các bước `1 -> 4`. | Khung trang hiển thị đúng độ cao, không bị kẹt thanh cuộn, không tràn mép phải và các nút bấm không bị cắt chữ. |
| `F2-FIX-03` | Trong khung Trợ lý AI (`/`), gõ `"Hãy đề xuất ôn tập 45 phút từ tài liệu vừa tải"` (hoặc `"Tạo 3 câu trắc nghiệm từ tài liệu của tôi"`). Quan sát thẻ đề xuất hiện ra trong khung chat. | Không còn chữ `"LOW:"` tiếng Anh hay dãy mã UUID dài 36 ký tự (`xxxxxxxx-xxxx-...`) trên thẻ; câu chat chỉ nêu tên tài liệu vẫn nhận đúng chủ đề để tạo thẻ nháp. |
| `F2-FIX-04` | Upload tài liệu, qua Bước 2 hoặc Bước 3 đang làm dở 1 câu hỏi (chưa nộp), rồi bấm `F5` tải lại trang. | Sau `F5`, giao diện tự mở lại đúng tài liệu và bước đang thực hiện (không bị mất dấu về Bước 1 trắng trơn); đăng xuất chuyển sang tài khoản B thì hoàn toàn sạch. |
