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
    role: "Team Leader · Backend, AI & QA Lead",
    isLeader: true,
    githubUrl: "https://github.com/chp0703",
    githubHandle: "chp0703",
    bio: "Định hướng sản phẩm, thiết kế kiến trúc hệ thống, phát triển Backend và AI; xây dựng workflow QA, tổ chức từng vòng kiểm thử, hướng dẫn quy trình QA và điều phối tích hợp toàn nhóm.",
    skills: ["Leadership", "Architecture", "Backend", "AI", "QA Workflow"],
    portraitPath: "/team/chau-hoa-phat.webp",
  },
  {
    id: "nguyen-tran-minh-khang",
    name: "Nguyễn Trần Minh Khang",
    initials: "MK",
    role: "Frontend Developer · UI/UX · Manual QA",
    githubUrl: "https://github.com/kentlatoi",
    githubHandle: "kentlatoi",
    bio: "Phát triển giao diện ba tính năng cốt lõi, thông báo, cài đặt và quản lý công việc; phụ trách UI/UX và thực hiện kiểm thử thủ công (Manual QA) cho các luồng chức năng.",
    skills: [
      "Frontend",
      "UI/UX",
      "Notifications",
      "Settings",
      "Manual QA",
    ],
    portraitPath: "/team/nguyen-tran-minh-khang.webp",
  },
  {
    id: "huynh-nguyen-the-hien",
    name: "Huỳnh Nguyễn Thế Hiển",
    initials: "TH",
    role: "Backend & AI Engineer · Manual QA",
    githubUrl: "https://github.com/AIVIETNAM-AIO-TheHien",
    githubHandle: "AIVIETNAM-AIO-TheHien",
    bio: "Phát triển Backend và AI, tập trung vào sinh câu hỏi, đánh giá kiến thức, đề xuất ôn tập, truy xuất tài liệu và thực hiện kiểm thử thủ công (Manual QA) theo từng vòng kiểm thử.",
    skills: ["Backend", "AI Integration", "RAG", "Assessment", "Manual QA"],
    portraitPath: "/team/huynh-nguyen-the-hien.webp",
  },
  {
    id: "nguyen-ngoc-thanh-huong",
    name: "Nguyễn Ngọc Thanh Hương",
    initials: "NH",
    role: "Full-stack Developer · Manual QA",
    githubUrl: "https://github.com/thanhhuong107",
    githubHandle: "thanhhuong107",
    bio: "Phát triển Frontend và Backend, tích hợp các thành phần hệ thống, hoàn thiện các luồng nghiệp vụ học tập và thực hiện kiểm thử thủ công (Manual QA) xuyên suốt các vòng nghiệm thu.",
    skills: ["Frontend", "Backend", "Integration", "Manual QA"],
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
    role: "Backend & AI Engineer · Manual QA",
    githubUrl: "https://github.com/dmh612",
    githubHandle: "dmh612",
    bio: "Phát triển Backend và AI, xử lý tài liệu, truy xuất dữ liệu học tập, hỗ trợ triển khai hệ thống và thực hiện kiểm thử thủ công (Manual QA) đảm bảo chất lượng sản phẩm.",
    skills: [
      "Backend",
      "AI",
      "Document Processing",
      "Deployment",
      "Manual QA",
    ],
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
