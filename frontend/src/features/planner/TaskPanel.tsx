import { TASK_COLOR_OPTIONS } from "./clarification"

import { useEffect, useRef, useState } from "react"

import {
  CalendarClock,
  CircleCheck,
  CircleDashed,
  FilePen,
  PenLine,
  Play,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react"

import Card from "../../components/ui/Card"

import Modal from "../../components/ui/Modal"

import type { Task } from "../../types/task"

import type { RevisionSchedulingState } from "./revisionScheduling"

import Button from "../../components/ui/Button"

import { daysUntil, formatShortDate } from "../../utils/date"

import { presentTaskDescription } from "./taskPresentation"
import EditTaskModal from "./EditTaskModal"

type Status = "draft" | "confirmed" | "unscheduled"

type Filter = {
  value: "all" | Status | "todo" | "in_progress" | "completed"

  label: string
}

const FILTERS: Filter[] = [
  { value: "all", label: "Tất cả" },

  { value: "draft", label: "Nháp" },

  { value: "confirmed", label: "Đã xác nhận" },

  { value: "unscheduled", label: "Chưa xếp" },
  { value: "todo", label: "Cần làm" },
  { value: "in_progress", label: "Đang làm" },
  { value: "completed", label: "Hoàn thành" },
]

const STATUS = {
  draft: { label: "Nháp", Icon: FilePen },

  confirmed: { label: "Đã xác nhận", Icon: CircleCheck },

  unscheduled: { label: "Chưa xếp", Icon: CircleDashed },
}

// Nháp nếu thuộc đề xuất đang chờ; ngoài ra đã xác nhận nếu có trên lịch, còn lại là chưa xếp lịch.

export function statusOf(task: Task, proposedIds: Set<string>): Status {
  if (proposedIds.has(task.id)) return "draft"

  return task.date && task.hour !== undefined ? "confirmed" : "unscheduled"
}

function priorityLabel(priority: Task["priority"]): string {
  if (priority === 1 || priority === "Cao") return "Ưu tiên cao"

  if (priority === 0.1 || priority === "Thấp") return "Ưu tiên thấp"

  return "Ưu tiên vừa"
}

export default function TaskPanel({
  tasks,

  proposedIds,

  week,

  monthPrefix,

  onClose,

  revisionScheduling,

  onRetryRevisionScheduling,

  onScheduleTask,

  onDeleteTask,
  onUpdateTask,

  focusedTaskId,
}: {
  tasks: Task[]

  proposedIds: Set<string>

  week?: string[]

  monthPrefix?: string

  onClose?: () => void

  revisionScheduling?: RevisionSchedulingState | null

  onRetryRevisionScheduling?: () => void

  onScheduleTask?: (taskId: string) => void

  onDeleteTask?: (taskId: string) => Promise<void> | void
  onUpdateTask?: (task: Task, patch: Record<string, unknown>) => Promise<void> | void

  focusedTaskId?: string | null
}) {
  const [query, setQuery] = useState("")

  const [filter, setFilter] = useState<Filter["value"]>("all")

  const [weekOnly, setWeekOnly] = useState(false)

  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!focusedTaskId) return
    setQuery("")
    setFilter("all")
    setWeekOnly(false)
    requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLElement>(
        `[data-task-id="${CSS.escape(focusedTaskId)}"]`,
      )
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    })
  }, [focusedTaskId])

  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null)

  const [deleting, setDeleting] = useState(false)

  const [deleteError, setDeleteError] = useState("")
  const [editTarget, setEditTarget] = useState<Task | null>(null)
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null)
  const [updateError, setUpdateError] = useState("")

  const updateStatus = async (task: Task, status: "TODO" | "IN_PROGRESS" | "COMPLETED") => {
    if (!onUpdateTask || updatingTaskId) return
    setUpdatingTaskId(task.id)
    setUpdateError("")
    try {
      await onUpdateTask(task, { status })
    } catch (error) {
      setUpdateError(error instanceof Error ? error.message : "Không thể cập nhật trạng thái công việc.")
    } finally {
      setUpdatingTaskId(null)
    }
  }

  const rows = tasks

    .filter(
      (t) =>
        t.title

          .toLocaleLowerCase("vi")

          .includes(query.trim().toLocaleLowerCase("vi")) &&
        (filter === "all" || statusOf(t, proposedIds) === filter || t.status?.toLowerCase() === filter) &&
        (!weekOnly ||
          (week
            ? week.includes(t.date ?? t.deadline)
            : monthPrefix
              ? (t.date ?? t.deadline).startsWith(monthPrefix)
              : true)),
    )

    .sort((a, b) => a.deadline.localeCompare(b.deadline))

  return (
    <Card
      className="task-panel"
      title="Công việc"
      action={
        onClose ? (
          <button
            type="button"
            className="task-panel-close"
            aria-label="Đóng danh sách công việc"
            title="Đóng danh sách công việc"
            onClick={onClose}
          >
            <X size={15} aria-hidden="true" />
          </button>
        ) : undefined
      }
    >
      <div className="task-panel-body">
        <div className="search-wrap task-panel-search-wrap">
          <Search
            size={14}
            className="task-panel-search-icon"
            aria-hidden="true"
          />
          <input
            id="task-panel-search"
            name="task-search"
            className="task-panel-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm công việc..."
            aria-label="Tìm công việc"
          />
        </div>
        <div
          className="task-panel-filters"
          role="group"
          aria-label="Lọc theo trạng thái"
        >
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={filter === f.value ? "is-active" : ""}
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
          {(week || monthPrefix) && (
            <button
              type="button"
              className={weekOnly ? "is-active" : ""}
              aria-pressed={weekOnly}
              onClick={() => setWeekOnly((v) => !v)}
            >
              {monthPrefix ? "Tháng đang xem" : "Tuần đang xem"}
            </button>
          )}
        </div>
        <ul
          ref={listRef}
          className="task-panel-list"
          role="region"
          aria-label="Danh sách công việc"
          tabIndex={0}
        >
          {rows.map((t) => {
            const { label, Icon } = STATUS[statusOf(t, proposedIds)]

            const left = daysUntil(t.deadline)

            const colorLabel = TASK_COLOR_OPTIONS.find(
              (option) => option.value === t.color?.toUpperCase(),
            )?.label

            const scheduling =
              revisionScheduling?.taskId === t.id ? revisionScheduling : null

            const description = presentTaskDescription(t.description)

            const status = statusOf(t, proposedIds)

            return (
              <li
                key={t.id}
                data-task-id={t.id}
                className={
                  focusedTaskId === t.id ? "is-notif-focused" : undefined
                }
                style={
                  t.color && /^#[0-9a-fA-F]{6}$/.test(t.color)
                    ? { borderLeft: `4px solid ${t.color}` }
                    : undefined
                }
              >
                <strong>{t.title}</strong>
                {description &&
                  (description.summary.length > 110 ||
                  description.summary.includes("\n") ? (
                    <details className="task-panel-description">
                      <summary>{description.summary}</summary>
                      <span>{description.summary}</span>
                    </details>
                  ) : (
                    <span className="task-panel-description-text">
                      {description.summary}
                    </span>
                  ))}
                <span className="task-panel-meta">
                  <CalendarClock aria-hidden="true" size={13} />
                  {t.date
                    ? `${formatShortDate(t.date)} · ${t.time}`
                    : `${formatShortDate(t.deadline)}${
                        left >= 0 ? ` · còn ${left} ngày` : " · quá hạn"
                      }`}{" "}
                  · {t.effort} phút
                </span>
                <span className="task-panel-tags">
                  {t.status && (
                    <span className="priority-badge">
                      {t.status === "IN_PROGRESS"
                        ? "Đang làm"
                        : t.status === "COMPLETED"
                          ? "Hoàn thành"
                          : t.status === "CANCELLED"
                            ? "Đã hủy"
                            : "Cần làm"}
                    </span>
                  )}
                  {colorLabel && (
                    <span className="priority-badge">{colorLabel}</span>
                  )}
                  <span className="priority-badge">
                    {priorityLabel(t.priority)}
                  </span>
                  <span className={`status-chip is-${status}`}>
                    <Icon aria-hidden="true" size={13} />
                    {scheduling?.status === "finding"
                      ? "Đang tìm lịch học phù hợp…"
                      : scheduling?.status === "pending"
                        ? "Đang chờ xác nhận lịch"
                        : scheduling?.status === "scheduled"
                          ? "Đã xếp lịch"
                          : scheduling?.status === "failed"
                            ? scheduling.message ||
                              "Chưa tìm được khung giờ phù hợp"
                            : scheduling?.status === "blocked"
                              ? "Đang có đề xuất chờ duyệt"
                              : label}
                  </span>
                  {(scheduling?.status === "failed" ||
                    scheduling?.status === "blocked") &&
                    onRetryRevisionScheduling && (
                      <Button
                        className="secondary task-panel-retry"
                        onClick={onRetryRevisionScheduling}
                      >
                        Thử lại
                      </Button>
                    )}
                  {status === "unscheduled" &&
                    !scheduling &&
                    onScheduleTask && (
                      <Button
                        className="secondary task-panel-retry"
                        onClick={() => onScheduleTask(t.id)}
                      >
                        Tìm giờ học
                      </Button>
                    )}
                  {onUpdateTask && t.status !== "CANCELLED" && <>
                    <Button className="secondary task-panel-retry" onClick={() => setEditTarget(t)}><PenLine aria-hidden="true" size={13} />Sửa</Button>
                    {t.status === "COMPLETED" ?
                      <Button className="secondary task-panel-retry" disabled={updatingTaskId === t.id} onClick={() => void updateStatus(t, "TODO")}><RotateCcw aria-hidden="true" size={13} />Mở lại</Button> : <>
                        {t.status !== "IN_PROGRESS" && <Button className="secondary task-panel-retry" disabled={updatingTaskId === t.id} onClick={() => void updateStatus(t, "IN_PROGRESS")}><Play aria-hidden="true" size={13} />Bắt đầu</Button>}
                        <Button className="secondary task-panel-retry" disabled={updatingTaskId === t.id} onClick={() => void updateStatus(t, "COMPLETED")}><CircleCheck aria-hidden="true" size={13} />Hoàn thành</Button>
                      </>}
                  </>}
                  {onDeleteTask && (
                    <Button
                      className="secondary task-panel-retry"
                      aria-label={`Xóa công việc ${t.title}`}
                      onClick={() => {
                        setDeleteError("")
                        setDeleteTarget(t)
                      }}
                    >
                      <Trash2 aria-hidden="true" size={13} />
                      Xóa
                    </Button>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
        {!rows.length && (
          <p className="task-panel-empty">
            {tasks.length
              ? "Không có công việc phù hợp."
              : "Chưa có công việc."}
          </p>
        )}
      </div>
      {updateError && <p className="field-error" role="alert">{updateError}</p>}
      {deleteTarget && (
        <Modal
          title="Xóa công việc?"
          close={() => {
            if (deleting) return
            setDeleteError("")
            setDeleteTarget(null)
          }}
        >
          <p>
            Bạn sắp xóa công việc <strong>{deleteTarget.title}</strong>. Công
            việc này sẽ bị hủy khỏi danh sách cần làm.
          </p>
          {deleteError && (
            <p className="field-error" role="alert">
              {deleteError}
            </p>
          )}
          <div className="modal-actions">
            <Button
              className="secondary"
              disabled={deleting}
              onClick={() => {
                setDeleteError("")
                setDeleteTarget(null)
              }}
            >
              Hủy
            </Button>
            <Button
              className="danger"
              disabled={deleting}
              onClick={async () => {
                if (!onDeleteTask || deleting) return
                setDeleting(true)
                setDeleteError("")
                try {
                  await onDeleteTask(deleteTarget.id)
                  setDeleteTarget(null)
                } catch (err) {
                  setDeleteError(
                    err instanceof Error
                      ? err.message
                      : "Không thể xóa công việc.",
                  )
                } finally {
                  setDeleting(false)
                }
              }}
            >
              {deleting ? "Đang xóa…" : "Xác nhận xóa"}
            </Button>
          </div>
        </Modal>
      )}
      {editTarget && onUpdateTask && <EditTaskModal task={editTarget} close={() => setEditTarget(null)} save={(patch) => onUpdateTask(editTarget, patch)} />}
    </Card>
  )
}
