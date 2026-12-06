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
    bio: "Định hướng sản phẩm, thiết kế kiến trúc hệ thống, phát triển Backend và AI, đồng thời điều phối quá trình tích hợp của nhóm.",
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
    bio: "Phát triển giao diện ba tính năng cốt lõi, thông báo, cài đặt và quản lý công việc; phụ trách UI/UX, kiểm thử chức năng và tích hợp.",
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
    bio: "Phát triển Backend và AI, tập trung vào sinh câu hỏi, đánh giá kiến thức, đề xuất ôn tập và truy xuất tài liệu.",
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
    bio: "Phát triển Frontend và Backend, tích hợp các thành phần hệ thống và hoàn thiện các luồng nghiệp vụ học tập.",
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
    bio: "Phát triển Frontend và Backend, xây dựng cấu trúc giao diện, xử lý nghiệp vụ và tích hợp hệ thống.",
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
    bio: "Phát triển Backend và AI, xử lý tài liệu, truy xuất dữ liệu học tập và hỗ trợ tích hợp, triển khai hệ thống.",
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

export type TechnologyItem = {
  name: string
  logoFile: string
}

export const PROJECT_TECHNOLOGY_ITEMS: TechnologyItem[] = [
  { name: "React", logoFile: "react.svg" },
  { name: "TypeScript", logoFile: "typescript.svg" },
  { name: "Vite", logoFile: "vite.svg" },
  { name: "Tailwind CSS", logoFile: "tailwindcss.svg" },
  { name: "GSAP", logoFile: "gsap.svg" },
  { name: "Node.js", logoFile: "nodedotjs.svg" },
  { name: "Python", logoFile: "python.svg" },
  { name: "FastAPI", logoFile: "fastapi.svg" },
  { name: "Supabase", logoFile: "supabase.svg" },
  { name: "PostgreSQL", logoFile: "postgresql.svg" },
  { name: "DeepSeek", logoFile: "deepseek.svg" },
  { name: "PyTorch", logoFile: "pytorch.svg" },
  { name: "Docker", logoFile: "docker.svg" },
  { name: "Vercel", logoFile: "vercel.svg" },
  { name: "GitHub Actions", logoFile: "github-actions.svg" },
]

export const PROJECT_TECHNOLOGIES = PROJECT_TECHNOLOGY_ITEMS.map(
  (item) => item.name,
)

export const REPOSITORY_URL = "https://github.com/chp0703/StudyFlow-AI"
