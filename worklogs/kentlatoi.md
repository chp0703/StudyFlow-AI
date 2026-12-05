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


## 2026-12-05 — Email reminder M1: contract và database preferences

**Mục tiêu:** Mở rộng trạng thái notification hiện có để lưu lựa chọn email reminder độc lập, mặc định opt-in và đồng bộ an toàn với dữ liệu cũ.

**Đã làm**
- Mở rộng `NotificationPreferences` trong `contracts/schemas/f1.schema.json` với nhóm email riêng: bật/tắt, nhắc trước 24 giờ và trước 1 giờ; cập nhật OpenAPI notification-state.
- Cập nhật migration contract được sinh tự động và thêm migration tiến lên để giữ tương thích database đã áp dụng contract cũ, cập nhật default và backfill trạng thái người dùng hiện có.
- Bổ sung pgTAP và backend route tests cho mặc định opt-in, lưu ngưỡng email và từ chối field lạ.

**Kết quả:** Nhánh `feat/email-deadline-reminders`; commit `feat(notifications): persist email reminder preferences`. Chưa chạy được local tests trong môi trường thực thi hiện tại; sẽ xác minh qua CI trước khi kết luận milestone.

**Ghi chú**
- Commit này chỉ lưu preferences; chưa gửi email, chưa tích hợp provider hoặc background scheduler.
- Ponytail, RTK và Graphify chưa cài trong môi trường; môi trường không có outbound network để cài đặt. Đã đọc hướng dẫn chính thức và giữ thay đổi theo quy tắc tối giản, kiểm thử và tìm kiếm có mục tiêu.


## 2026-12-05 — Email reminder M1: frontend preferences và Settings

**Mục tiêu:** Cho người dùng cấu hình email reminder độc lập trong Settings và đồng bộ lựa chọn với Notification State API.

**Đã làm**
- Mở rộng `NotificationPreferences`, API DTO, localStorage migration và mapper đồng bộ server cho ba tùy chọn email; mặc định tắt email reminder.
- Thêm nhóm cài đặt email deadline 24 giờ/1 giờ trong `SettingsModal`; hiển thị email tài khoản, chỉ cho bật khi API mode và email đã xác minh.
- Bổ sung kiểm thử round-trip preferences email qua API shape.

**Kết quả:** Nhánh `feat/email-deadline-reminders`; đã kiểm tra diff tĩnh và định dạng whitespace. Chưa chạy TypeScript, Node tests hoặc Vite build do môi trường không có checkout/dependencies.

**Ghi chú**
- Giao diện chỉ lưu preferences; chưa có provider gửi email hoặc background scheduler.


## 2026-12-05 — Email reminder M1: contract documentation and Settings feedback

**Mục tiêu:** Đồng bộ tài liệu contract và bảo đảm người dùng nhận phản hồi khi đổi tùy chọn email.

**Đã làm**
- Giữ phiên bản extension notifications `1.0.0` theo invariant trong `contracts/check_contract.py`; mô tả phần email opt-in trong `contracts/README.md`.
- Dùng chung phản hồi lưu tùy chọn trong `SettingsModal` cho các công tắc email.

**Kết quả:** Nhánh `feat/email-deadline-reminders`; commit `docs(notifications): document email reminder preferences`.

**Ghi chú**
- Chưa chạy contract checker hoặc frontend tests tại môi trường này.

### Email Deadline Reminder Implementation (M2–M5)
- **M2 (`ee8ccb8`)**: Added deterministic Vietnamese HTML & plain-text email templates (`backend/app/notifications/templates.py`) and SMTP/Resend delivery providers (`backend/app/notifications/email_service.py`) with HTML escaping, `Asia/Ho_Chi_Minh` formatting, and `Idempotency-Key` support (`7/7` unit tests passed).
- **M3 (`3402671`)**: Added server-side deadline reminder eligibility evaluator (`backend/app/notifications/scheduler.py`) and periodic background worker (`backend/app/notifications/worker.py`) handling `DATE`/`DATETIME` deadlines, coalescing 24h/1h thresholds, and excluding completed/cancelled/unverified/disabled tasks (`4/4` unit tests passed).
- **M4 (`f948a8c`)**: Added `supabase/migrations/202612050004_email_delivery_tracking.sql` (`email_reminder_deliveries` with `reminder_key` uniqueness and RLS enabled) and `backend/app/notifications/delivery_store.py` for atomic claim, bounded retries with exponential backoff, and ambiguous response deduplication (`3/3` unit tests passed).
- **M5**: Verified `contracts/check_contract.py` (PASS), `generate_contract_schema_migration.py --check` (up to date), `backend/tests/unit` (`306/306` OK), frontend `tsc --noEmit`, `vite build`, and `node --test` (`200/200` OK).

### Email Deadline Reminder Corrective Fixes (FIX-01–FIX-05)
- **FIX-01 (`fd38ac7`)**: Moved `email_reminder_deliveries` to `app_private` with composite FK `(user_id, task_id)` -> `app_private.academic_tasks(user_id, task_id)`, `FORCE ROW LEVEL SECURITY`, `REVOKE ALL` from `public`/`anon`/`authenticated`, `service_role` grant, and pgTAP `supabase/tests/30_email_delivery_tracking.sql`.
- **FIX-02 (`03b6283`)**: Implemented `PostgresReminderStore` in `backend/app/notifications/delivery_store.py` with atomic `INSERT ... ON CONFLICT DO UPDATE` claim, bounded retries, backoff, and `AMBIGUOUS` deduplication; installed `psycopg[binary]` in `.venv`.
- **FIX-03 (`39045ad`)**: Wired `EmailReminderWorker` into FastAPI `lifespan` in `backend/app/main.py` and added `EMAIL_REMINDERS_ENABLED` (default `false`) + SMTP/Resend settings in `backend/app/core/config.py`.
- **FIX-04 (`549f34b`)**: Aligned `DATE` deadline resolution to next-day midnight in `Asia/Ho_Chi_Minh` and updated Vietnamese template formatting.
- **FIX-05**: Verified `contracts/check_contract.py` (PASS), `generate_contract_schema_migration.py --check` (up to date), `backend/tests/unit` (`306/306` OK), frontend `tsc --noEmit`, `vite build`, and `node --test` (`200/200` OK).

### Email Deadline Reminder Corrective Round 2 (BUG-01–BUG-05)
- **BUG-01 (`e1ff3a1`)**: Corrected `app_private.user_notification_states` → `app_private.notification_states` in `backend/app/notifications/delivery_store.py`.
- **BUG-02 (`33c3e09`)**: Pinned `psycopg[binary]==3.3.9` in `backend/requirements.txt`.
- **BUG-03 / BUG-04 / BUG-05 (`d5340fa`)**: Added pre-send `is_still_eligible` revalidation + `cancel_delivery` in `worker.py`/`delivery_store.py`, excluded already-processed/exhausted deliveries from `list_eligible_tasks` to prevent batch starvation, and added 5-minute stale `CLAIMED` recovery (`308/308` backend unit tests OK, `200/200` frontend tests OK).

### Email Deadline Reminder Final Integration Gate (FIX-A–FIX-D)
- **FIX-A (`562a310`)**: Fixed `pg_temp.prefs` dollar-quote delimiters (`$` → `$$`) in `supabase/tests/29_notification_state.sql`.
- **FIX-B / FIX-C / FIX-D (`4e5a7df`)**: Deduplicated by reminder identity (`threshold` + `canonical_deadline`) instead of task, added `revalidate_reminder()` with fresh DB data before sending, and removed automatic stale `CLAIMED` reclamation to prevent duplicate SMTP sends (`309/309` backend unit tests OK, `200/200` frontend tests OK).

### Email Deadline Reminder Live Runtime Acceptance
- Applied pending migrations (`202612050001`–`202612050004`) to local Supabase (`127.0.0.1:54322`) via `supabase migration up --local` without resetting the database.
- Ran `supabase test db supabase/tests/30_email_delivery_tracking.sql`: **6/6 PASS** (table placement, `reminder_key` uniqueness, RLS + `FORCE ROW LEVEL SECURITY`, `anon`/`authenticated` denial, `service_role` grant).
- Added and ran `backend/tests/integration/test_email_reminder_e2e.py` against real PostgreSQL 15.20 and live Mailpit (`axllent/mailpit` on `127.0.0.1:11025`/`18025`): **1/1 PASS** (verified 24h email arrival, worker restart with 0 duplicates, 1h email arrival with 2 concurrent workers sending exactly 1 email, and 2 `SENT` rows in `app_private.email_reminder_deliveries`).

### Email Deadline Reminder Final Acceptance & Test Hardening
- **`812ad44`**: Hardened `backend/tests/integration/test_email_reminder_e2e.py` to require explicit `TEST_DATABASE_URL`, `TEST_SMTP_HOST`, `TEST_SMTP_PORT`, and `TEST_MAILPIT_API`, removed in-test migration execution, and added opt-out / `COMPLETED` task exclusion tests.
- **`ea20617`**: Added `docs/deployment/email-reminders.md` documenting environment variables, local Mailpit verification, and always-on worker hosting requirements.
- Verified `contracts/check_contract.py` (PASS), `generate_contract_schema_migration.py --check` (up to date), `backend/tests/unit` (`309/309` OK), frontend `tsc --noEmit`, `vite build`, and `node --test` (`200/200` OK).

### Email Deadline Reminder Release Gate (P0-01, P1-01)
- **`c266314`**: Configured `studyflow-ci-mailpit` (`axllent/mailpit:latest`) and explicit `TEST_DATABASE_URL`/`TEST_SMTP_HOST`/`TEST_SMTP_PORT`/`TEST_MAILPIT_API` in `.github/workflows/database-tests.yml` so `test_email_reminder_e2e.py` runs mandatorily in CI.
- **`0b9ca1b`**: Added deadline rescheduling E2E verification to `backend/tests/integration/test_email_reminder_e2e.py` and clarified isolated Supabase/Mailpit setup in `docs/deployment/email-reminders.md`.
- Fixed `test_reschedule_opt_out_and_completed_exclusion` (`remaining_minutes = 0` for `COMPLETED` + fresh unsent deadlines for opt-out/completion): **2/2** live PostgreSQL + Mailpit E2E tests PASS.
- **Automatic FastAPI Lifespan Worker Acceptance**: Started real `uvicorn backend.app.main:create_app --factory` with `EMAIL_REMINDERS_ENABLED=true` against local PostgreSQL + Mailpit (`127.0.0.1:11025`/`18025`), verified automatic 24h email delivery (`[StudyFlow AI] Deadline ngày mai: Lifespan Worker E2E Task`), restarted the `uvicorn` process, and confirmed `1` Mailpit message and `[('24h', 'SENT', 1)]` in `app_private.email_reminder_deliveries` (0 duplicates).
- **BUG-UI-01**: Fixed `.settings-shell` (`grid-template-rows: minmax(0, 1fr)`, explicit `height`) and `.settings-content` (`overflow: hidden`) in `frontend/src/styles/settings.css` so `.settings-panel` scrolls vertically on desktop and mobile (`tsc --noEmit`, `vite build`, `200/200` frontend tests PASS).
- **BUG-FUNC-01**: Diagnosed `GET/PUT /v1/notification-state` returning `422 INVALID_PARAMETER` on upgraded local DBs (`GetNotificationStateArguments` and `NotificationStateData` were missing from `app_private.contract_defs()`). Added forward migration `supabase/migrations/202612050005_notification_state_contract_defs.sql` and verified `GET` → `PUT` (`200 COMMITTED`) → `GET` persists `email: {'enabled': True, 'deadline_1h': False, 'deadline_24h': True}`.
- Added forward migration `supabase/migrations/202612050006_exact_notification_contract_defs.sql` with exact `GetNotificationStateArguments`, `NotificationStateData`, `NotificationPreferences`, `NotificationScheduleUpdate`, and `NotificationSnooze` definitions from `contracts/schemas/f1.schema.json`: `supabase test db` passed `29_notification_state.sql` (`18/18`) and `30_email_delivery_tracking.sql` (`6/6`).

## 2026-12-05 — M6 confirmed task contract and database lifecycle

**Mục tiêu:** Bổ sung contract và RPC an toàn để sửa task đã xác nhận và chuyển trạng thái tường minh.

**Đã làm**
- Thêm `UpdateTaskArguments/Result`, OpenAPI `PATCH /v1/tasks/{task_id}`, contract service và migration contract tiến lên.
- Thêm `app_api.update_task` với attestation, ownership/RLS, expected version, idempotency, workload preservation, terminal cancellation, schedule revision và stale proposal handling.
- Thêm pgTAP `31_task_management.sql` và cập nhật RPC boundary allowlist.

**Kết quả:** PR #97, nhánh `feat/email-deadline-reminders`; contract checker PASS, generated migration check PASS, task pgTAP 11/11 PASS, RPC boundary 80/80 PASS.

**Ghi chú**
- Clean replay trên database tạm và toàn bộ pgTAP sẽ được ghi ở M11; không dùng `supabase db reset` theo ràng buộc an toàn.

## 2026-12-05 — M7 authenticated academic task management API

**Mục tiêu:** Cung cấp PATCH task xác định qua FastAPI, giữ JWT, attestation, idempotency và optimistic concurrency.

**Đã làm**
- Thêm `PATCH /v1/tasks/{task_id}` vào API adapter với validation, fingerprint và typed result.
- Thêm acceptance tests cho signing, version, unknown fields và real-Supabase flow cho edit, isolation, stale version, completion và reopen.

**Kết quả:** PR #97, nhánh `feat/email-deadline-reminders`; FastAPI contract 49/49 PASS, real PostgreSQL HTTP integration 1/1 PASS.

## 2026-12-05 — M8 frontend task management

**Mục tiêu:** Cho phép người dùng sửa và quản lý vòng đời task đã xác nhận từ Planner.

**Đã làm**
- Thêm Edit Task Modal có dữ liệu sẵn, deadline DATE/DATETIME theo múi giờ Việt Nam, validation, trạng thái lưu và giữ dữ liệu khi API lỗi.
- Thêm lọc/nhãn TODO, IN_PROGRESS, COMPLETED và điều khiển bắt đầu, hoàn thành, mở lại; chặn gửi trạng thái lặp.
- Gọi PATCH task thật với expected version rồi tải lại dữ liệu chuẩn từ server; giữ demo mode hoạt động.

**Kết quả:** TypeScript PASS, frontend tests 201/201 PASS, production build PASS; browser smoke desktop và mobile PASS.

## 2026-12-05 — M9 scheduling consistency during task updates

**Mục tiêu:** Giữ lịch đã duyệt nguyên vẹn và phát hiện xung đột khi task thay đổi.

**Đã làm**
- Chứng minh thay đổi liên quan lịch làm tăng schedule revision và chuyển proposal đang chờ sang STALE.
- Chứng minh block đã duyệt không bị di chuyển/xóa và được trả về trong `schedule_conflicts` khi nằm ngoài cửa sổ task mới.
- Thêm race test qua API thật: hai bản cập nhật cùng version chỉ một bản commit, bản còn lại nhận `STALE_ENTITY_VERSION`.

**Kết quả:** task-management pgTAP 14/14 PASS; authenticated real-PostgreSQL concurrency scenario 1/1 PASS.

## 2026-12-05 — M10 email reminders across task lifecycle changes

**Mục tiêu:** Giữ reminder identity/dedup đúng khi task được sửa và chuyển trạng thái.

**Đã làm**
- Xác minh sửa title/description/priority/color không tạo email mới nếu deadline không đổi.
- Xác minh đổi deadline tạo đúng một reminder mới; opt-out, COMPLETED và CANCELLED không gửi.
- Xác minh task mở lại theo canonical deadline hiện tại chỉ gửi một lần; restart và hai worker đồng thời không gửi trùng.
- Sửa copy 24h thành “Deadline trong 24 giờ tới” và copy 1h mô tả chính xác cửa sổ một giờ trong cả HTML/plain text.

**Kết quả:** reminder unit tests 17/17 PASS; real PostgreSQL + Mailpit lifecycle E2E 2/2 PASS.

## 2026-12-05 — M11 final regression and documentation

**Đã xác minh**
- Contract checker PASS (274 definitions, 10 API paths); generated contract migration up to date.
- Backend unit 309/309 PASS; real PostgreSQL/Mailpit integration 42/42 PASS; concurrency 9/9 PASS.
- Frontend TypeScript PASS, tests 201/201 PASS, production build PASS (còn cảnh báo chunk >500 kB).
- Browser smoke F1 Planner/Edit Task trên desktop/mobile, F2 Assessment và F3 Daily Learning PASS; F3 hiển thị lỗi kết nối đúng lúc backend chưa chạy, sau đó backend đã được khởi động lại cho QA.
- PR #97 vẫn Draft; GitHub checks tại HEAD M10 đều SUCCESS (Supabase Preview SKIPPED theo cấu hình).

**Giới hạn có bằng chứng**
- Full pgTAP trên database phát triển không reset dừng ở ba test legacy do fixture singleton gặp dữ liệu tích lũy (`more than one row returned`). Không reset/xóa dữ liệu theo ràng buộc; các test tập trung mới PASS 14/14 và CI clean replay/full pgTAP PASS.
- Clean replay cục bộ riêng không thực hiện vì không có stack Supabase tạm độc lập; bằng chứng clean replay đến từ GitHub Actions. Upgrade thật đã chạy tiến lên trên local DB hiện hữu và authenticated integration 42/42 PASS.

## 2026-12-05 — BUG-FUNC-03 task PATCH CORS

**Đã làm**
- Thêm `PATCH` vào danh sách method của CORSMiddleware, giữ nguyên origin, headers và response headers được expose.
- Thêm acceptance test cho preflight OPTIONS của task PATCH với Authorization, Content-Type và Idempotency-Key.
- Restart FastAPI bằng `.env.local` và cấu hình loopback Supabase/Mailpit; xác minh trên browser đăng nhập thật: sửa title, hoàn thành và mở lại task đều thành công.

**Kết quả:** CORS tests 3/3 PASS; backend unit 309/309 PASS; API acceptance 82/82 PASS.

## 2026-12-05 — Simplified task lifecycle controls

**Đã làm**
- Gỡ nút “Bắt đầu” và icon không còn dùng khỏi TaskPanel; không thay đổi IN_PROGRESS trong types, API, contract, database, filter hoặc status label.
- Giữ Tìm giờ học, Sửa, Hoàn thành, Xóa và Mở lại; TODO vẫn có thể chuyển thẳng sang COMPLETED.
- Xác minh browser thật không còn “Bắt đầu”, complete/reopen vẫn gọi PATCH thành công và layout tự co lại đúng.

**Kết quả:** TypeScript PASS; frontend tests 201/201 PASS; production build PASS (cảnh báo chunk >500 kB giữ nguyên).
