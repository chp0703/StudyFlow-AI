import { useCallback, useState } from "react"

import { BookOpen, MessageSquareText } from "lucide-react"

import type { DailyLearningMaterial } from "../../api/types"

import LearningSession from "./LearningSession"

import MaterialsCard from "./MaterialsCard"

export default function DailyLearningWorkspace({
  userId,

  isActive = true,

  plannerBlockId,

  initialGoal,

  sharedMaterialsSignal,

  onSharedMaterialsChanged,

  notify,
}: {
  userId: string

  isActive?: boolean

  plannerBlockId: string | null

  initialGoal: string

  sharedMaterialsSignal?: number

  onSharedMaterialsChanged?: () => void

  notify?: (message: string) => void
}) {
  const [selected, setSelected] = useState<DailyLearningMaterial[]>([])

  const [materials, setMaterials] = useState<DailyLearningMaterial[]>([])

  const [activeMaterialIds, setActiveMaterialIds] = useState<string[] | null>(
    null,
  )

  const [mobileView, setMobileView] = useState<"materials" | "session">(
    "session",
  )

  const select = useCallback(
    (items: DailyLearningMaterial[]) => setSelected(items),

    [],
  )

  const updateMaterials = useCallback(
    (items: DailyLearningMaterial[]) => setMaterials(items),

    [],
  )

  const updateActiveMaterialIds = useCallback(
    (ids: string[] | null) => setActiveMaterialIds(ids),

    [],
  )

  return (
    <div className="daily-learning-shell">
      <div
        className="learning-mobile-switcher"
        role="group"
        aria-label="Khu vực phiên học"
      >
        <button
          type="button"
          data-learning-materials-tab
          aria-pressed={mobileView === "materials"}
          onClick={() => setMobileView("materials")}
        >
          <BookOpen size={16} aria-hidden="true" />
          Tài liệu
          {selected.length > 0 && <span>{selected.length}</span>}
        </button>
        <button
          type="button"
          aria-pressed={mobileView === "session"}
          onClick={() => setMobileView("session")}
        >
          <MessageSquareText size={16} aria-hidden="true" />
          Phiên học
        </button>
      </div>
      <div className="daily-learning-workspace">
        <div className={mobileView !== "materials" ? "is-mobile-hidden" : ""}>
          <MaterialsCard
            notify={notify}
            activeMaterialIds={activeMaterialIds}
            onSelectionChange={select}
            onMaterialsChange={updateMaterials}
            refreshSignal={sharedMaterialsSignal}
            onMaterialsMutated={onSharedMaterialsChanged}
          />
        </div>
        <div className={mobileView !== "session" ? "is-mobile-hidden" : ""}>
          <LearningSession
            notify={notify}
            userId={userId}
            isActive={isActive}
            selectedMaterials={selected}
            materials={materials}
            plannerBlockId={plannerBlockId}
            initialGoal={initialGoal}
            onActiveSessionChange={updateActiveMaterialIds}
          />
        </div>
      </div>
    </div>
  )
}
