import { useEffect, useState } from "react"

import { apiEnabled } from "../api/config"

import type { ApiTask } from "../api/types"

import AssessmentWorkspace from "../features/assessment/AssessmentWorkspace"

import DemoQuiz from "../features/assessment/DemoQuiz"

import DailyLearningWorkspace from "../features/learning/DailyLearningWorkspace"

import DemoLearningWorkspace from "../features/learning/DemoLearningWorkspace"

import type { RevisionSchedulingState } from "../features/planner/revisionScheduling"

type StudyArea = "assessment" | "learning"

export default function Study({
  userId,

  area: controlledArea,

  plannerBlockId,

  plannerGoal,

  revisionScheduling,

  onRevisionTaskConfirmed,

  onOpenPlanner,

  onRetryScheduling,

  onAreaChange,

  notify,
}: {
  userId: string

  area?: StudyArea

  plannerBlockId?: string | null

  plannerGoal?: string

  revisionScheduling?: RevisionSchedulingState | null

  onRevisionTaskConfirmed?: (task: ApiTask) => void

  onOpenPlanner?: () => void

  onRetryScheduling?: () => void

  onAreaChange?: (area: StudyArea) => void

  notify?: (message: string) => void
}) {
  const [internalArea, setInternalArea] = useState<StudyArea>(() => {
    if (plannerBlockId) return "learning"

    try {
      return localStorage.getItem("studyflow_study_area") === "learning"
        ? "learning"
        : "assessment"
    } catch {
      return "assessment"
    }
  })

  const area = controlledArea ?? internalArea

  const setArea = (next: StudyArea) => {
    setInternalArea(next)

    onAreaChange?.(next)
  }

  const [sharedMaterialsSignal, setSharedMaterialsSignal] = useState(0)

  const notifySharedMaterials = () =>
    setSharedMaterialsSignal((value) => value + 1)

  useEffect(() => {
    if (plannerBlockId) setArea("learning")
  }, [plannerBlockId])

  return (
    <div className="study-hub">
      <section
        id="study-assessment-panel"
        className="study-area-panel"
        aria-label="Đánh giá kiến thức"
        hidden={area !== "assessment"}
      >
        {apiEnabled ? (
          <div className="study-container study-assessment-container">
            <AssessmentWorkspace
              key={userId}
              notify={notify}
              userId={userId}
              revisionScheduling={revisionScheduling}
              onRevisionTaskConfirmed={onRevisionTaskConfirmed}
              onOpenPlanner={onOpenPlanner}
              onRetryScheduling={onRetryScheduling}
              sharedMaterialsSignal={
                sharedMaterialsSignal + (area === "assessment" ? 1 : 0)
              }
              onSharedMaterialsChanged={notifySharedMaterials}
            />
          </div>
        ) : (
          <div className="study-container study-demo-assessment">
            <DemoQuiz onSwitchToLearning={() => setArea("learning")} />
          </div>
        )}
      </section>
      <section
        id="study-learning-panel"
        className="study-area-panel"
        aria-label="Học cùng AI"
        hidden={area !== "learning"}
      >
        {apiEnabled ? (
          <DailyLearningWorkspace
            key={userId}
            notify={notify}
            userId={userId}
            isActive={area === "learning"}
            plannerBlockId={plannerBlockId ?? null}
            initialGoal={plannerGoal ?? ""}
            sharedMaterialsSignal={
              sharedMaterialsSignal + (area === "learning" ? 1 : 0)
            }
            onSharedMaterialsChanged={notifySharedMaterials}
          />
        ) : (
          <DemoLearningWorkspace />
        )}
      </section>
    </div>
  )
}
