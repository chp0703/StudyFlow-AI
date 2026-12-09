import { useState } from "react"
import Button from "../../components/ui/Button"
import Modal from "../../components/ui/Modal"
import type { Task } from "../../types/task"
import { vietnamClock, vietnamDate } from "../../utils/date"
import TaskColorPicker from "./TaskColorPicker"
import {
  prepareTaskDescriptionEdit,
  resolveTaskDescriptionEdit,
} from "./taskPresentation"

const localDateTime = (value: string) => {
  const date = new Date(value)
  return `${vietnamDate(date)}T${vietnamClock(date)}`
}

export default function EditTaskModal({ task, close, save }: {
  task: Task
  close: () => void
  save: (patch: Record<string, unknown>) => Promise<void> | void
}) {
  const [descriptionEdit] = useState(() =>
    prepareTaskDescriptionEdit(task.description),
  )
  const [form, setForm] = useState(() => ({
    title: task.title,
    description: descriptionEdit.initialValue,
    start: task.startAt ? localDateTime(task.startAt) : "",
    precision: task.deadlinePrecision ?? "DATETIME" as "DATE" | "DATETIME",
    deadline: task.deadlinePrecision === "DATE" ? (task.deadlineDate ?? task.deadline) : task.deadlineAt ? localDateTime(task.deadlineAt) : "",
    effort: String(task.effort),
    priority: String(typeof task.priority === "number" ? task.priority : task.priority === "Cao" ? 1 : task.priority === "Thấp" ? 0.1 : 0.5),
    color: task.color ?? "#596CF0",
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  return <Modal title="Sửa công việc" close={() => { if (!saving) close() }}>
    <form className="task-edit-form" onSubmit={async (event) => {
      event.preventDefault()
      const effort = Number(form.effort)
      if (!form.title.trim() || !form.start || !form.deadline || !Number.isInteger(effort) || effort < 1) {
        setError("Vui lòng nhập đủ tiêu đề, thời gian và thời lượng hợp lệ.")
        return
      }
      setSaving(true)
      setError("")
      try {
        const deadlineAt = form.precision === "DATE"
          ? new Date(new Date(`${form.deadline}T00:00:00+07:00`).getTime() + 86400000).toISOString()
          : `${form.deadline}:00+07:00`
        await save({
          title: form.title.trim(),
          description: resolveTaskDescriptionEdit(
            descriptionEdit,
            form.description,
          ),
          start_at: `${form.start}:00+07:00`, deadline_at: deadlineAt,
          deadline_precision: form.precision, deadline_date: form.precision === "DATE" ? form.deadline : null,
          estimated_minutes: effort, priority: Number(form.priority), color: form.color,
        })
        close()
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Không thể lưu công việc.")
      } finally { setSaving(false) }
    }}>
      {error && <div className="field-error" role="alert" tabIndex={-1}>{error}</div>}
      <label>Tiêu đề<input value={form.title} disabled={saving} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
      <label>Bắt đầu<input type="datetime-local" value={form.start} disabled={saving} onChange={(e) => setForm({ ...form, start: e.target.value })} /></label>
      <label>Loại deadline<select value={form.precision} disabled={saving} onChange={(e) => setForm({ ...form, precision: e.target.value as "DATE" | "DATETIME", deadline: "" })}><option value="DATE">Theo ngày</option><option value="DATETIME">Ngày và giờ</option></select></label>
      <label>Deadline<input type={form.precision === "DATE" ? "date" : "datetime-local"} value={form.deadline} disabled={saving} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></label>
      <label>Thời lượng dự kiến (phút)<input type="number" min="1" step="1" value={form.effort} disabled={saving} onChange={(e) => setForm({ ...form, effort: e.target.value })} /></label>
      <label>Ưu tiên<select value={form.priority} disabled={saving} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="0.1">Thấp</option><option value="0.5">Vừa</option><option value="1">Cao</option></select></label>
      <TaskColorPicker color={form.color} disabled={saving} onChange={(color) => setForm({ ...form, color: color || "#596CF0" })} />
      <label>Mô tả<textarea rows={4} value={form.description} disabled={saving} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <div className="modal-actions"><Button type="button" className="secondary" disabled={saving} onClick={close}>Hủy</Button><Button type="submit" className="primary" disabled={saving}>{saving ? "Đang lưu…" : "Lưu thay đổi"}</Button></div>
    </form>
  </Modal>
}
