import Modal from "../../components/ui/Modal"
import type { TaskChange } from "../../types/planner"
import type { Task } from "../../types/task"
import { formatShortDate } from "../../utils/date"
import { presentTaskDescription } from "./taskPresentation"
import { BookOpen } from "lucide-react"
import Button from "../../components/ui/Button"

function sessionMinutes(time: string, fallback: number): number {
  const match = time.match(/(\d{2}):(\d{2})\s*[–-]\s*(\d{2}):(\d{2})/)

  if (!match) return fallback

  const start = Number(match[1]) * 60 + Number(match[2])

  const end = Number(match[3]) * 60 + Number(match[4])

  return end > start ? end - start : fallback
}

function priorityLabel(priority: Task["priority"]): string {
  if (priority === 1 || priority === "Cao") return "Cao"

  if (priority === 0.1 || priority === "Thấp") return "Thấp"

  return "Trung bình"
}

export default function CalendarEventDetails({
  event,
  change,
  close,
  onStartLearning,
}: {
  event: Task
  change?: TaskChange["kind"]
  close: () => void
  onStartLearning?: (blockId: string, goal: string) => void
}) {
  const proposed = Boolean(change)
  const description = presentTaskDescription(event.description)

  const blockMinutes = sessionMinutes(event.time, event.effort)

  return (
    <Modal title="Chi tiết buổi học" close={close}>
      <div className="calendar-event-detail">
        <strong>{event.title}</strong>
        <dl>
          <div>
            <dt>Ngày</dt>
            <dd>{formatShortDate(event.date ?? event.deadline)}</dd>
          </div>
          <div>
            <dt>Thời gian</dt>
            <dd>{event.time}</dd>
          </div>
          <div>
            <dt>Thời lượng</dt>
            <dd>
              {blockMinutes} phút
              {event.effort !== blockMinutes
                ? ` (tổng công việc: ${event.effort} phút)`
                : ""}
            </dd>
          </div>
          <div>
            <dt>Trạng thái</dt>
            <dd>{proposed ? "Đề xuất, chưa xác nhận" : "Đã xác nhận"}</dd>
          </div>
          <div>
            <dt>Ưu tiên</dt>
            <dd>{priorityLabel(event.priority)}</dd>
          </div>
        </dl>
        {description && <p>{description.summary}</p>}
        <p className="calendar-event-contract-note">
          Hiện chưa hỗ trợ dời hoặc bỏ riêng từng buổi học. Công việc gốc vẫn
          được giữ nguyên.
        </p>
        {!proposed && onStartLearning && (
          <Button
            className="primary calendar-event-learn-button"
            onClick={() => onStartLearning(event.id, event.title)}
          >
            <BookOpen size={16} aria-hidden="true" />
            Học ngay
          </Button>
        )}
      </div>
    </Modal>
  )
}
