---
description: Frontend UI/UX, smooth Light/Dark transitions, resizable split panes, modern controls, and strict FE-BE async synchronization standards for StudyFlow AI.
---

# StudyFlow AI — Frontend UX, Animation & Sync Standards

Áp dụng cho mọi thay đổi giao diện và luồng tương tác trong `frontend/`.

## 1. Chuyển giao Sáng/Tối mượt & chuẩn tương phản
- Chuyển đổi Light/Dark mode phải mượt mà: ưu tiên `document.startViewTransition` (nếu trình duyệt hỗ trợ và người dùng không bật `prefers-reduced-motion`) kèm transition ngắn (`180ms–260ms`) cho nền, chữ và viền; tránh nháy trắng/giật khung.
- Không hardcode `#ffffff`, `#f8fafc` hoặc `color-mix(..., #ffffff)` trong bề mặt, card header, ô tìm kiếm, modal, thông báo đúng/sai hay nhãn chủ đề mà thiếu rule ghi đè cho `:root[data-theme="dark"]`.
- Luôn dùng component `BrandLogo` tự chuyển đổi logo sáng/tối chuẩn nhận diện (không bọc khung trắng quanh logo ở Dark mode).

## 2. Giao diện, Box & Nút hành động chuyên nghiệp
- Nút gửi (chat / lệnh lịch / học cùng AI) phải sắc nét, có chiều sâu (gradient/elevation nhẹ, icon `ArrowUp` hoặc `SendHorizontal` rõ ràng, phản hồi hover/active/loading mượt), không dùng nút tròn phẳng đơn điệu.
- Animation ưu tiên thuộc tính GPU (`transform`, `opacity`), thời lượng ngắn (`150ms–240ms`), easing tự nhiên (`cubic-bezier(0.22, 1, 0.36, 1)`), và tôn trọng `prefers-reduced-motion`.
- Mọi khối tương tác (gợi ý câu hỏi, ô nhập liệu, thanh chỉ số, chân trang bản quyền) phải tách bạch rõ ràng ở tỉ lệ zoom 100% (`1366×768` / `1366×820`), không đè lấp.

## 3. Bố cục kéo giãn linh hoạt kiểu Excel (Resizable Split Panes)
- Các workspace hai cột chính (như **Lịch ↔ Công việc** ở Lập kế hoạch và **Tài liệu ↔ Trợ lý học tập** ở Học tập) phải có thanh chia kéo chuột (`col-resize`) giúp người dùng tự kéo rộng/thu hẹp từng khung trực tiếp như kéo cột Excel.
- Tay cầm kéo phải có vùng bấm dễ cầm, highlight rõ khi hover/dragging, giới hạn `min`/`max` an toàn không làm vỡ layout, hỗ trợ **double-click** để trả về tỉ lệ mặc định và lưu độ rộng vào `localStorage`.

## 4. Đồng bộ trạng thái FE ↔ BE nghiêm ngặt (Strict Async Gating)
- Tuyệt đối không cho FE tự bật bước tiếp theo, chuyển tab/step, đóng trạng thái chờ hay mở khóa nút hành động kế tiếp khi request backend trước đó còn đang `pending`/loading.
- Trong lúc BE đang xử lý, khóa các nút chuyển bước/gửi trùng, hiển thị trạng thái đang xử lý rõ ràng; chỉ chuyển sang bước kế tiếp sau khi BE trả kết quả hợp lệ và state đã được đồng bộ xong (fail-closed khi gặp lỗi).

## 5. Xác minh trực quan trước khi bàn giao
- Sau mỗi thay đổi UI/UX, bắt buộc chạy `npx tsc --noEmit`, unit tests liên quan và `npm run build`, sau đó kiểm tra trực tiếp trên trình duyệt ở cả hai chế độ Sáng và Tối ở tỉ lệ 100% với 0 lỗi console.
