type TeamPageProps = {
  onNavigateAssistant: () => void
  onNavigatePlanner: () => void
  onNavigateStudy: (area: "assessment" | "learning") => void
}

export default function Team({
  onNavigateAssistant,
  onNavigatePlanner,
  onNavigateStudy,
}: TeamPageProps) {
  return (
    <div className="team-page">
      <section className="team-hero" aria-labelledby="team-hero-heading">
        <h1 id="team-hero-heading" data-team-heading tabIndex={-1}>
          Sáu con người.
          <br />
          Một tầm nhìn.
        </h1>
        <p>
          Chúng tôi không chỉ xây dựng một ứng dụng học tập. Chúng tôi đang
          kiến tạo một trải nghiệm giúp mỗi sinh viên học tập có định hướng,
          hiểu rõ năng lực của mình và chủ động làm chủ hành trình tri thức.
        </p>
        <div className="team-hero-actions">
          <button type="button" onClick={onNavigateAssistant}>
            Bắt đầu cùng StudyFlow AI
          </button>
          <button type="button" onClick={onNavigatePlanner}>
            Lập kế hoạch
          </button>
          <button type="button" onClick={() => onNavigateStudy("assessment")}>
            Đánh giá kiến thức
          </button>
        </div>
      </section>
    </div>
  )
}
