import { useEffect, useId, useMemo, useRef, useState } from "react"
import {
  Bell,
  BookOpenCheck,
  Check,
  Globe,
  Keyboard,
  LayoutPanelLeft,
  X,
} from "lucide-react"
import { api } from "../../api"
import { errorText } from "../../api/client"
import type { NotificationPreferences } from "../notifications/types"

export type SettingsSection =
  | "general"
  | "appearance"
  | "notifications"
  | "learning"
  | "shortcuts"

type PolicyForm = {
  min_block_minutes: number
  max_block_minutes: number
  break_minutes: number
  max_daily_minutes: number
  allow_short_final_block: boolean
}

function readPolicy(raw: Record<string, unknown> | undefined): PolicyForm {
  const num = (key: string, fallback: number) => {
    const v = raw?.[key]
    return typeof v === "number" && Number.isFinite(v) ? v : fallback
  }
  const bool = (key: string, fallback: boolean) => {
    const v = raw?.[key]
    return typeof v === "boolean" ? v : fallback
  }
  return {
    min_block_minutes: num("min_block_minutes", 25),
    max_block_minutes: num("max_block_minutes", 90),
    break_minutes: num("break_minutes", 10),
    max_daily_minutes: num("max_daily_minutes", 240),
    allow_short_final_block: bool("allow_short_final_block", true),
  }
}

const SECTIONS: {
  id: SettingsSection
  label: string
  Icon: typeof Globe
}[] = [
  { id: "general", label: "Chung", Icon: Globe },
  { id: "appearance", label: "Giao diện", Icon: LayoutPanelLeft },
  { id: "notifications", label: "Thông báo", Icon: Bell },
  { id: "learning", label: "Học tập", Icon: BookOpenCheck },
  { id: "shortcuts", label: "Phím tắt", Icon: Keyboard },
]

function ToggleRow({
  id,
  label,
  description,
  checked,
  disabled = false,
  onChange,
}: {
  id: string
  label: string
  description?: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <div className={`settings-row${disabled ? " is-disabled" : ""}`}>
      <div className="settings-row-copy">
        <label htmlFor={id} className="settings-row-label">
          {label}
        </label>
        {description && <p className="settings-row-desc">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={`settings-switch${checked ? " is-on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="settings-switch-thumb" />
      </button>
    </div>
  )
}

export default function SettingsModal({
  initialSection = "general",
  apiEnabled,
  conversationId,
  revision,
  schedulingPolicy,
  sidebarDefaultOpen,
  onChangeSidebarDefault,
  notificationPrefs,
  onUpdateNotificationPrefs,
  notificationEmail = "",
  notificationEmailVerified = false,
  onReloadServer,
  onClose,
}: {
  initialSection?: SettingsSection
  apiEnabled: boolean
  conversationId: string
  revision: number
  schedulingPolicy?: Record<string, unknown>
  sidebarDefaultOpen: boolean
  onChangeSidebarDefault: (open: boolean) => void
  notificationPrefs: NotificationPreferences
  onUpdateNotificationPrefs: (next: NotificationPreferences) => void
  notificationEmail?: string
  notificationEmailVerified?: boolean
  onReloadServer: () => Promise<void>
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  const [section, setSection] = useState<SettingsSection>(initialSection)
  const [localSavedHint, setLocalSavedHint] = useState("")

  const initialPolicy = useMemo(
    () => readPolicy(schedulingPolicy),
    [schedulingPolicy],
  )
  const [policyForm, setPolicyForm] = useState<PolicyForm>(initialPolicy)
  const [savingPolicy, setSavingPolicy] = useState(false)
  const [policyFeedback, setPolicyFeedback] = useState<{
    kind: "success" | "error"
    text: string
  } | null>(null)

  useEffect(() => {
    setPolicyForm(initialPolicy)
  }, [initialPolicy])

  useEffect(() => {
    setSection(initialSection)
  }, [initialSection])

  useEffect(() => {
    const dialog = dialogRef.current
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    dialog?.showModal()
    document.body.style.overflow = "hidden"
    return () => {
      dialog?.close()
      document.body.style.overflow = overflow
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  const flashSaved = (text = "Đã lưu tùy chọn") => {
    setLocalSavedHint(text)
    window.setTimeout(() => setLocalSavedHint(""), 2000)
  }

  const policyDirty =
    policyForm.min_block_minutes !== initialPolicy.min_block_minutes ||
    policyForm.max_block_minutes !== initialPolicy.max_block_minutes ||
    policyForm.break_minutes !== initialPolicy.break_minutes ||
    policyForm.max_daily_minutes !== initialPolicy.max_daily_minutes ||
    policyForm.allow_short_final_block !== initialPolicy.allow_short_final_block

  const validatePolicy = (form: PolicyForm): string | null => {
    if (form.min_block_minutes < 15 || form.min_block_minutes > 180) {
      return "Thời lượng buổi học tối thiểu phải từ 15 đến 180 phút."
    }
    if (
      form.max_block_minutes < form.min_block_minutes ||
      form.max_block_minutes > 240
    ) {
      return "Thời lượng buổi học tối đa phải lớn hơn mức tối thiểu và tối đa 240 phút."
    }
    if (form.break_minutes < 0 || form.break_minutes > 60) {
      return "Thời gian nghỉ giữa các buổi phải từ 0 đến 60 phút."
    }
    if (
      form.max_daily_minutes < form.max_block_minutes ||
      form.max_daily_minutes > 720
    ) {
      return "Giới hạn học mỗi ngày phải ít nhất bằng một buổi tối đa và không quá 720 phút."
    }
    return null
  }

  const handleSavePolicy = async () => {
    const validationError = validatePolicy(policyForm)
    if (validationError) {
      setPolicyFeedback({ kind: "error", text: validationError })
      return
    }
    setSavingPolicy(true)
    setPolicyFeedback(null)
    try {
      const reply = await api.setSchedulingPreferences(conversationId, {
        policy_patch: policyForm,
        expected_schedule_revision: revision,
      })
      if (!reply.action_reference) {
        throw new Error("Máy chủ không trả về tham chiếu xác nhận.")
      }
      await api.decide(conversationId, reply.action_reference, "APPROVE")
      await onReloadServer()
      setPolicyFeedback({
        kind: "success",
        text: "Đã cập nhật tùy chọn học tập.",
      })
    } catch (err) {
      setPolicyFeedback({ kind: "error", text: errorText(err) })
    } finally {
      setSavingPolicy(false)
    }
  }

  const setPref = (
    key: keyof NotificationPreferences,
    value: boolean,
  ) => {
    onUpdateNotificationPrefs({
      ...notificationPrefs,
      [key]: value,
    })
    flashSaved()
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal-frame settings-modal-frame"
      aria-labelledby={headingId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="settings-shell">
        <aside className="settings-nav" aria-label="Danh mục cài đặt">
          <div className="settings-nav-header">
            <h2 id={headingId}>Cài đặt</h2>
          </div>
          <nav className="settings-nav-list">
            {SECTIONS.map(({ id, label, Icon }) => {
              const active = section === id
              return (
                <button
                  key={id}
                  type="button"
                  className={`settings-nav-item${active ? " is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setSection(id)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              )
            })}
          </nav>
        </aside>

        <div className="settings-content">
          <div className="settings-content-header">
            <div>
              <h3>{SECTIONS.find((s) => s.id === section)?.label}</h3>
            </div>
            <div className="settings-content-header-right">
              {localSavedHint && (
                <span className="settings-saved-pill" role="status">
                  <Check size={13} aria-hidden="true" />
                  {localSavedHint}
                </span>
              )}
              <button
                type="button"
                className="settings-close-btn"
                aria-label="Đóng cài đặt"
                onClick={onClose}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="settings-panel">
            {section === "general" && (
              <div className="settings-group">
                <div className="settings-info-row">
                  <span>Ngôn ngữ giao diện</span>
                  <strong>Tiếng Việt (vi-VN)</strong>
                </div>
                <div className="settings-info-row">
                  <span>Múi giờ học tập</span>
                  <strong>Asia/Ho_Chi_Minh (GMT+7)</strong>
                </div>
                <div className="settings-info-row">
                  <span>Định dạng ngày &amp; giờ</span>
                  <strong>dd/MM/yyyy · 24 giờ</strong>
                </div>
                <div className="settings-info-row">
                  <span>Chế độ dữ liệu</span>
                  <strong>
                    {apiEnabled
                      ? "Chế độ API (Đồng bộ máy chủ)"
                      : "Chế độ Demo (Cục bộ)"}
                  </strong>
                </div>
              </div>
            )}

            {section === "appearance" && (
              <div className="settings-group">
                <ToggleRow
                  id="settings-sidebar-default"
                  label="Mở thanh điều hướng mặc định"
                  description="Áp dụng trạng thái thanh bên khi bạn mở ứng dụng."
                  checked={sidebarDefaultOpen}
                  onChange={(next) => {
                    onChangeSidebarDefault(next)
                    flashSaved()
                  }}
                />
                <p className="settings-note">
                  StudyFlow AI sử dụng giao diện sáng với bảng màu pastel đồng nhất trên toàn bộ ứng dụng.
                </p>
              </div>
            )}

            {section === "notifications" && (
              <div className="settings-group">
                <ToggleRow
                  id="notif-pref-enabled"
                  label="Bật thông báo trong ứng dụng"
                  description="Hiển thị huy hiệu chưa đọc và nhắc nhở trên thanh trên cùng."
                  checked={notificationPrefs.enabled}
                  onChange={(v) => setPref("enabled", v)}
                />
                <div className="settings-divider" />
                <ToggleRow
                  id="notif-pref-24h"
                  label="Nhắc deadline trước 24 giờ"
                  checked={notificationPrefs.deadline24h}
                  disabled={!notificationPrefs.enabled}
                  onChange={(v) => setPref("deadline24h", v)}
                />
                <ToggleRow
                  id="notif-pref-1h"
                  label="Nhắc deadline trước 1 giờ"
                  checked={notificationPrefs.deadline1h}
                  disabled={!notificationPrefs.enabled}
                  onChange={(v) => setPref("deadline1h", v)}
                />
                <ToggleRow
                  id="notif-pref-due"
                  label="Nhắc khi đến hạn nộp bài"
                  checked={notificationPrefs.deadlineDue}
                  disabled={!notificationPrefs.enabled}
                  onChange={(v) => setPref("deadlineDue", v)}
                />
                <ToggleRow
                  id="notif-pref-overdue"
                  label="Nhắc công việc quá hạn"
                  checked={notificationPrefs.deadlineOverdue}
                  disabled={!notificationPrefs.enabled}
                  onChange={(v) => setPref("deadlineOverdue", v)}
                />
                <ToggleRow
                  id="notif-pref-session"
                  label="Nhắc buổi học (trước 15 phút & khi bắt đầu)"
                  checked={notificationPrefs.sessionReminder}
                  disabled={!notificationPrefs.enabled}
                  onChange={(v) => setPref("sessionReminder", v)}
                />
                <ToggleRow
                  id="notif-pref-schedule"
                  label="Thông báo khi cập nhật lịch học"
                  checked={notificationPrefs.scheduleUpdates}
                  disabled={!notificationPrefs.enabled}
                  onChange={(v) => setPref("scheduleUpdates", v)}
                />
                <div className="settings-divider" />
                <div className="settings-group">
                  <h4>Nhắc deadline qua email</h4>
                  <p className="settings-note">
                    {notificationEmailVerified
                      ? `Email nhận thông báo: ${notificationEmail}`
                      : "Cần đăng nhập bằng email đã xác minh để bật nhắc deadline qua email."}
                  </p>
                  <ToggleRow
                    id="notif-email-enabled"
                    label="Bật email nhắc deadline"
                    description="Hoạt động độc lập với thông báo trong ứng dụng."
                    checked={notificationPrefs.email.enabled}
                    disabled={!apiEnabled || !notificationEmailVerified}
                    onChange={(v) =>
                      onUpdateNotificationPrefs({
                        ...notificationPrefs,
                        email: { ...notificationPrefs.email, enabled: v },
                      })
                    }
                  />
                  <ToggleRow
                    id="notif-email-24h"
                    label="Gửi email trước deadline 24 giờ"
                    checked={notificationPrefs.email.deadline24h}
                    disabled={!apiEnabled || !notificationEmailVerified || !notificationPrefs.email.enabled}
                    onChange={(v) =>
                      onUpdateNotificationPrefs({
                        ...notificationPrefs,
                        email: { ...notificationPrefs.email, deadline24h: v },
                      })
                    }
                  />
                  <ToggleRow
                    id="notif-email-1h"
                    label="Gửi email trước deadline 1 giờ"
                    checked={notificationPrefs.email.deadline1h}
                    disabled={!apiEnabled || !notificationEmailVerified || !notificationPrefs.email.enabled}
                    onChange={(v) =>
                      onUpdateNotificationPrefs({
                        ...notificationPrefs,
                        email: { ...notificationPrefs.email, deadline1h: v },
                      })
                    }
                  />
                </div>
              </div>
            )}

            {section === "learning" && (
              <div className="settings-group">
                {!apiEnabled && (
                  <p className="settings-note">
                    Tùy chọn lịch học đồng bộ máy chủ chỉ khả dụng ở chế độ API. Dưới đây là giá trị mặc định tham khảo.
                  </p>
                )}
                <div className="settings-field-grid">
                  <label className="settings-field">
                    <span>Thời lượng tối thiểu mỗi buổi (phút)</span>
                    <input
                      type="number"
                      min={15}
                      max={180}
                      step={5}
                      disabled={!apiEnabled || savingPolicy}
                      value={policyForm.min_block_minutes}
                      onChange={(e) =>
                        setPolicyForm((prev) => ({
                          ...prev,
                          min_block_minutes: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </label>
                  <label className="settings-field">
                    <span>Thời lượng tối đa mỗi buổi (phút)</span>
                    <input
                      type="number"
                      min={15}
                      max={240}
                      step={5}
                      disabled={!apiEnabled || savingPolicy}
                      value={policyForm.max_block_minutes}
                      onChange={(e) =>
                        setPolicyForm((prev) => ({
                          ...prev,
                          max_block_minutes: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </label>
                  <label className="settings-field">
                    <span>Thời gian nghỉ giữa buổi (phút)</span>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      step={5}
                      disabled={!apiEnabled || savingPolicy}
                      value={policyForm.break_minutes}
                      onChange={(e) =>
                        setPolicyForm((prev) => ({
                          ...prev,
                          break_minutes: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </label>
                  <label className="settings-field">
                    <span>Giới hạn học mỗi ngày (phút)</span>
                    <input
                      type="number"
                      min={30}
                      max={720}
                      step={15}
                      disabled={!apiEnabled || savingPolicy}
                      value={policyForm.max_daily_minutes}
                      onChange={(e) =>
                        setPolicyForm((prev) => ({
                          ...prev,
                          max_daily_minutes: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </label>
                </div>

                <ToggleRow
                  id="learning-short-final"
                  label="Cho phép buổi cuối ngắn hơn mức tối thiểu"
                  description="Giúp hoàn tất phần thời lượng còn lại của công việc."
                  checked={policyForm.allow_short_final_block}
                  disabled={!apiEnabled || savingPolicy}
                  onChange={(v) =>
                    setPolicyForm((prev) => ({
                      ...prev,
                      allow_short_final_block: v,
                    }))
                  }
                />

                {policyFeedback && (
                  <p
                    className={`settings-feedback is-${policyFeedback.kind}`}
                    role={policyFeedback.kind === "error" ? "alert" : "status"}
                  >
                    {policyFeedback.text}
                  </p>
                )}

                {apiEnabled && (
                  <div className="settings-actions">
                    <button
                      type="button"
                      className="button secondary"
                      disabled={!policyDirty || savingPolicy}
                      onClick={() => {
                        setPolicyForm(initialPolicy)
                        setPolicyFeedback(null)
                      }}
                    >
                      Hoàn tác
                    </button>
                    <button
                      type="button"
                      className="button primary"
                      disabled={!policyDirty || savingPolicy}
                      onClick={() => void handleSavePolicy()}
                    >
                      {savingPolicy ? "Đang lưu…" : "Lưu tùy chọn học tập"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {section === "shortcuts" && (
              <div className="settings-group">
                <div className="settings-shortcut-row">
                  <span>Thu gọn hoặc mở thanh điều hướng</span>
                  <span className="settings-kbd-group">
                    <kbd>Ctrl</kbd> + <kbd>B</kbd>
                    <span className="settings-kbd-sep">/</span>
                    <kbd>⌘</kbd> + <kbd>B</kbd>
                  </span>
                </div>
                <div className="settings-shortcut-row">
                  <span>Đóng hộp thoại hoặc bảng thông báo</span>
                  <kbd>Esc</kbd>
                </div>
                <div className="settings-shortcut-row">
                  <span>Gửi lệnh trong Trợ lý AI và Planner</span>
                  <kbd>Enter</kbd>
                </div>
                <div className="settings-shortcut-row">
                  <span>Xuống dòng trong khung nhập liệu</span>
                  <span className="settings-kbd-group">
                    <kbd>Shift</kbd> + <kbd>Enter</kbd>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>
  )
}
