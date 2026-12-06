export type AppPage = "Assistant" | "Planner" | "Study" | "Team"

export function parseSavedPage(saved: string | null | undefined): AppPage {
  return saved === "Planner" || saved === "Study" || saved === "Team"
    ? saved
    : "Assistant"
}
