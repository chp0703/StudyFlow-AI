import { BookOpen, RefreshCw } from "lucide-react"
import Button from "../../components/ui/Button"
import { formatBytes } from "../learning/learningApi"
import type { DailyLearningMaterial } from "../../api/types"

type Props = {
  materials: DailyLearningMaterial[]
  activeMaterialId?: string | null
  loading: boolean
  busy: boolean
  onRefresh: () => void
  onSelect: (materialId: string) => void
}

/**
 * Lists materials stored in the unified user library (uploaded via either
 * Học cùng AI or Đánh giá kiến thức) so learners can reuse them in 1 click.
 */
export default function SharedMaterialsPicker({
  materials,
  activeMaterialId,
  loading,
  busy,
  onRefresh,
  onSelect,
}: Props) {
  return (
    <section
      className="assessment-shared-library"
      aria-label="Thư viện tài liệu dùng chung"
    >
      <div className="assessment-shared-header">
        <div>
          <span className="assessment-kicker">Thư viện dùng chung</span>
          <h3>Tài liệu đã lưu</h3>
          <p>
            Chọn nhanh tài liệu đã tải ở Đánh giá kiến thức hoặc Học cùng AI mà
            không cần tải lại.
          </p>
        </div>
        <Button
          type="button"
          className="secondary"
          disabled={loading || busy}
          onClick={onRefresh}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Làm mới
        </Button>
      </div>

      {loading ? (
        <p className="assessment-help">Đang tải danh sách tài liệu đã lưu…</p>
      ) : materials.length === 0 ? (
        <p className="assessment-help">
          Chưa có tài liệu nào trong thư viện dùng chung. Hãy tải tệp mới ở trên
          hoặc bên Học cùng AI.
        </p>
      ) : (
        <ul className="assessment-shared-list">
          {materials.map((item) => {
            const isSelected = item.material_id === activeMaterialId
            const ready = item.status === "READY"
            return (
              <li
                key={item.material_id}
                className={isSelected ? "is-selected" : ""}
              >
                <div className="assessment-shared-meta">
                  <strong title={item.filename}>
                    <BookOpen size={15} aria-hidden="true" />
                    {item.filename}
                  </strong>
                  <small>
                    {item.course_label ?? "Tài liệu học tập"} ·{" "}
                    {formatBytes(item.byte_size)}
                    {item.page_count ? ` · ${item.page_count} trang` : ""}
                  </small>
                </div>
                <div className="assessment-shared-actions">
                  <span
                    className={`assessment-status is-${item.status.toLowerCase()}`}
                  >
                    {item.status}
                  </span>
                  <Button
                    type="button"
                    className={isSelected ? "secondary" : "primary"}
                    disabled={!ready || busy || isSelected}
                    onClick={() => onSelect(item.material_id)}
                  >
                    {isSelected
                      ? "Đang chọn"
                      : ready
                        ? "Dùng tài liệu"
                        : "Đang xử lý"}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
