export type TeamMember = {
  id: string
  name: string
  initials: string
  role: string
  isLeader?: boolean
  githubUrl: string
  githubHandle: string
  bio: string
  skills: string[]
  portraitPath?: string
}

export const TEAM_MEMBERS: TeamMember[] = [
  {
    id: "chau-hoa-phat",
    name: "Châu Hòa Phát",
    initials: "HP",
    role: "Team Leader · Backend & AI Engineer",
    isLeader: true,
    githubUrl: "https://github.com/chp0703",
    githubHandle: "chp0703",
    bio: "Định hướng phát triển sản phẩm, xây dựng kiến trúc hệ thống và kết nối các thành phần Backend, AI và cơ sở dữ liệu. Điều phối quá trình phát triển, tích hợp và kiểm chứng chất lượng StudyFlow AI.",
    skills: ["Leadership", "Architecture", "Backend", "AI"],
    portraitPath: "/team/chau-hoa-phat.webp",
  },
  {
    id: "nguyen-tran-minh-khang",
    name: "Nguyễn Trần Minh Khang",
    initials: "MK",
    role: "Frontend Developer · UI/UX · QA Engineer",
    githubUrl: "https://github.com/kentlatoi",
    githubHandle: "kentlatoi",
    bio: "Phát triển và hoàn thiện trải nghiệm giao diện trên cả ba tính năng cốt lõi của StudyFlow AI. Tham gia xây dựng hệ thống thông báo, cài đặt cá nhân, quản lý công việc và giao diện nhận diện thương hiệu; đồng thời thực hiện kiểm thử chức năng, kiểm thử tích hợp và đánh giá trải nghiệm người dùng nhằm nâng cao chất lượng sản phẩm.",
    skills: [
      "Frontend",
      "UI/UX",
      "Notifications",
      "Settings",
      "Quality Assurance",
    ],
    portraitPath: "/team/nguyen-tran-minh-khang.webp",
  },
  {
    id: "huynh-nguyen-the-hien",
    name: "Huỳnh Nguyễn Thế Hiển",
    initials: "TH",
    role: "Backend & AI Engineer",
    githubUrl: "https://github.com/AIVIETNAM-AIO-TheHien",
    githubHandle: "AIVIETNAM-AIO-TheHien",
    bio: "Phát triển các thành phần xử lý trí tuệ nhân tạo, sinh câu hỏi đánh giá, đề xuất ôn tập và lập chỉ mục tài liệu. Góp phần xây dựng nền tảng AI có căn cứ, giúp kết quả học tập gắn liền với dữ liệu và nguồn tài liệu.",
    skills: ["Backend", "AI Integration", "RAG", "Assessment"],
    portraitPath: "/team/huynh-nguyen-the-hien.webp",
  },
  {
    id: "nguyen-ngoc-thanh-huong",
    name: "Nguyễn Ngọc Thanh Hương",
    initials: "NH",
    role: "Full-stack Developer",
    githubUrl: "https://github.com/thanhhuong107",
    githubHandle: "thanhhuong107",
    bio: "Tham gia phát triển xuyên suốt từ giao diện người dùng đến logic xử lý phía máy chủ. Kết nối các thành phần của hệ thống, hoàn thiện trải nghiệm lập kế hoạch và góp phần bảo đảm tính nhất quán trong các luồng nghiệp vụ.",
    skills: ["Frontend", "Backend", "Integration"],
    portraitPath: "/team/nguyen-ngoc-thanh-huong.webp",
  },
  {
    id: "pham-hung-khoi",
    name: "Phạm Hùng Khôi",
    initials: "HK",
    role: "Full-stack Developer",
    githubUrl: "https://github.com/phkhoiit-1508",
    githubHandle: "phkhoiit-1508",
    bio: "Tham gia xây dựng nền tảng giao diện, cấu trúc ứng dụng và các thành phần xử lý nghiệp vụ. Phối hợp phát triển Backend và Frontend để mang đến trải nghiệm học tập thống nhất, trực quan và ổn định.",
    skills: ["Frontend", "Backend", "System Integration"],
    portraitPath: "/team/pham-hung-khoi.webp",
  },
  {
    id: "dang-minh-hung",
    name: "Đặng Minh Hùng",
    initials: "MH",
    role: "Backend & AI Engineer",
    githubUrl: "https://github.com/dmh612",
    githubHandle: "dmh612",
    bio: "Phát triển các luồng tiếp nhận và xử lý tài liệu, truy xuất dữ liệu học tập, tích hợp AI và kết nối giữa các tính năng. Tham gia hoàn thiện quy trình triển khai để bảo đảm ứng dụng vận hành ổn định.",
    skills: ["Backend", "AI", "Document Processing", "Deployment"],
    portraitPath: "/team/dang-minh-hung.webp",
  },
]

export const BRAND_NUMBERS = [
  { value: "06", numericValue: 6, label: "Thành viên" },
  { value: "03", numericValue: 3, label: "Tính năng cốt lõi" },
  { value: "01", numericValue: 1, label: "Tầm nhìn chung" },
] as const

export const PRODUCT_PILLARS = [
  {
    step: "01 — PLAN",
    title: "Intelligent Academic Planner",
    description:
      "Biến công việc, deadline và thời gian rảnh thành kế hoạch học tập có tổ chức.",
    ctaLabel: "Mở Lập kế hoạch",
    target: "planner" as const,
  },
  {
    step: "02 — ASSESS",
    title: "Learning Assessment & Adaptive Revision",
    description:
      "Đánh giá kiến thức, nhận diện điểm cần cải thiện và đề xuất hướng ôn tập phù hợp.",
    ctaLabel: "Mở Đánh giá kiến thức",
    target: "assessment" as const,
  },
  {
    step: "03 — LEARN",
    title: "Daily AI Learning",
    description:
      "Học cùng AI dựa trên tài liệu, nguồn tham chiếu và gợi ý theo từng bước.",
    ctaLabel: "Mở Học cùng AI",
    target: "learning" as const,
  },
] as const

export const TEAM_VALUES = [
  {
    key: "human-centered",
    title: "Human-centered",
    description:
      "Công nghệ phục vụ người học, không thay thế quyền quyết định của người học.",
  },
  {
    key: "trustworthy-ai",
    title: "Trustworthy AI",
    description:
      "Ưu tiên nguồn tài liệu, khả năng kiểm chứng và sự minh bạch trong kết quả.",
  },
  {
    key: "engineering-care",
    title: "Engineering with Care",
    description:
      "Chú trọng kiến trúc, chất lượng mã nguồn, tính ổn định và trải nghiệm sử dụng.",
  },
  {
    key: "continuous-improvement",
    title: "Continuous Improvement",
    description:
      "Không ngừng học hỏi, kiểm thử và cải tiến từ phản hồi thực tế.",
  },
] as const

export const PROJECT_TECHNOLOGIES = [
  "React",
  "TypeScript",
  "Vite",
  "GSAP",
  "FastAPI",
  "Supabase",
  "PostgreSQL",
  "DeepSeek",
  "GitHub Actions",
] as const

export const REPOSITORY_URL = "https://github.com/chp0703/StudyFlow-AI"
