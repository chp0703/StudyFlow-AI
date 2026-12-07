import { useState } from "react"

import { History } from "lucide-react"

import MathText from "../../components/ui/MathText"
import Modal from "../../components/ui/Modal"

import type { SavedLearningOutcome } from "./sessionRecovery"

const savedAt = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
})

export default function SavedOutcomes({
  items,
}: {
  items: SavedLearningOutcome[]
}) {
  const [open, setOpen] = useState<SavedLearningOutcome | null>(null)

  return (
    <section
      className="learning-saved-outcomes"
      aria-labelledby="learning-saved-title"
    >
      <h3 id="learning-saved-title">
        <History size={15} aria-hidden="true" />
        Kết quả phiên đã lưu ({items.length})
      </h3>
      <ul>
        {items.map((item) => (
          <li key={item.session_id}>
            <button type="button" onClick={() => setOpen(item)}>
              <strong>{item.goal}</strong>
              <span>
                {savedAt.format(new Date(item.saved_at))} ·{" "}
                {item.duration_minutes} phút
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Modal title="Kết quả phiên học đã lưu" close={() => setOpen(null)}>
          <div className="learning-summary-modal">
            <section>
              <h3>Mục tiêu</h3>
              <p>{open.goal}</p>
            </section>
            <section>
              <h3>Nội dung tóm tắt</h3>
              <p>
                <MathText text={open.summary} />
              </p>
            </section>
            <dl>
              <div>
                <dt>Chủ đề đã học</dt>
                <dd>
                  {open.topics.length ? (
                    <MathText text={open.topics.join(", ")} />
                  ) : (
                    "Chưa xác định"
                  )}
                </dd>
              </div>
              <div>
                <dt>Thời lượng</dt>
                <dd>{open.duration_minutes} phút</dd>
              </div>
              <div>
                <dt>Đã lưu lúc</dt>
                <dd>{savedAt.format(new Date(open.saved_at))}</dd>
              </div>
            </dl>
            <p className="learning-summary-note">
              Danh sách này được lưu trên trình duyệt hiện tại.
            </p>
          </div>
        </Modal>
      )}
    </section>
  )
}
