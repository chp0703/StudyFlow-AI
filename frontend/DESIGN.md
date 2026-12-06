# DESIGN.md — StudyFlow AI

Hướng dẫn thiết kế giao diện. Đọc trước khi sửa UI. Code là nguồn đúng; nếu tài liệu lệch code thì sửa tài liệu.

## 1. Nền tảng chung

**Công nghệ:** React 19, Tailwind v4, font Inter, icon chỉ dùng `lucide-react`, animation bằng `gsap` + `useGSAP`. Mọi chuỗi giao diện viết bằng tiếng Việt.

**Khung ứng dụng** (`App.tsx`, `layout.css`):
- `.topbar` nổi phía trên, gồm logo sáng (`/brand/logo-horizontal-light-transparent.png`), nhãn "Chế độ Demo" (chỉ ở demo), chuông thông báo và nút tài khoản.
- `.sidebar` có thể thu gọn bằng Ctrl+B. Mục **Học tập** có hai mục con: *Đánh giá kiến thức* và *Học cùng AI*. Khi còn đề xuất chưa duyệt, mục **Lập kế hoạch** hiện huy hiệu "Chờ duyệt".
- `.main-content` chứa nội dung trang. Lập kế hoạch và Học tập có `.page-heading` (h1 + mô tả). Trang chủ không có tiêu đề.

**Màu** (`tokens.css`, luôn dùng biến, không viết mã màu thô):

| Vai trò | Biến | Giá trị |
|---|---|---|
| Chính | `--primary` / `--color-primary` | `#5846aa` |
| Nhấn / focus | `--indigo` / `--color-focus` | `#453489` |
| Chữ chính / phụ | `--color-ink` / `--color-muted` | `#27213e` / `#615b74` |
| Viền | `--color-line` | `#e7dff0` |
| Trạng thái | `--color-success*`, `--color-warning*`, `--color-error*`, `--color-info*` | cặp nền + chữ |
| Phụ trợ | `--purple`, `--pink`, `--orange`, `--yellow`, `--teal`, `--pastel-*` | nhãn, thẻ |

- Nền trang dùng `--bg-ambient` (gradient nhạt). Gradient thương hiệu dùng `--gradient-brand`.
- Thẻ có nền `--bg-card` (trắng 94%) và bo `var(--radius-card)` (16px). Nút bo `--sf-radius-button` (10px). Khoảng cách theo bước 8px.

**Thành phần dùng chung:** `ui/Button`, `ui/Card`, `ui/Modal` (dùng `<dialog>` gốc), `DateInput`, `TimeInput`, `MathText`. Class có sẵn: `.button`, `.primary`, `.secondary`, `.icon-button`, `.card`, `.card-heading`. Luôn dùng lại các thành phần và class này trước khi viết cái mới.

**CSS** (`src/styles/`): `index.css` chỉ chứa `@import`, và thứ tự import chính là thứ tự cascade. Mỗi trang có file CSS riêng: `home.css` + `assistant.css` + `history.css` cho trang chủ, `planner.css` cho Lập kế hoạch, `study.css` cho Học tập. Style dùng chung đặt trong `base.css`, `layout.css`, `cards.css`, `overlays.css`. Xóa CSS không còn được dùng.

## 2. Trang chủ (`Assistant`)

- `.home-layout` gồm hai phần: khung chat trợ lý (`.assistant-shell`) và cột `.home-summary`.
- Khung chat gồm `ChatTranscript`, `ChatComposer` và panel lịch sử `ConversationSidebar`. Panel lịch sử tự đóng khi người dùng chọn một cuộc trò chuyện.
- Cột tóm tắt (`HomeSummary`) có ba thẻ `.summary-card`: *Công việc hôm nay* (`summary-blue`), *Deadline 5 ngày tới* (`summary-rose`), *Phiên tập trung* (`summary-purple`, có nút chạy/tạm dừng). Hai thẻ đầu dẫn sang Lập kế hoạch.
- Ba thẻ ẩn khi cuộc trò chuyện đã có tin nhắn.
- Trang vừa khít chiều cao màn hình, không cuộn trang; chỉ khung chat co giãn.
- Đề xuất trong chat chỉ hiện nút xác nhận. Nội dung chat không tự ghi gì.

## 3. Lập kế hoạch (`Planner`)

- `.planner-page` gồm thẻ **Lịch** (`.planner-calendar`) và cột phải `.task-panel-wrap` (`TaskPanel`). Cột phải bật/tắt bằng nút "Công việc" (kèm số đếm).
- Phần đầu thẻ Lịch gồm `PlannerCommandComposer` (textarea tự giãn: Enter gửi, Shift+Enter xuống dòng) và cụm điều khiển: chọn **Tuần/Tháng**, "Đến hiện tại", nút trước/sau, nút "Công việc".
- **Tuần:** trục thời gian có vùng cuộn riêng. Mỗi thứ có dải giờ hiển thị riêng (`CalendarDisplaySettings`); thay đổi này chỉ ảnh hưởng phần nhìn. Bấm vào một mốc giờ sẽ điền `HH:mm` vào composer.
- **Tháng:** lưới thứ Hai–Chủ nhật kèm agenda của ngày đang chọn.
- **Đề xuất:** `ProposalReview` hiện thanh Duyệt/Từ chối. Khối đề xuất có viền nét đứt và chữ "Đề xuất"; khối sắp bị xóa ghi "Sẽ xóa". Khi đề xuất `STALE`, nút Duyệt bị khóa nhưng vẫn từ chối được.
- **Chú thích** `.planner-legend` có hai mục *Đã xác nhận* và *Đề xuất*, kèm gợi ý khi tuần trống.
- **Thông báo** `.planner-notice` được portal ra `body`, có nút đóng và tự ẩn sau 3.5 giây.
- **TaskPanel** có tìm kiếm và lọc trạng thái (*Nháp*, *Đã xác nhận*, *Chưa xếp*), mỗi trạng thái có icon + chữ. Cho phép sửa và hoàn thành công việc.
- Bấm một khối trên lịch mở `CalendarEventDetails`; ở API mode có nút vào Học cùng AI.
- Trang vừa khít màn hình. Bố cục thích ứng theo chiều rộng vùng nội dung bằng container query.

## 4. Học tập (`Study`)

- `.study-hub` có hai panel `.study-area-panel`, chuyển qua submenu ở sidebar. Cả hai luôn được mount và chỉ bị `hidden` để giữ bản nháp và trạng thái.
- **Đánh giá kiến thức:**
  - API mode dùng `AssessmentWorkspace`, gồm chọn tài liệu (`SharedMaterialsPicker`), duyệt câu hỏi nháp (`DraftQuestionReview`), làm bài (`QuizOverview`, `QuizQuestion`), kết quả (`AttemptResultsBreakdown`) và nút quyết định (`DecisionActions`).
  - Demo dùng `DemoQuiz`.
- **Học cùng AI:**
  - API mode dùng `DailyLearningWorkspace`, gồm thư viện tài liệu (`MaterialsCard`), phiên học (`LearningSession`, trích dẫn bằng `CitationChip`) và `SessionSummaryModal`.
  - Demo dùng `DemoLearningWorkspace`.
- Hai tab dùng chung thư viện tài liệu.
- Công thức toán hiển thị qua `MathText`.

## 5. Đội ngũ (`Team`)

Trang giới thiệu dự án, phải tuân theo đúng token và thành phần ở mục 1, không dùng bảng màu hay nút riêng.

- Có `.page-heading` (h1 + mô tả) như Lập kế hoạch và Học tập. Không dùng hero nền tối hay dải đóng trang tối màu.
- Mỗi section là một `Card` trên nền `--bg-ambient`. Tiêu đề section dùng `.card-heading`.
- Thứ tự section: số liệu thương hiệu (hàng thẻ nhỏ giống `.summary-card`), thành viên (lưới `Card`: ảnh chân dung, tên, vai trò, kỹ năng, link GitHub), câu chuyện và giá trị, hành trình sản phẩm (ba thẻ dẫn sang Trang chủ, Lập kế hoạch, Học tập), công nghệ (hàng nhãn `--pastel-*`).
- Nút (gồm "Bắt đầu" và link GitHub) dùng `Button` với `.primary` / `.secondary`. Không dùng biến `--team-*`, `.team-btn*` hay họa tiết SVG trang trí.
- Chuyển động dùng hiệu ứng trượt thẻ chung ở mục 6, không có hệ animation riêng.
- Nội dung (`teamData.ts`) và ảnh chân dung giữ nguyên; ảnh có `alt` là tên thành viên.

## 6. Chuyển động

- Mỗi lần đổi trang, các `.card` và `.assistant-shell` đang hiện trượt lên (48px, 0.5s, lệch 0.08s, `clearProps`).
- Sidebar, tin nhắn chat, panel Planner và màn kết quả quiz có hiệu ứng riêng.
- Chỉ animate `transform` và `opacity`. Không tự viết `useEffect` + `gsap`.
- Hiệu ứng có chuyển động lớn phải tôn trọng `prefers-reduced-motion`.

## 7. Khả năng tiếp cận (bắt buộc)

- Dùng HTML ngữ nghĩa và đảm bảo mọi thao tác dùng được bằng bàn phím. Giữ `:focus-visible`, skip link, khôi phục focus khi đóng modal, phím Escape, cùng `aria-label`, `aria-current`, `aria-pressed`, `aria-expanded`.
- Khi đổi trang, chuyển focus về tiêu đề trang.
- Không chỉ dựa vào màu để biểu thị trạng thái; luôn kèm icon hoặc chữ.
- Vùng bấm tối thiểu 44px. Ngoại lệ duy nhất là nút chuyển tuần (32px).
- Giữ các breakpoint 1250 / 800 / 480px, hỗ trợ `forced-colors` và `prefers-reduced-motion` (trong `overrides.css`).

## 8. Nội dung hiển thị

- Ở chế độ demo, dữ liệu phải ghi rõ là minh họa.
- Không tuyên bố đã tải lên, đã trích xuất hay có AI thật. Tệp đính kèm chỉ hiện tên.
- Mọi thao tác ghi đều phải qua nút xác nhận của người dùng.

## 9. Trước khi mở PR

`npm run format && npm run build && npx tsc --noEmit`, sau đó kiểm tra giao diện trên trình duyệt ở cả ba breakpoint.
