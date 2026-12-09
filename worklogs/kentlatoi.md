## 2026-11-12 — Planner frontend follow-up

**Mục tiêu:** Cải thiện trải nghiệm Planner theo contract F1 hiện hành mà không áp dụng trước thay đổi đang chờ ở PR #32.

**Đã làm**
- Chuyển ngày và giờ của Planner/API mapper sang múi giờ Việt Nam; thêm kiểm thử nhiều múi giờ máy.
- Hiển thị ngày trên tiêu đề lịch cố định khi cuộn, sửa bố cục Planner trên màn hình nhỏ.
- Mở rộng bản xem trước lịch học: thay đổi, cảnh báo, mức phủ và công việc chưa xếp hết.
- Thêm trình sửa thời gian học hằng tuần qua `POST /v1/actions` và duyệt riêng bằng ActionReference; giữ giờ bận tách biệt.
- Bỏ câu hỏi môn học khỏi biểu mẫu nháp; ghi rõ ranh giới contract và upload trong `frontend/PLANNER_FOLLOWUP_CONTRACT.md`.

**Kết quả:** Nhánh `feat/fe-planner-followup-kent`; chưa mở PR. Đã chạy formatter, TypeScript, build và Node tests của các lớp frontend liên quan.

**Ghi chú**
- FE-01 cần PR #32 được merge và xác minh runtime trước khi đổi DTO công việc trên API.
- FE-06 cần hợp đồng upload/trích xuất của backend; không có endpoint hiện hành.
- Chưa xác minh luồng API có đăng nhập với backend đang chạy.

## 2026-11-12 — Hoàn thiện thời gian học hằng tuần FE-03

**Mục tiêu:** Cho phép sửa thời gian học chính xác đến phút trong cả bản demo và chế độ API, không xếp lịch vào giờ bận hoặc khoảng học không đủ 60 phút.

**Đã làm**
- Mở trình sửa thời gian học trong demo; giữ các thay đổi trong đề xuất đến khi duyệt, với trạng thái demo chỉ nằm trong bộ nhớ.
- Hiển thị các đoạn thời gian học/bận chính xác trên lịch; giờ bận được ưu tiên khi chồng lấp.
- Giới hạn bộ xếp lịch demo và lệnh thủ công vào khối đủ 60 phút; giữ lệnh rảnh/bận cũ làm ngoại lệ ngày cụ thể.
- Giữ khóa idempotency khi thử lại thao tác API, kiểm tra payload ADD/UPDATE/ARCHIVE và bổ sung kiểm thử múi giờ, lịch tuần, giới hạn phút.

**Kết quả:** Nhánh `feat/fe-planner-followup-kent`; 46 Node tests đạt, TypeScript và Vite build đạt; đã kiểm tra giao diện demo trên trình duyệt.

**Ghi chú**
- Chưa kiểm thử trực tiếp với phiên đăng nhập và backend API đang chạy.
- Demo chỉ xếp khối 60 phút bắt đầu đúng giờ; API vẫn dùng hợp đồng F1 v1.1 hiện hành.

## 2026-11-13 — Sửa đề xuất thời gian học FE-03

**Mục tiêu:** Giữ đề xuất thời gian học hằng tuần khi lệnh chat tiếp theo không đổi công việc hoặc khung giờ cũ.

**Đã làm**
- Sửa nhánh không có thay đổi trong `frontend/src/features/planner/usePlanner.ts` để giữ đề xuất tuần đến khi duyệt hoặc từ chối.
- Bổ sung kiểm thử hồi quy trong `frontend/src/features/planner/proposal.test.ts`.

**Kết quả:** Nhánh `feat/fe-planner-followup-kent`; 46 Node tests đạt, TypeScript, Vite build và kiểm tra định dạng đạt.

**Ghi chú**
- Chưa kiểm thử thủ công luồng demo trên trình duyệt hoặc phiên API có đăng nhập.

## 2026-11-13 — Sửa phản hồi lệnh khi chờ duyệt FE-03

**Mục tiêu:** Giữ mô tả thay đổi giờ học đang chờ và hiển thị phản hồi lệnh chat không hợp lệ riêng biệt.

**Đã làm**
- Giữ nội dung đề xuất tuần trong `frontend/src/features/planner/usePlanner.ts`; đưa phản hồi lệnh không đổi lịch vào thông báo Planner hiện có.
- Mở rộng kiểm thử hồi quy trong `frontend/src/features/planner/proposal.test.ts` cho thay đổi tuần và lệnh không hợp lệ.
- Kiểm tra demo trên trình duyệt: mô tả giữ nguyên, toast riêng, chỉ ghi sau Duyệt và Từ chối không ghi.

**Kết quả:** Nhánh `feat/fe-planner-followup-kent`; 47 Node tests đạt, TypeScript, Vite build và `git diff --check` đạt.

**Ghi chú**
- Chưa kiểm thử E2E API có đăng nhập vì không có backend và tài khoản thử nghiệm được cấp quyền.

## 2026-11-13 — Correct Planner follow-up to leader specification

**Mục tiêu:** Sửa cách hiểu sai FE-03 thành tùy chỉnh giờ hiển thị lịch theo từng thứ, chỉ nằm ở frontend.

**Đã làm**
- Ghi ma trận truy vết FE-01–FE-06; giữ nhánh FE follow-up làm nền, không lấy editor từ nhánh UX refresh.
- Gỡ editor giờ học hằng tuần và ràng buộc scheduler demo do FE-03 cũ tạo ra. `CalendarDisplaySettings` giữ một dải giờ cho mỗi thứ trong bộ nhớ frontend; lịch đặt sự kiện đúng phút theo từng cột ngày.
- Giữ múi giờ Việt Nam, đầu đề ngày cố định và luồng duyệt đề xuất; mở rộng chi tiết lịch học đầy đủ, bỏ môn học khỏi Planner và sửa phản hồi tệp bản mẫu để không nhận là đã tải/đọc.
- Bổ sung kiểm thử dải giờ hiển thị, giờ 09:15 và tệp chỉ hiển thị; giữ các kiểm thử API/đề xuất hợp lệ.

**Kết quả:** Nhánh `fix/planner-followup-leader-spec-kent`; chưa mở PR mới hoặc đẩy nhánh. Kiểm tra kỹ thuật và QA ghi trong báo cáo bàn giao.

**Ghi chú**
- FE-01 API còn chờ PR #32 được merge và xác minh runtime; FE-06 còn chờ hợp đồng upload/trích xuất.
- FE-03 ban đầu được triển khai từ yêu cầu hiểu nhầm về giờ học hằng tuần; commit lịch sử không bị xóa hay viết lại.

## 2026-11-13 — Restore Planner Free/Busy display

**Mục tiêu:** Khôi phục cách xem Rảnh/Bận sau khi FE-03 chuyển thành tùy chỉnh giờ hiển thị.

**Đã làm**
- Vẽ các khoảng Rảnh/Bận chỉ để xem trong `WeekCalendar.tsx`, gộp đoạn liền nhau, ưu tiên Bận và cắt phần vẽ theo dải giờ hiển thị.
- Giữ trạng thái đề xuất khác với đã duyệt; bổ sung kiểm thử phép chiếu theo phút và HTML render cho Demo/API.
- Kiểm tra Demo trên trình duyệt: Rảnh 09:00–12:00, sau đó Bận 10:00–11:00 chia thành ba đoạn đúng.

**Kết quả:** Nhánh `fix/planner-followup-leader-spec-kent`; 49/49 Node tests, TypeScript, Vite build và `git diff --check` đạt.

**Ghi chú**
- API E2E có đăng nhập chưa chạy; Vite cảnh báo chunk JS trên 500 kB.

## 2026-11-13 — Add compact Planner week view

**Mục tiêu:** Giảm các hàng giờ trống và giữ lịch chi tiết khi cần xem theo phút.

**Đã làm**
- Thêm `CompactWeekCalendar.tsx` làm chế độ mặc định: bảy ngày, sự kiện xếp theo giờ bắt đầu, Rảnh/Bận, xem đầy đủ ngày và nút mở thêm sự kiện.
- Thêm nút chuyển sang timeline chi tiết; giữ FE-03, header sticky, đề xuất và dữ liệu lịch không đổi khi chuyển chế độ.
- Sửa bố cục mobile: bộ chọn ngày cuộn ngang, agenda đủ chiều rộng và không tràn trang.
- Kiểm tra Demo trên trình duyệt ở 390×844, 768×1024, 1440×900; sự kiện 09:15 giữ nguyên trong cả hai chế độ.

**Kết quả:** Nhánh `fix/planner-followup-leader-spec-kent`; 50/50 Node tests, TypeScript, Vite build và `git diff --check` đạt.

**Ghi chú**
- Chưa chạy API E2E có đăng nhập. Vite cảnh báo chunk lớn; test SSR phát cảnh báo WebSocket sandbox nhưng toàn bộ assertion đạt.

## 2026-11-13 — Add responsive Planner month view

**Mục tiêu:** Bổ sung lịch tháng dễ đọc mà vẫn giữ lịch tuần thu gọn và timeline chi tiết.

**Đã làm**
- Thêm lưới tháng bắt đầu từ thứ Hai, đủ 4–6 hàng, ngày ngoài tháng, sự kiện đúng phút và màu từ dữ liệu hiện có; mở agenda khi chọn ngày hoặc nút `+N lịch khác`.
- Hiển thị trạng thái Rảnh/Bận chỉ để xem trong ô ngày và các khoảng giờ chính xác trong agenda; giữ đề xuất khác với lịch đã xác nhận.
- Thêm điều hướng Tháng/Tuần/Chi tiết giờ; chọn ngày ở Tháng rồi về Tuần sẽ mở tuần tương ứng. Chuyển chế độ không ghi dữ liệu hay gọi API.
- Kiểm tra trực tiếp 390×844, 768×1024, 1440×900: lịch tháng, điều hướng, agenda, chuyển chế độ, phím Escape và không tràn ngang; sửa lỗi agenda bị cắt bởi khung nội dung.

**Kết quả:** Nhánh `fix/planner-followup-leader-spec-kent`; 52/52 Node tests, TypeScript, Vite build, `npm run format` và `git diff --check` đạt. Chỉ tạo commit cục bộ, chưa push hoặc mở PR.

**Ghi chú**
- Chưa chạy API E2E có đăng nhập. Vite cảnh báo bundle trên 500 kB; test SSR phát cảnh báo WebSocket sandbox nhưng toàn bộ assertion đạt.

## 2026-11-14 — Improve Planner command composer

**Mục tiêu:** Thay ô lệnh một dòng bằng composer gọn, dễ phục hồi lỗi và dùng được bằng bàn phím trên mọi chế độ lịch.

**Đã làm**
- Thêm `PlannerCommandComposer`: thu gọn 56px khi nghỉ, textarea nhiều dòng khi focus, gợi ý đúng khả năng Demo/API, Enter gửi, Shift+Enter xuống dòng, bảo vệ IME và chặn gửi trùng khi đang xử lý.
- Đưa phản hồi làm rõ/lỗi/trạng thái gần composer; giữ proposal, ActionReference và draft khi lệnh sai hoặc API lỗi; chỉ báo đã lưu sau kết quả COMMITTED hoặc thao tác Duyệt trong Demo.
- Giữ prefill từ timeline, draft khi chuyển Tuần/Tháng/Chi tiết giờ và luồng Duyệt/Từ chối; sửa no-op trên proposal để không hiểu nhầm bản xem trước cũ là thay đổi mới.
- QA trình duyệt ở 390×844, 768×1024 và 1440×900: gợi ý, multiline, focus, Escape, proposal, responsive và không tràn ngang.

**Kết quả:** Nhánh `fix/planner-followup-leader-spec-kent`; 56/56 Node tests, TypeScript, Vite build, `npm run format` và `git diff --check` đạt.

**Ghi chú**
- API E2E có đăng nhập bị chặn vì không có backend/tài khoản thử nghiệm được cấp quyền. Vite cảnh báo bundle trên 500 kB; test SSR phát cảnh báo WebSocket sandbox nhưng toàn bộ assertion đạt.

## 2026-11-14 — Final Planner UX audit

**Mục tiêu:** Audit FE-01–FE-06 và toàn bộ hành trình Planner trước khi giao bản cuối vào PR #40.

**Đã làm**
- So sánh với `origin/main`, kiểm tra phạm vi chỉ gồm frontend/tài liệu/worklog và preview tích hợp; ghi nhận `App.tsx` cùng thay đổi nhưng tự merge được theo three-way preview.
- Sửa phản hồi lệnh sai bị lặp giữa composer và vùng proposal; thêm test render hồi quy để proposal review không hiển thị phản hồi thường.
- Sửa hook GSAP dùng ref không tồn tại ở Tuần/Tháng và selector rỗng; scope vào trang luôn mount, chỉ animate phần tử thật. Phiên trình duyệt mới không còn console warning/error.
- Xác minh Tuần/Tháng/Chi tiết giờ, Free/Busy với Busy precedence, proposal không mất sau lệnh sai, Duyệt, FE-03 hide/reveal, draft đa dòng, focus bàn phím và không tràn ngang.
- Browser QA: 390×844 và 1440×900 CSS px chính xác; công cụ làm tròn target tablet thành 767×1024 CSS px. Ảnh chỉ được chụp trong phiên audit, không commit hoặc upload.

**Kết quả:** 57/57 Node tests đạt; `npx tsc --noEmit`, `npm run build`, `npm run format` và `git diff --check` đạt. Vite build còn cảnh báo chunk 634.30 kB (>500 kB); test SSR còn cảnh báo WebSocket sandbox nhưng không làm hỏng assertion.

**Giới hạn**
- API E2E có đăng nhập vẫn BLOCKED vì không có backend/tài khoản thử nghiệm được cấp quyền. FE-01 persistence và FE-06 upload/extraction còn phụ thuộc backend/contract; không có tuyên bố giả trong frontend.
- Chưa mô phỏng dark mode, largest-text hoặc bàn phím ảo thiết bị thật; đã kiểm tra focus ring, nhãn/role, reduced-motion CSS và keyboard flow trong browser desktop.

## 2026-11-14 — Hotfix Round 1: Compact Week agenda scroll

**Mục tiêu:** Khôi phục khả năng cuộn trang để xem đầy đủ agenda ngày được chọn trong chế độ Tuần thu gọn, không làm hỏng Tháng, Chi tiết giờ, bảng công việc hay tính năng accessibility hiện có.

**Đã làm**
- Phân tích chuỗi `overflow: hidden` gây ra lỗi: `.main-content` cố định chiều cao bằng `height: calc(100dvh - 58px)` → `.planner-page overflow: hidden` → `.planner-calendar overflow: hidden` → `.compact-week flex: 0 0 auto` khiến agenda bị cắt ngầm mà không có vùng cuộn tiếp cận được.
- Thêm ba selector `:has(.compact-week)` vào `frontend/src/styles/planner.css` theo đúng mô hình Month View hiện có:
  - `.main-content:has(.planner-page):has(.compact-week)` → `height: auto; min-height: calc(100dvh - 58px); overflow: visible`
  - `.planner-page:has(.compact-week)` → `flex: 0 0 auto; overflow: visible; align-items: flex-start`
  - `.planner-calendar` và `.compact-week` bên trong → `overflow: visible`
- Cập nhật `@media (max-width: 800px)`: `.compact-week` đổi từ `overflow-x: hidden` sang `overflow-x: hidden; overflow-y: visible` để trang cuộn được trên di động.
- Giữ nguyên Detailed Time: không có `.compact-week` trong DOM khi ở chế độ Chi tiết giờ nên toàn bộ chuỗi `overflow: hidden` và scroll nội tuyến vẫn hoạt động.
- Giữ nguyên Month View: selector `:has(.month-calendar)` hiện có không bị ảnh hưởng.
- Cập nhật `frontend/PLANNER_REQUIREMENTS_TRACE.md` ghi rõ nguyên nhân gốc rễ và cách sửa.

**Kết quả:** Nhánh `fix/planner-followup-leader-spec-kent`; commit cục bộ `fix(frontend): restore compact planner agenda scrolling`; chưa push. 57/57 Node tests đạt; `npx tsc --noEmit`, `npm run build`, `npm run format`, `git diff --check` đều đạt. Vite vẫn cảnh báo chunk >500 kB (đã biết từ trước).

**Ghi chú**
- Chrome remote debugging không khả dụng trong môi trường sandbox nên browser QA tự động bị giới hạn; đã xác minh thủ công qua phân tích CSS tĩnh (9/9 checks) và kiểm tra logic cascade. Người dùng cần mở ứng dụng trên trình duyệt để xác nhận trực quan tại ba viewport.
- Vấn đề lập lịch 180 phút và các vấn đề Round 2 chưa được xử lý trong hotfix này.
- API E2E có đăng nhập vẫn BLOCKED.

## 2026-11-14 — Resolve PR #40 FE Lead review blockers

**Mục tiêu:** Sửa bốn finding trong review `CHANGES_REQUESTED` của FE Lead mà không đổi contract/backend và giữ nguyên hotfix cuộn Tuần thu gọn.

**Đã làm**
- Bỏ tương tác ghi `rảnh` khỏi Demo; phản hồi rõ ràng, giữ tasks/availability/proposal, loại Free khỏi scheduler input và giữ thao tác Busy cùng Free/Busy read-only.
- Truyền `server.windows` khi restore pending action; dùng một formatter WEEKLY/NONE theo `Asia/Ho_Chi_Minh`. UPDATE hiện cũ/mới, ARCHIVE hiện đúng target; thiếu ID/record hoặc thời gian lỗi sẽ cảnh báo và khóa Duyệt ở UI lẫn handler, không tạo lại ActionReference và không chặn proposal task/plan hợp lệ.
- Truyền `minuteOfDay` từ Detailed Time đến composer; prefill giữ `HH:mm` và `dd/mm/yyyy`, focus/cursor, không auto-submit. Bổ sung test giờ tròn/phút lẻ, đổi tuần và biên tháng/năm.
- Chỉ mount `CalendarDisplaySettings` trong Chi tiết giờ; state bảy ngày giữ ở `Planner`, không gọi API hoặc đổi dữ liệu/proposal/revision.
- Cập nhật `frontend/DESIGN.md` và `frontend/PLANNER_REQUIREMENTS_TRACE.md`, giữ nguyên lịch sử audit trước đó.

**Kết quả:** Nhánh `fix/planner-followup-leader-spec-kent`; 67/67 Node tests đạt, `npx tsc --noEmit`, `npm run build`, `npm run format`, `git diff --check` đạt. Browser QA đạt ở 1440×900, 390×844 và 767×1024 CSS px (công cụ làm tròn target tablet 768): Tuần/Tháng/Chi tiết giờ không tràn ngang, settings đúng view và giữ cấu hình, click 09:15 điền đúng ngày/giờ, lệnh `rảnh` không làm mất proposal, agenda dài cuộn tới đáy, không có console warning/error.

**Giới hạn**
- Pending TimeWindow restore/decision với API có đăng nhập chưa chạy vì không có backend và tài khoản thử nghiệm được cấp quyền; trust boundary được kiểm tra bằng fixture contract và rendered-component tests.
- Vite vẫn cảnh báo bundle JS 635.90 kB (>500 kB); Vite SSR tests vẫn in cảnh báo WebSocket bind của sandbox nhưng toàn bộ assertion đạt.
- Vấn đề Demo scheduler 180 phút nằm ngoài scope và chưa thay đổi.

## 2026-11-15 — Merge main into PR #40

**Mục tiêu:** Giải quyết xung đột merge của PR #40 mà vẫn giữ chức năng Planner và thay đổi mới từ main.

**Đã làm**
- Merge `origin/main` vào `fix/planner-followup-leader-spec-kent`; giải quyết một hunk trong `frontend/src/App.tsx` bằng cách giữ `server.windows` khi dựng lại pending proposal, cùng phần đóng modal khi session đổi và khi đăng xuất từ main.
- Giữ các thay đổi frontend khác từ cả hai nhánh; xóa dòng trống cuối `frontend/src/styles/auth.css` để diff sạch.

**Kết quả:** PR #40; 68/68 Node tests đạt, `npx tsc --noEmit` và `npm run build` đạt. Build còn cảnh báo bundle JS >500 kB.

**Ghi chú**
- Chưa chạy API E2E có đăng nhập vì không có backend/tài khoản thử nghiệm.

## 2026-11-18 — Implement F2 assessment frontend

**Mục tiêu:** Đưa luồng đánh giá học tập theo contract vào trang Study và giữ bài quiz minh họa riêng cho Demo Mode.

**Đã làm**
- Tách quiz Demo khỏi `frontend/src/pages/Study.tsx` vào `frontend/src/features/assessment/`, ghi rõ câu hỏi và kết quả minh họa.
- Thêm giao diện API Mode cho tải tài liệu, duyệt câu hỏi nháp bằng tham chiếu server, làm bài với câu hỏi VERIFIED, kết quả và thống kê chủ đề.
- Thêm test biên VERIFIED và cập nhật `docs/features/assessment/README.md` theo khả năng backend hiện có.

**Kết quả:** PR #55, nhánh `feat/f2-assessment-frontend-kent`; TypeScript, build, 81/81 frontend tests và `git diff --check` đạt.

**Ghi chú**
- Chưa chạy browser QA hoặc E2E với backend/DeepSeek có cấu hình.
- Backend main chưa đăng ký route recommendations; giao diện báo chưa khả dụng. Contract chưa có danh sách tài liệu hoặc khôi phục attempt.

## 2026-11-19 — Redesign F2 Study workspace

**Mục tiêu:** Đồng bộ PR #55 với `main` và biến trang Study API Mode thành workspace đánh giá rõ giai đoạn, dễ đọc và dùng tốt trên nhiều kích thước màn hình.

**Đã làm**
- Merge `origin/main` vào `feat/f2-assessment-frontend-kent` không xung đột; giữ App shell, design token và Planner mới cùng toàn bộ luồng F2.
- Thiết kế lại `AssessmentWorkspace`: bốn bước Tài liệu/Câu hỏi/Luyện tập/Kết quả, drop zone và tóm tắt tài liệu, duyệt từng draft, quiz có tiến độ, kết quả và thống kê trung thực.
- Giữ ActionReference do server cấp, duyệt rõ ràng, chỉ dùng câu VERIFIED, grading từ backend và câu bỏ trống; thêm test khóa/mở bước từ trạng thái backend.
- Làm rõ Demo Quiz là dữ liệu minh họa, thêm tiến độ và trạng thái radio truy cập được; bổ sung responsive, focus và reduced-motion trong `study.css`.

**Kết quả:** PR #55, nhánh `feat/f2-assessment-frontend-kent`; 83/83 Node tests, TypeScript, Vite build và `git diff --check` đạt. Browser QA API Mode đã đăng nhập đạt ở 360, 390, 430, 768, 1024, 1280, 1440 và 1920 px, không tràn ngang.

**Ghi chú**
- Upload E2E trên Chrome bị chặn vì extension chưa được bật quyền truy cập file URL; chưa gọi DeepSeek trả phí. Các bước sau upload được bảo vệ bởi test contract/state nhưng chưa QA lại trực quan trong phiên này.
- Console còn cảnh báo GSAP target/scope từ App shell đã có sau merge; không có JavaScript error. Vite vẫn cảnh báo bundle JS trên 500 kB.

## 2026-11-19 — Resolve PR #55 assessment review blockers

**Mục tiêu:** Đồng bộ PR #55 với B7 trên main và sửa an toàn bốn blocker về quyết định, giới hạn quiz, nguồn đối chiếu và đề xuất ôn tập.

**Đã làm**
- Merge `origin/main` (`2d0a9f3`) vào `feat/f2-assessment-frontend-kent`, giữ F2 redesign và hợp nhất tài liệu recommendation/durability.
- Giữ draft, chỉ mục duyệt và ActionReference khi kết quả decision bất định; dùng một idempotency key cho cùng quyết định, khóa đổi APPROVE/REJECT và tách decision thành công khỏi lỗi tải lại câu hỏi.
- Giới hạn request tạo quiz ở 50 câu VERIFIED theo thứ tự máy chủ; hiển thị rõ tổng số và giới hạn khi có nhiều hơn 50 câu.
- Hiển thị đúng văn bản từng source chunk được trích dẫn bằng `details/summary`, gồm tài liệu, trang, chỉ mục và trạng thái thiếu nguồn.
- Tích hợp B7 từ tạo recommendation đến duyệt đề xuất, bổ sung thời gian TaskCandidate và xác nhận công việc riêng; giữ nguyên reference/provenance và không tự lập lịch.
- Bổ sung regression tests cho 503/network/unknown/non-retryable, stable key/reference, partial success, 0–68 câu, source lookup, request 50 câu, fixture recommendation và UI recovery.

**Kết quả:** PR #55, nhánh `feat/f2-assessment-frontend-kent`; 96/96 frontend tests, TypeScript và Vite production build đạt. Contract check đạt 194 definitions/135 fixtures; generated schema check đạt; 13/13 backend B7/assessment unit tests đạt.

**Ghi chú**
- Browser local chỉ tới màn hình đăng nhập; chưa có phiên Supabase/backend có dữ liệu để QA E2E F2. Viewport in-app bị kẹp ở 487px nên chưa xác nhận trực quan 390/768/1440; failure states được kiểm tra bằng mocks xác định.
- Không chạy DeepSeek trả phí, Supabase reset/integration hay database tests. Console không có error nhưng còn warning GSAP target/scope đã tồn tại ở App shell/login; Vite vẫn cảnh báo bundle JS trên 500 kB.

## 2026-11-19 — Polish F2 question controls and quiz dashboard

**Mục tiêu:** Cho người học chọn số câu AI và số câu luyện tập đúng giới hạn contract, đồng thời làm giao diện quiz gọn, dễ điều hướng và truy cập tốt hơn.

**Đã làm**
- Thay số câu nháp cố định bằng select 1–10, mặc định 5; kiểm tra count trước API, khóa request trùng và báo đúng số draft server thực trả.
- Cho chọn 1–50 câu luyện tập theo số câu VERIFIED của material, mặc định tối đa 5; request giữ thứ tự ổn định, chỉ lấy đúng material và đúng số đã chọn.
- Thiết kế quiz thành dashboard hai cột với tiến độ, navigator theo question IDs của attempt, số đã/chưa trả lời và trạng thái hiện tại không tiết lộ chấm điểm.
- Thêm modal xác nhận nộp bài, hiển thị số omissions, giữ radio/answer theo question ID và dùng lại quy trình submit/grading của server.
- Thu gọn hero/stepper khi đang làm bài; thêm responsive stack, mobile collapsible overview, touch target, focus và aria semantics.
- Bổ sung test contract count, partial batch, duplicate generation, selected quiz payload, active-attempt answer count, navigator và confirmation markup.

**Kết quả:** PR #55, nhánh `feat/f2-assessment-frontend-kent`; 104/104 frontend tests, TypeScript, Vite production build và `git diff --check` đạt.

**Ghi chú**
- Browser authenticated đạt ở viewport hiện tại 1680×828, không horizontal overflow và không có JavaScript console error. HMR làm mất material state chỉ lưu trong phiên; active quiz tại 390/768/1366/1440 chưa tái kiểm tra và không gọi DeepSeek trả phí để dựng dữ liệu mới.
- Vite vẫn cảnh báo bundle JavaScript trên 500 kB; SSR tests in cảnh báo HMR port 24678 đã được dùng nhưng toàn bộ assertion đạt.

## 2026-11-20 — Optimize F2 Study viewport layout

**Mục tiêu:** Đưa các điều khiển chính của Study vào khung nhìn laptop thông thường mà không cắt nội dung hoặc thay đổi luồng Assessment.

**Đã làm**
- Bỏ hero Assessment trùng với tiêu đề trang, rút stepper bốn giai đoạn thành thanh điều hướng cao 48px và giữ nguyên quy tắc mở khóa bước.
- Thu gọn card, drop zone, form, review, quiz và kết quả trong `frontend/src/styles/study.css`; trả API Mode về cuộn trang tự nhiên thay vì vùng fixed-height có `overflow: hidden`.
- Giữ upload dạng hai cột trên desktop, sidebar quiz hiện có và layout một cột trên mobile; sửa content-box khiến workspace tràn ngang ở 390px.
- Thêm regression test cho một tiêu đề, bốn bước, natural scrolling, kích thước compact và mobile box sizing.

**Kết quả:** PR #55, nhánh `feat/f2-assessment-frontend-kent`; 106/106 frontend tests, TypeScript, Vite production build và `git diff --check` đạt. Fixture dùng CSS sản phẩm xác nhận Step 1 vừa 1366×768/1440×900 và không tràn ngang ở 360/390px.

**Ghi chú**
- Visual QA dùng dữ liệu tổng hợp và Chrome headless, không gọi DeepSeek; chưa chạy E2E đăng nhập với material thật. Step 2 có nội dung review dài vẫn cuộn tự nhiên.
- Vite vẫn cảnh báo bundle JavaScript trên 500 kB; SSR tests vẫn in cảnh báo HMR port 24678 đã được dùng nhưng mọi assertion đạt.

## 2026-11-20 — Auto-propose F2 revision schedule

**Mục tiêu:** Sau khi người học xác nhận công việc ôn tập F2, tự dùng scheduler F1 để tạo lịch đề xuất cho đúng task và vẫn yêu cầu duyệt trước khi ghi lịch.

**Đã làm**
- Chỉ kích hoạt sau kết quả xác nhận TaskCandidate `SUCCEEDED/COMMITTED`; lấy `task_id` máy chủ, tạo scope hữu hạn `SELECTED_TASKS` từ hiện tại/`available_from_at` đến deadline và gọi typed `generate_study_plan` bằng conversation Planner hiện có.
- Dùng lại proposal overlay, `ProposalReview` và `/v1/decisions`; thêm trạng thái đang tìm/chờ duyệt/đã xếp/thất bại vào Study và TaskPanel, hành động xem Planner/thiết lập giờ rảnh/thử lại, không đổi cấu trúc lịch.
- Giữ body và idempotency key cho kết quả mạng chưa rõ, khóa request đồng thời, chặn action đang chờ, làm mới scope sau thất bại đã xác định và bỏ kết quả nếu tài khoản đã đổi.
- Bổ sung test typed endpoint, trigger chỉ sau commit, server task ID/scope, retry/concurrency và nhãn “Xác nhận lịch”; chạy lại toàn bộ scheduler F1 cho availability, busy, deadline, partial, retained block và split/break.

**Kết quả:** PR #55, nhánh `feat/f2-assessment-frontend-kent`; 112/112 frontend tests, 29/29 scheduler unit tests, 15/15 scheduler acceptance tests, TypeScript, Vite production build và `git diff --check` đạt. Browser API Mode có đăng nhập xác nhận Planner render, không tràn ngang ở 1680×828 và không có console error; demo viewport bị công cụ kẹp ở 487×1055 nhưng không tràn ngang.

**Ghi chú**
- Không gọi DeepSeek trả phí và không tạo dữ liệu F2 thật trong browser; luồng proposal/decision được kiểm tra bằng fixture và component tests. Công cụ browser không áp dụng được chính xác 390/768/1366/1440 trong phiên này.
- `npm run format -- --check` còn báo hai file có sẵn ngoài diff (`src/api/client.ts`, `src/api/sources.test.ts`); các file thay đổi của công việc này đã được format. Build vẫn cảnh báo chunk JavaScript trên 500 kB.

## 2026-11-20 — Fix Planner tasks, scheduling and event details

**Mục tiêu:** Giữ nguyên bố cục Planner nhưng làm task F2 gọn, danh sách cuộn ổn định và dùng chung luồng đề xuất lịch cho task đã xác nhận.

**Đã làm**
- Giới hạn đúng chuỗi chiều cao của task panel, tăng vùng list responsive và giữ search/filter cố định khi cuộn.
- Ẩn provenance UUID chỉ với đúng định dạng task ôn tập B7; giữ nguyên description gốc và thêm disclosure cho nội dung dài.
- Nối task thủ công đã COMMITTED và nút “Tìm giờ học” vào coordinator `generate_study_plan` đang dùng cho F2, giữ idempotency và approval hiện hành.
- Thêm dialog chi tiết block cho lịch tuần/tháng; ghi rõ dời/bỏ block đang bị chặn bởi contract backend.
- Bổ sung kiểm thử presentation, UUID task và height/overflow chain; QA responsive bằng dữ liệu demo xác định.

**Kết quả:** PR #55, nhánh `feat/f2-assessment-frontend-kent`; contract checks, scheduler unit tests, frontend tests, TypeScript và Vite build đạt.

**Ghi chú**
- Chưa chạy authenticated API E2E vì không có tài khoản thử nghiệm; browser QA scheduling dùng demo, còn API flow được xác minh bằng contract/unit tests.
- Contract F1 v1.1 chưa hỗ trợ dời chính xác hoặc bỏ riêng StudyBlock; không thêm mutation giả.

## 2026-11-20 — Refine Planner time UX and F2 revision duration

**Mục tiêu:** Khôi phục khả năng tới giờ hiện tại, làm task panel cuộn bằng chuột/bàn phím và tương thích contract B7 nhận mọi thời lượng nguyên 15–240 phút mà không nới lỏng F1 Availability.

**Đã làm**
- Thêm “Đến hiện tại” vào toolbar Planner: về tuần hiện tại, chuyển Month sang Week, dùng range hiển thị tạm chứa giờ Việt Nam thật, tự cuộn và highlight vạch đỏ; không ghi đè setting hoặc dữ liệu lịch.
- Cho task list nhận focus/PageDown, giữ search/filter cố định và thêm scrollbar gọn; browser đo `scrollHeight 1630 > clientHeight 451`, `scrollTop 0 → 380 → 1106` và task cuối hiển thị.
- Thêm CTA “Thiết lập giờ học mặc định” qua composer/approval TimeWindow hiện có; sau khi Availability được duyệt, tự thử lại scheduler cho task đã giữ, không giả lập “ô trắng = rảnh”.
- Thay select thời lượng F2 bằng number input 15–240 bước 1 và chip chọn nhanh; kiểm tra raw input, khóa đổi tham số khi retry chưa rõ và xác minh payload `suggested_minutes: 20`.
- Bổ sung test range hiện tại, biên thời lượng, payload recommendation; chạy lại frontend, contract và scheduler.

**Kết quả:** PR #55, nhánh `feat/f2-assessment-frontend-kent`; 120/120 frontend tests, 29/29 scheduler unit tests, 37/37 scheduler acceptance tests, contract 194 definitions/135 fixtures, generated schema, TypeScript, Vite build và `git diff --check` đạt. Browser desktop 1366×768 không tràn ngang, task cuối truy cập được, “Đến hiện tại” lúc 20:29 hiển thị range 11:29–21:29 và không có console error.

**Ghi chú**
- Không có phiên authenticated/backend có dữ liệu F2 nên manual/F2 scheduling và input 20 phút chỉ được xác minh bằng contract/unit/fixture, chưa phải E2E live.
- Backend chưa có policy “mọi ô trống là rảnh”; sản phẩm vẫn yêu cầu người dùng duyệt Availability. Công cụ mobile áp viewport 390×844 nhưng báo CSS viewport 487×1055; không tràn ngang, song kích thước pixel chính xác 390 chưa được xác nhận.
- Vite vẫn cảnh báo chunk JavaScript trên 500 kB; không gọi DeepSeek, không reset Supabase.

## 2026-11-23 — Implement F3 Daily AI Learning frontend

**Mục tiêu:** Hoàn thiện frontend Daily AI Learning theo contract main, giữ nguyên F1/F2 và ranh giới xác nhận trước mọi ghi kết quả.

**Đã làm**
- Tạo workspace F3 độc lập từ HEAD PR #55; thêm typed endpoints cho materials, sessions, turns, summary, decisions và Planner context với JWT/idempotency/retry semantics hiện có.
- Triển khai upload/list/poll/delete tài liệu, chọn tối đa năm tài liệu READY, phiên học khôi phục 30 ngày, transcript có citation/unsupported state và progressive hints theo mức máy chủ.
- Thêm review summary bằng ActionReference nguyên vẹn, APPROVE/REJECT qua `/v1/decisions`, khóa double-submit và xử lý retry/stale reference.
- Giữ F2 trong tab riêng đủ chiều rộng; thêm “Học ngay” trên StudyBlock đã xác nhận và xác minh context qua server trước khi tạo phiên.
- Làm demo mode trung thực, responsive và accessible; bổ sung mapper/status/hint/recovery/idempotency/decision tests và browser QA 1440/1366/768/390/320.

**Kết quả:** PR #55 đích, nhánh local `feat/f3-daily-learning-kent`; 134/134 frontend tests, TypeScript, targeted oxfmt, Vite production build, `git diff --check` và contract main 259 definitions/177 fixtures đạt. Browser demo không tràn ngang, console sạch, F2 render bình thường và modal trả focus đúng.

**Ghi chú**
- Backend F3 không tồn tại tại baseline PR #55 nên upload/polling/AI/summary live là NOT VERIFIED; các endpoint mới được fixture/contract test, browser chỉ kiểm tra demo mode.
- Chưa push hoặc cập nhật PR #55; Vite vẫn cảnh báo bundle JavaScript trên 500 kB và frontend tests in warning HMR port 24678 đã được dùng dù mọi assertion đạt.

## 2026-11-23 — Polish F3 workspace and local full-stack startup

**Mục tiêu:** Hoàn thiện hierarchy và responsive UX của Daily AI Learning, giữ nguyên F2 Assessment và giúp chạy toàn bộ môi trường local bằng một lệnh an toàn.

**Đã làm**
- Thiết kế lại F3 thành workspace tài liệu và trợ lý học tập rõ vai trò; thêm mục tiêu phiên, gợi ý câu hỏi, composer bám đáy, transcript/citation/hint states và chuyển panel trên mobile.
- Giữ `AssessmentWorkspace` ở tab F2 khi API mode hoạt động; DemoQuiz chỉ xuất hiện khi thiếu cấu hình API, không thay đổi contract hoặc logic F2.
- Thêm regression tests cho demo trung thực, điều kiện bắt đầu phiên và responsive layout; giữ nguyên ActionReference, idempotency, session recovery và learning API mappers.
- Thêm `scripts/dev-up.sh`: tự bật Docker/Supabase local, đồng bộ khóa RPC, xác minh DeepSeek `/models`, tạo môi trường Python khi cần, bật FastAPI/Vite và mở web; secrets tiếp tục nằm trong `.env.local` bị Git ignore.
- Kiểm tra browser API mode có đăng nhập: F2 hiển thị đủ bốn giai đoạn; F3 render đúng workspace và báo 404 trung thực vì backend Daily Learning chưa có `/v1/materials`.

**Kết quả:** PR #55, nhánh đích `feat/f2-assessment-frontend-kent`; 137/137 frontend tests, TypeScript, targeted oxfmt, Vite production build, `bash -n scripts/dev-up.sh` và `git diff --check` đạt. Supabase Auth hoạt động, các API F1/F2 trả dữ liệu và DeepSeek key được xác minh HTTP 200 mà không gọi sinh nội dung.

**Ghi chú**
- Backend Daily Learning vẫn chưa triển khai `/v1/materials` và các endpoint phiên học, nên F3 live API chưa thể hoàn tất; không tạo dữ liệu hoặc trạng thái thành công giả.
- Build vẫn cảnh báo bundle JavaScript trên 500 kB; tests in warning HMR port 24678 đang được dùng nhưng mọi assertion đạt. ShellCheck chưa chạy vì máy chưa cài công cụ.

## 2026-12-05 — Register notification state RPC boundary

**Mục tiêu:** Khôi phục cổng pgTAP cho PR #92 bằng cách đồng bộ inventory RPC công khai với contract Notification State đã duyệt mà không nới lỏng kiểm tra bảo mật.

**Đã làm**
- Xác minh `get_notification_state` và `put_notification_state` có đúng chữ ký contract, owner `sf_rpc_owner`, `SECURITY DEFINER`, `search_path=''`, quyền authenticated-only, FORCE RLS và cách ly theo `current_uid()`.
- Thêm đúng hai tên RPC vào allowlist hiện có trong `supabase/tests/06_sol_rpc_boundary.sql`; không đổi migration hoặc business logic.
- Chạy pgTAP, contract/schema migration, upgrade equivalence, HTTP integration, concurrency và frontend regression bằng Supabase/venv tạm cô lập.

**Kết quả:** PR #92, nhánh `feat/improve-ui-ux`; pgTAP 812/812, integration 40/40, concurrency 9/9, contract 270 definitions/172 fixtures, generated schema và hai upgrade path đạt; frontend TypeScript, Vite build và Node tests đạt.

**Ghi chú**
- Vite vẫn cảnh báo bundle JavaScript trên 500 kB; không thay đổi bundle hoặc logic UI trong bản sửa CI này.

## 2026-12-05 — M6 confirmed task contract and database lifecycle

**Mục tiêu:** Bổ sung contract và RPC an toàn để sửa task đã xác nhận và chuyển trạng thái tường minh.

**Đã làm**
- Thêm `UpdateTaskArguments/Result`, OpenAPI `PATCH /v1/tasks/{task_id}`, contract service và migration contract tiến lên.
- Thêm `app_api.update_task` với attestation, ownership/RLS, expected version, idempotency, workload preservation, terminal cancellation, schedule revision và stale proposal handling.
- Thêm pgTAP `31_task_management.sql` và cập nhật RPC boundary allowlist.

**Kết quả:** Nhánh `feat/academic-task-management`; contract checker PASS, generated migration check PASS, task pgTAP 11/11 PASS, RPC boundary 80/80 PASS.

**Ghi chú**
- Clean replay trên database tạm và toàn bộ pgTAP sẽ được xác minh lại trên nhánh Planner độc lập; không reset database phát triển hiện có.

## 2026-12-06 — Tách Planner Task Management khỏi Email Reminder

**Mục tiêu:** Tạo nhánh Planner độc lập từ `origin/main`, không phụ thuộc worker, migration hoặc cấu hình email.

**Đã làm**
- Chuyển chọn lọc contract, RPC, PATCH API, giao diện sửa/vòng đời task, CORS và kiểm thử Planner từ bản triển khai kết hợp.
- Giữ migration Planner ở `202612050007`–`202612050008` để không xung đột lịch sử migration `003`–`006` đã áp dụng trên database phát triển; migration `007` chứa schema Planner-only được sinh lại từ contract hiện hành.
- Bổ sung hồi quy riêng cho thay đổi priority: tăng `schedule_revision` và làm stale proposal đang chờ.
- Ghi rõ biên kiến trúc của PATCH task và loại mọi code, dependency, cấu hình, test và tài liệu Email Reminder khỏi diff Planner.

**Kết quả:** Nhánh `feat/academic-task-management`; contract 274 definitions/172 fixtures, generated migration, 50 API/contract tests, clean replay + upgrade hash, pgTAP 828/828, 40 integration tests, 9 concurrency tests, 202 frontend tests, TypeScript và Vite build đều đạt. Browser API mode xác minh sửa field/priority, hoàn thành, mở lại và không còn nút `Bắt đầu`.

**Ghi chú**
- Không reset database phát triển hiện có; clean replay và upgrade dùng database cô lập. Browser chưa xác nhận nút xóa cuối cùng vì thao tác phá hủy cần xác nhận riêng; delete API đã được kiểm thử hồi quy hiện có.

## 2026-12-06 — Xây dựng trang Đội ngũ & Nhận diện thương hiệu StudyFlow AI

**Mục tiêu:** Thiết kế và triển khai trang **Đội ngũ** (`Team`) với câu chuyện thương hiệu, thông tin 6 thành viên, hành trình sản phẩm và chuyển động GSAP tinh gọn trong ứng dụng StudyFlow AI.

**Đã làm**
- Thêm mục điều hướng `Đội ngũ` (icon `Users`) vào `frontend/src/App.tsx`, tích hợp lưu/khôi phục `studyflow_page` (`frontend/src/features/team/teamNavigation.ts`) và chuyển focus về tiêu đề chính `[data-team-heading]` khi đổi trang.
- Xây dựng dữ liệu tĩnh chuẩn hóa cho 6 thành viên, số liệu cốt lõi (`06 / 03 / 01`), câu chuyện sản phẩm, 3 trụ cột (`PLAN / ASSESS / LEARN`), 4 giá trị và công nghệ thực tế trong `frontend/src/features/team/teamData.ts`.
- Triển khai các thành phần giao diện: `frontend/src/pages/Team.tsx`, `frontend/src/features/team/TeamHero.tsx` (SVG *Flow of Knowledge* 6 điểm kết nối), `frontend/src/features/team/ProductJourney.tsx`, `frontend/src/features/team/TeamMemberCard.tsx` (avatar chữ cái đầu dự phòng + đường dẫn ảnh `/team/*.webp` tùy chọn, spotlight theo con trỏ trên thiết bị chuột) và `frontend/src/styles/team.css`.
- Tích hợp GSAP + `@gsap/react` (`frontend/src/features/team/useTeamAnimations.ts`) với `gsap.matchMedia()`, `ScrollTrigger` gắn đúng `#main-content`, tạm dừng khi tab ẩn và dọn dẹp hoàn toàn khi rời trang.
- Bổ sung 5 unit test hồi quy trong `frontend/src/features/team/teamData.test.ts`.

**Kết quả:** Nhánh `feat/team-brand-experience` (Draft PR); `npx tsc --noEmit` đạt, `npm run build` đạt (299ms), `node --test` đạt 207/207 test (gồm 5 test mới cho `team`), `git diff --check` sạch.

**Ghi chú**
- Kiểm thử trình duyệt tự động (Chrome DevTools) bị chặn bởi quyền macOS (`EPERM` khi đọc `DevToolsActivePort`), nên chưa chụp được ảnh màn hình Desktop/Mobile và chưa kiểm tra trực tiếp trên trình duyệt; dev server đang chạy tại `http://localhost:5173/` để kiểm tra thủ công.
- Chưa có ảnh chân dung thật trong `frontend/public/team/*.webp`; hiện dùng avatar chữ cái đầu dự phòng và giữ sẵn đường dẫn `/team/<slug>.webp` để bật khi có ảnh được duyệt.

## 2026-12-06 — Nâng cấp giao diện Đội ngũ & Nhận diện thương hiệu V2.0

**Mục tiêu:** Loại bỏ bố cục dạng thẻ chữ nhật lặp lại của V1, chuyển trang **Đội ngũ** sang bố cục editorial giàu bản sắc StudyFlow AI với hệ thống ảnh chân dung tự động và chuyển động GSAP tinh gọn.

**Đã làm**
- Thiết kế lại toàn bộ bố cục editorial trong `frontend/src/pages/Team.tsx` và `frontend/src/styles/team.css`: loại bỏ 3 thẻ số liệu, khung bao Our Story, 3 thẻ Product Journey, 4 thẻ Values và khung Technology; thay bằng dải số liệu typographic, trích dẫn tuyên ngôn, các hàng hành trình `PLAN → ASSESS → LEARN`, bố cục 2 cột cho Values và dải công nghệ tối giản.
- Nâng cấp `frontend/src/features/team/TeamHero.tsx` với lưới nền tinh tế, quỹ đạo orbital, đường cong *Flow of Knowledge* 6 điểm sáng và xung ánh sáng di chuyển.
- Xây dựng hệ thống nhận diện ảnh chân dung tự động qua `import.meta.glob` trong `frontend/src/features/team/teamPortraits.ts` và `frontend/src/features/team/TeamMemberCard.tsx` (kèm `frontend/public/team/.gitkeep`), tự động kích hoạt khi có file `.webp` hợp lệ và fallback về chữ cái đầu nếu thiếu hoặc lỗi.
- Cập nhật `frontend/src/features/team/useTeamAnimations.ts` với hiệu ứng mở mặt nạ ảnh chân dung, xung ánh sáng trên SVG và tạm dừng khi tab ẩn.
- Bổ sung unit test cho `resolveMemberPortrait` trong `frontend/src/features/team/teamData.test.ts`.

**Kết quả:** Nhánh `feat/team-brand-experience`; `npm run format`, `npx tsc --noEmit`, `npm run build` đều đạt; `node --test` đạt 208/208 test; `git diff --check` sạch.

**Ghi chú**
- Kiểm thử trình duyệt tự động vẫn bị chặn bởi quyền macOS (`EPERM` trên `DevToolsActivePort`); dev server đang chạy tại `http://localhost:5173/` để kiểm tra trực quan.

## 2026-12-06 — Định hướng nghệ thuật V3.0: HUMAN BY DESIGN

**Mục tiêu:** Tái cấu trúc hoàn toàn trang **Đội ngũ** theo hướng *Digital Editorial × Human-centered Technology × Motion Art*, đưa 6 thành viên lên vị trí trung tâm và tạo tác phẩm *The Knowledge Ribbon* đặc trưng.

**Đã làm**
- Kích hoạt và chạy `ui-ux-pro-max` (`scripts/search.py` với `--design-system`, `--domain style`, `--domain typography`, `--domain ux`, `--stack react`) để chốt hệ thống *Scroll-Triggered Storytelling* và *Editorial Grid / Magazine*.
- Sắp xếp lại thứ tự trang theo chuẩn V3.0: Hero + Brand Numbers tích hợp → Meet the Team (trên nền giấy ấm `#F7F5F0` / dark `#1b172b`) → Manifesto / Our Story → Product Experience (`PLAN / ASSESS / LEARN` với minh họa SVG sản phẩm riêng) → Values & Engineering → Technology Signature → Closing Brand Experience.
- Thiết kế *The Knowledge Ribbon* trong `frontend/src/features/team/TeamHero.tsx` (dải ruy-băng tím/lavender nhiều lớp, 3 đường song song, 6 điểm sáng kết nối) và tích hợp dải số liệu `06 / 03 / 01` ngay chân Hero.
- Cập nhật `frontend/src/features/team/useTeamAnimations.ts` với choreography cho ribbon, mặt nạ chữ, chân dung thành viên, minh họa 3 tính năng và `ScrollTrigger.refresh()` khi resize.

**Kết quả:** Nhánh `feat/team-brand-experience`; `npm run format`, `npx tsc --noEmit`, `npm run build` đều đạt; `node --test` đạt 208/208 test; `git diff --check` sạch.

**Ghi chú**
- Kiểm thử trình duyệt tự động vẫn bị chặn bởi quyền macOS (`EPERM` trên `DevToolsActivePort`); dev server đang chạy tại `http://localhost:5173/` để kiểm tra trực quan trước khi đánh dấu PR ready-for-review.

## 2026-12-06 — Sửa lỗi thanh điều hướng đè lên nội dung trang Đội ngũ

**Mục tiêu:** Cô lập vùng cuộn của trang **Đội ngũ** vào `#main-content` để `.topbar` luôn cố định phía trên và không che khuất nội dung khi cuộn.

**Đã làm**
- Xác định nguyên nhân gốc: `.topbar` dùng `position: sticky; top: 8px; z-index: 20` trong khi `.app-shell` và `.main-content` cuộn theo `window`, khiến nội dung trang **Đội ngũ** trôi qua phía dưới `.topbar` khi cuộn.
- Phạm vi hóa bằng `.app-shell:has(.team-page)` (`height: 100dvh; overflow: hidden; display: flex; flex-direction: column;`) và `.main-content:has(.team-page)` (`flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; scroll-padding-top: 16px;`) trong `frontend/src/styles/team.css` — giữ nguyên layout của các trang khác.
- Cập nhật `frontend/src/App.tsx` để đặt lại `mainRef.current?.scrollTo({ top: 0, behavior: "instant" })` khi chuyển trang.

**Kết quả:** Nhánh `feat/team-brand-experience`; `npx tsc --noEmit`, `npm run build`, `node --test` (208/208) và `git diff --check` đều đạt.

**Ghi chú**
- Kiểm thử trình duyệt tự động vẫn bị chặn bởi quyền macOS (`EPERM` trên `DevToolsActivePort`); dev server đang chạy tại `http://localhost:5173/` để kiểm tra trực quan.

## 2026-12-06 — Tinh chỉnh nội dung tiêu đề và eyebrow trang Đội ngũ

**Mục tiêu:** Loại bỏ các eyebrow thừa ở Hero và phần Đội ngũ, đồng thời cập nhật tiêu đề và mô tả phần Đội ngũ theo nội dung đã duyệt.

**Đã làm**
- Gỡ bỏ `HUMAN BY DESIGN — STUDYFLOW AI` trong `frontend/src/features/team/TeamHero.tsx`, CSS `.team-hero-eyebrow` trong `frontend/src/styles/team.css` và animation `[data-hero-eyebrow]` trong `frontend/src/features/team/useTeamAnimations.ts`.
- Gỡ bỏ eyebrow `THE PEOPLE`, cập nhật tiêu đề thành `Gặp gỡ đội ngũ StudyFlow AI.` và mô tả thành `Từ thiết kế, kỹ thuật đến kiểm thử, mỗi thành viên mang đến một thế mạnh riêng để cùng xây dựng trải nghiệm học tập tốt hơn cho sinh viên.` trong `frontend/src/pages/Team.tsx`.

**Kết quả:** Nhánh `feat/team-brand-experience`; `npx tsc --noEmit`, `npm run build`, `node --test src/features/team/teamData.test.ts` (5/5) và `git diff --check` đều đạt.

## 2026-12-06 — Đổi bảng màu Midnight Teal & Sửa hệ thống nhận diện ảnh chân dung

**Mục tiêu:** Chuyển bảng màu riêng của trang **Đội ngũ** sang **Midnight Teal × Warm Ivory × Editorial Technology** (giữ nguyên màu tím toàn cục của ứng dụng) và xử lý triệt để cảnh báo Vite khi import ảnh trong `public/team/`.

**Đã làm**
- Chạy `ui-ux-pro-max` (`--domain color`) và thiết lập hệ token riêng trong `.team-page` (`frontend/src/styles/team.css`) cho cả Light mode (`#102A2A`, `#236B63`, `#A8D5C8`, `#F7F5EE`, `#C5A572`, `#E3EBE4`) và Dark mode (`#101E1C`, `#192D29`, `#F0F4EF`, `#B2C7BE`, `#8CC9B5`, `#C5A572`).
- Đổi màu toàn bộ tác phẩm *The Knowledge Ribbon* và các minh họa SVG trong `frontend/src/features/team/TeamHero.tsx` và `frontend/src/pages/Team.tsx` sang Deep Emerald, Soft Mint, Warm Ivory và Champagne.
- Thay `import.meta.glob("/public/team/*.webp")` bằng Vite plugin `teamPortraitsPlugin()` trong `frontend/vite.config.ts` (virtual module `virtual:team-portraits`, type declaration tại `frontend/src/team-portraits.d.ts`), tự động quét `public/team/*.webp`, theo dõi thêm/sửa/xóa file trong dev mode với `?v=<mtimeMs>` để tránh cache, và trả về URL `/team/<slug>.webp` sạch trong production build.
- Cập nhật `frontend/src/features/team/TeamMemberCard.tsx` để reset trạng thái lỗi ảnh khi URL chân dung thay đổi.

**Kết quả:** Nhánh `feat/team-brand-experience` (commits `7aad41a`, `fix(team): automate public portrait discovery without Vite warnings`); `npx tsc --noEmit`, `npm run build` (không còn cảnh báo `/public/`), `node --test src/features/team/teamData.test.ts` (6/6) và `git diff --check` đều đạt.

**Ghi chú**
- Kiểm thử trình duyệt tự động vẫn bị chặn bởi quyền macOS (`EPERM` trên `DevToolsActivePort`); dev server đang chạy tại `http://localhost:5173/` để kiểm tra trực quan.

## 2026-12-06 — Đồng bộ trang Giới thiệu theo Design System chung (V4.0)

**Mục tiêu:** Chuyển trang `Team` từ landing page độc lập thành trang **Giới thiệu** tích hợp đồng bộ với 3 trang hiện có của StudyFlow AI.

**Đã làm**
- Đổi nhãn hiển thị từ `Đội ngũ` sang `Giới thiệu` trong `frontend/src/App.tsx` (giữ nguyên mã định danh nội bộ `Team` và `studyflow_page=Team`), thêm `Team` vào `pageInfo` để dùng chung `.page-heading` và `mainHeadingRef`.
- Thêm ánh xạ màu **Warm Peach & Amber** (`--pastel-peach`, `#92400e`, `#78350f`) cho `.nav-item[data-page="Team"]` và `.app-shell[data-page="Team"]` trong `frontend/src/styles/pastel.css`.
- Gỡ bỏ `TeamHero.tsx`, `ProductJourney.tsx`, `useTeamAnimations.ts` và phần Closing section; tái cấu trúc `frontend/src/pages/Team.tsx`, `frontend/src/features/team/TeamMemberCard.tsx` và `frontend/src/styles/team.css` bằng `Card`, `Button` và token dùng chung theo thứ tự: Thông số dự án → Đội ngũ phát triển → Về StudyFlow AI → Khám phá ứng dụng (`Trang chủ`, `Lập kế hoạch`, `Học tập` với cả 2 mục con) → Công nghệ sử dụng (dùng icon `lucide-react` theo `DESIGN.md`).
- Rút gọn bio của 6 thành viên trong `frontend/src/features/team/teamData.ts` và giữ nguyên hệ thống nhận diện ảnh chân dung `virtual:team-portraits`.

**Kết quả:** `npx tsc --noEmit`, `npm run build` và `node --test` (208/208 test) đều đạt; chưa commit/push để chờ kiểm tra trực quan tại `http://localhost:5173/`.

## 2026-12-06 — Tinh chỉnh bố cục Values 2×2 và Marquee 1 hàng

**Mục tiêu:** Khắc phục khoảng trống dưới tiêu đề phần Values & Engineering và chuyển Technology Marquee thành 1 hàng liên tục không có nút Tạm dừng.

**Đã làm**
- Chuyển phần **Values & Engineering** (`frontend/src/pages/Team.tsx`, `frontend/src/styles/team.css`) từ bố cục 2 cột sang lưới **2×2** cân đối dưới tiêu đề (1 cột trên mobile).
- Cập nhật `frontend/src/features/team/TechMarquee.tsx` thành **1 hàng liên tục** chạy từ phải sang trái (`teamMarqueeLeft`), bỏ nút `Tạm dừng`, hỗ trợ tạm dừng khi hover/tap/Enter/Space và bố cục tĩnh khi bật `prefers-reduced-motion`.
- Sử dụng icon `lucide-react` riêng cho từng công nghệ (`Atom`, `FileCode2`, `Zap`, `Sparkles`, `Server`, `Database`, `BrainCircuit`, `GitBranch`) để tuân thủ quy định `icon chỉ dùng lucide-react` trong `frontend/DESIGN.md`.

**Kết quả:** `npx tsc --noEmit`, `npm run build` (345ms) và `node --test src/features/team/teamData.test.ts` (6/6) đều đạt; chưa commit/push để chờ kiểm tra trực quan tại `http://localhost:5173/`.

## 2026-12-06 — Gỡ bỏ phần Closing Brand Experience trên trang Giới thiệu

**Mục tiêu:** Loại bỏ hoàn toàn banner kết thúc (`Closing Brand Experience`) và đưa liên kết GitHub dự án về phần giới thiệu dự án.

**Đã làm**
- Xóa toàn bộ phần `08 — CLOSING BRAND EXPERIENCE` và import `ArrowRight` không còn dùng trong `frontend/src/pages/Team.tsx`.
- Chuyển liên kết `Xem mã nguồn trên GitHub` (`REPOSITORY_URL`) sang phần `04 — OUR STORY / MANIFESTO`.

**Kết quả:** `npx tsc --noEmit`, `npm run build` (325ms) và `node --test src/features/team/teamData.test.ts` (6/6) đều đạt; chưa commit/push để chờ kiểm tra trực quan tại `http://localhost:5173/`.

## 2026-12-06 — Tích hợp 15 logo SVG công nghệ vào Technology Marquee

**Mục tiêu:** Hiển thị đầy đủ 15 logo SVG thương hiệu trong `frontend/public/tech/` trên một hàng marquee liên tục, mượt và không có cảnh báo Vite.

**Đã làm**
- Cập nhật `PROJECT_TECHNOLOGY_ITEMS` trong `frontend/src/features/team/teamData.ts` với đủ 15 công nghệ theo đúng thứ tự và đường dẫn `/tech/<slug>.svg` (phục vụ qua `import.meta.env.BASE_URL`, không import từ `/public/`).
- Cập nhật `frontend/src/features/team/TechMarquee.tsx` dùng thẻ `<img alt="" loading="lazy">` với `ResizeObserver` đo chiều rộng thực tế của một nhóm chip để tính `--marquee-distance` và `--marquee-duration` (~40 px/s).
- Tinh chỉnh `.team-tech-chip` (`height: 46px`, `padding: 0 16px`, `border-radius: 10px`) và `.team-tech-logo` (`22px`, `object-fit: contain`) trong `frontend/src/styles/team.css`.

**Kết quả:** `npx tsc --noEmit`, `npm run build` (330ms) và `node --test src/features/team/teamData.test.ts` (6/6) đều đạt; chưa commit/push để chờ kiểm tra trực quan tại `http://localhost:5173/`.

## 2026-12-06 — Chuyển Technology Marquee sang chế độ chạy liên tục (Always-On)

**Mục tiêu:** Đảm bảo thanh công nghệ luôn cuộn ngang liên tục khi mở trang Giới thiệu, không bị tạm dừng bởi tương tác con trỏ hay `prefers-reduced-motion: reduce`.

**Đã làm**
- Gỡ bỏ toàn bộ state `paused`, handler `onClick`/`onKeyDown`, `tabIndex`, `role="region"` và class `is-paused` trong `frontend/src/features/team/TechMarquee.tsx`.
- Gỡ bỏ các rule `:hover`, `:focus-within`, `.is-paused` và bổ sung override cục bộ cho `.team-marquee-track.is-left` (`animation-play-state: running`) dưới `@media (prefers-reduced-motion: reduce)` trong `frontend/src/styles/team.css` (không ảnh hưởng các animation khác của ứng dụng).

**Kết quả:** `npx tsc --noEmit`, `npm run build` (325ms) và `node --test src/features/team/teamData.test.ts` (6/6) đều đạt; chưa commit/push để chờ kiểm tra trực quan tại `http://localhost:5173/`.

## 2026-12-08 — Gỡ bỏ phần Values & Engineering trên trang Giới thiệu

**Mục tiêu:** Loại bỏ hoàn toàn phần `VALUES & ENGINEERING` khỏi trang Giới thiệu, giữ chuyển tiếp tự nhiên từ `Product Experience` sang `Technology Stack`.

**Đã làm**
- Xóa phần `06 — VALUES AND ENGINEERING`, `ValueIcon` và các import không còn dùng trong `frontend/src/pages/Team.tsx`.
- Xóa `TEAM_VALUES` trong `frontend/src/features/team/teamData.ts` và các selector `.team-values-grid`, `.team-value-row`, `.team-value-icon`, `.team-value-title`, `.team-value-desc` trong `frontend/src/styles/team.css`.

**Kết quả:** `npx tsc --noEmit`, `npm run build` (325ms) và `node --test src/features/team/teamData.test.ts` (6/6) đều đạt; chưa commit/push để chờ kiểm tra trực quan tại `http://localhost:5173/`.
