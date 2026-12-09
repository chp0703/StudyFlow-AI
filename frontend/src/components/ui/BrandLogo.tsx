type BrandLogoProps = {
  className?: string
  fetchPriority?: "high" | "low" | "auto"
}

export default function BrandLogo({
  className = "brand-logo",
  fetchPriority,
}: BrandLogoProps) {
  return (
    <>
      <img
        className={`${className} sf-logo-light`}
        src="/brand/logo-horizontal-light-transparent.png"
        alt="StudyFlow AI"
        width={1840}
        height={366}
        fetchPriority={fetchPriority}
      />
      <img
        className={`${className} sf-logo-dark`}
        src="/brand/logo-horizontal-dark-transparent.png"
        alt="StudyFlow AI"
        width={1840}
        height={366}
        fetchPriority={fetchPriority}
      />
    </>
  )
}
