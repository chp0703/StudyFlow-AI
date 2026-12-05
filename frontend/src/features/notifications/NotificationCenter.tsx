import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import {
  AlarmClock,
  AlertTriangle,
  Bell,
  BookOpenCheck,
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCheck,
  CircleDot,
  Clock3,
  MoreHorizontal,
  RefreshCw,
  Settings,
  Trash2,
  X,
} from "lucide-react"
import {
  filterNotifications,
  formatRelativeTime,
  groupNotifications,
} from "./notificationEngine"
import type {
  AppNotification,
  NotificationFilter,
  NotificationKind,
} from "./types"

type NotificationCenterProps = {
  open: boolean
  panelId: string
  anchorRef: RefObject<HTMLButtonElement | null>
  notifications: AppNotification[]
  unreadCount: number
  nowMs: number
  notificationsEnabled?: boolean
  hasClearable?: boolean
  loading?: boolean
  error?: string
  onRetry?: () => void
  onClose: (restoreFocus?: boolean) => void
  onSelect: (item: AppNotification) => void
  onToggleRead: (id: string) => void
  onMarkAllRead: () => void
  onClearAll: () => void
  onOpenSettings?: () => void
  onSnooze: (id: string, minutes: number) => void
  onDismiss: (id: string) => void
}

const FILTERS: { value: NotificationFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "unread", label: "Chưa đọc" },
  { value: "deadline", label: "Deadline" },
]

function CategoryIcon({ kind }: { kind: NotificationKind }) {
  switch (kind) {
    case "deadline_24h":
      return <CalendarClock size={18} aria-hidden="true" />
    case "deadline_1h":
      return <Clock3 size={18} aria-hidden="true" />
    case "deadline_due":
    case "deadline_overdue":
      return <AlertTriangle size={18} aria-hidden="true" />
    case "session_15m":
    case "session_start":
      return <BookOpenCheck size={18} aria-hidden="true" />
    case "schedule_updated":
      return <CalendarCheck2 size={18} aria-hidden="true" />
  }
}

export default function NotificationCenter({
  open,
  panelId,
  anchorRef,
  notifications,
  unreadCount,
  nowMs,
  notificationsEnabled = true,
  hasClearable = false,
  loading = false,
  error = "",
  onRetry,
  onClose,
  onSelect,
  onToggleRead,
  onMarkAllRead,
  onClearAll,
  onOpenSettings,
  onSnooze,
  onDismiss,
}: NotificationCenterProps) {
  const [filter, setFilter] = useState<NotificationFilter>("all")
  const [snoozeMenuId, setSnoozeMenuId] = useState<string | null>(null)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [coords, setCoords] = useState<{ top: number; right: number }>({
    top: 66,
    right: 24,
  })
  const panelRef = useRef<HTMLDivElement>(null)

  const updatePosition = () => {
    const anchor = anchorRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const top = Math.min(rect.bottom + 8, window.innerHeight - 120)
    const right = Math.max(12, window.innerWidth - rect.right)
    setCoords({ top, right })
  }

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    window.addEventListener("resize", updatePosition)
    window.addEventListener("scroll", updatePosition, true)
    return () => {
      window.removeEventListener("resize", updatePosition)
      window.removeEventListener("scroll", updatePosition, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) {
      setSnoozeMenuId(null)
      setHeaderMenuOpen(false)
      setConfirmClearOpen(false)
      return
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        if (confirmClearOpen) {
          setConfirmClearOpen(false)
        } else if (headerMenuOpen) {
          setHeaderMenuOpen(false)
        } else if (snoozeMenuId) {
          setSnoozeMenuId(null)
        } else {
          onClose(true)
        }
      }
    }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (panelRef.current?.contains(target)) return
      if (anchorRef.current?.contains(target)) return
      onClose(false)
    }
    window.addEventListener("keydown", onKeyDown)
    document.addEventListener("pointerdown", onPointerDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      document.removeEventListener("pointerdown", onPointerDown)
    }
  }, [open, snoozeMenuId, headerMenuOpen, confirmClearOpen, onClose, anchorRef])

  const filtered = useMemo(
    () => filterNotifications(notifications, filter),
    [notifications, filter],
  )

  const groups = useMemo(
    () => groupNotifications(filtered, nowMs),
    [filtered, nowMs],
  )

  if (!open) return null

  const content = (
    <>
      <div
        className="notif-mobile-backdrop"
        aria-hidden="true"
        onClick={() => onClose(false)}
      />
      <section
        ref={panelRef}
        id={panelId}
        className="notif-popover"
        role="region"
        aria-label="Trung tâm thông báo"
        style={{
          ["--notif-top" as string]: `${coords.top}px`,
          ["--notif-right" as string]: `${coords.right}px`,
        }}
      >
        <header className="notif-header">
          <div className="notif-header-main">
            <div className="notif-title-row">
              <h2>Thông báo</h2>
              {unreadCount > 0 && (
                <span
                  className="notif-unread-pill"
                  aria-label={`${unreadCount} chưa đọc`}
                >
                  {unreadCount} mới
                </span>
              )}
            </div>
            <p className="notif-subtitle">Cập nhật tiến độ học tập của bạn</p>
          </div>
          <div className="notif-header-actions">
            <button
              type="button"
              className="notif-header-btn"
              aria-label="Đánh dấu tất cả đã đọc"
              title="Đánh dấu tất cả đã đọc"
              disabled={unreadCount === 0}
              onClick={onMarkAllRead}
            >
              <CheckCheck size={16} aria-hidden="true" />
            </button>
            {onOpenSettings && (
              <button
                type="button"
                className="notif-header-btn"
                aria-label="Cài đặt thông báo"
                title="Cài đặt thông báo"
                onClick={onOpenSettings}
              >
                <Settings size={16} aria-hidden="true" />
              </button>
            )}
            <div className="notif-header-menu-wrap">
              <button
                type="button"
                className={`notif-header-btn${headerMenuOpen ? " is-active" : ""}`}
                aria-label="Tùy chọn thông báo"
                aria-expanded={headerMenuOpen}
                title="Tùy chọn"
                onClick={() => {
                  setHeaderMenuOpen((v) => !v)
                  setConfirmClearOpen(false)
                }}
              >
                <MoreHorizontal size={16} aria-hidden="true" />
              </button>
              {headerMenuOpen && (
                <div
                  className="notif-header-menu"
                  role="group"
                  aria-label="Tác vụ thông báo"
                >
                  <button
                    type="button"
                    className="notif-header-menu-item"
                    disabled={unreadCount === 0}
                    onClick={() => {
                      setHeaderMenuOpen(false)
                      onMarkAllRead()
                    }}
                  >
                    <CheckCheck size={14} aria-hidden="true" />
                    <span>Đánh dấu tất cả đã đọc</span>
                  </button>
                  <button
                    type="button"
                    className="notif-header-menu-item is-destructive"
                    disabled={!hasClearable}
                    onClick={() => {
                      setHeaderMenuOpen(false)
                      setConfirmClearOpen(true)
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>Xóa tất cả thông báo</span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="notif-header-btn"
              aria-label="Đóng thông báo"
              title="Đóng"
              onClick={() => onClose(true)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </header>

        {confirmClearOpen && (
          <div
            className="notif-confirm-bar"
            role="alertdialog"
            aria-label="Xác nhận xóa tất cả thông báo"
          >
            <div className="notif-confirm-copy">
              <strong>Xóa tất cả thông báo?</strong>
              <span>Không xóa công việc hay lịch học của bạn.</span>
            </div>
            <div className="notif-confirm-actions">
              <button
                type="button"
                className="notif-confirm-cancel"
                onClick={() => setConfirmClearOpen(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="notif-confirm-danger"
                onClick={() => {
                  setConfirmClearOpen(false)
                  onClearAll()
                }}
              >
                Xóa tất cả
              </button>
            </div>
          </div>
        )}

        <div className="notif-tabs" role="tablist" aria-label="Lọc thông báo">
          {FILTERS.map((tab) => {
            const active = filter === tab.value
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                className={`notif-tab${active ? " is-active" : ""}`}
                onClick={() => setFilter(tab.value)}
              >
                {tab.label}
                {tab.value === "unread" && unreadCount > 0 && (
                  <span className="notif-tab-count">{unreadCount}</span>
                )}
              </button>
            )
          })}
        </div>

        <div className="notif-body">
          {error && (
            <div className="notif-error-box" role="alert">
              <span>{error}</span>
              {onRetry && (
                <button
                  type="button"
                  className="notif-retry-btn"
                  onClick={onRetry}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              )}
            </div>
          )}

          {loading && notifications.length === 0 ? (
            <div
              className="notif-skeleton-list"
              aria-busy="true"
              aria-label="Đang tải thông báo"
            >
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="notif-skeleton-row">
                  <div className="notif-skeleton-icon" />
                  <div className="notif-skeleton-lines">
                    <div className="notif-skeleton-line is-title" />
                    <div className="notif-skeleton-line is-sub" />
                  </div>
                </div>
              ))}
            </div>
          ) : !error && groups.length === 0 ? (
            <div className="notif-empty">
              <div className="notif-empty-icon" aria-hidden="true">
                <Bell size={22} />
              </div>
              {!notificationsEnabled ? (
                <>
                  <p className="notif-empty-title">
                    Thông báo trong ứng dụng đang tắt.
                  </p>
                  <p className="notif-empty-desc">
                    Bật lại trong phần Cài đặt để nhận nhắc nhở deadline và buổi học.
                  </p>
                  {onOpenSettings && (
                    <button
                      type="button"
                      className="notif-empty-settings-btn"
                      onClick={onOpenSettings}
                    >
                      Mở cài đặt thông báo
                    </button>
                  )}
                </>
              ) : filter === "unread" ? (
                <p className="notif-empty-title">
                  Bạn không còn thông báo chưa đọc.
                </p>
              ) : filter === "deadline" ? (
                <p className="notif-empty-title">
                  Không có nhắc nhở deadline nào.
                </p>
              ) : (
                <>
                  <p className="notif-empty-title">Bạn đã cập nhật mọi thứ!</p>
                  <p className="notif-empty-desc">
                    Thông báo về deadline và lịch học sẽ xuất hiện tại đây.
                  </p>
                </>
              )}
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.key} className="notif-group">
                <div className="notif-group-label">{group.label}</div>
                <ul className="notif-list">
                  {group.items.map((item) => {
                    const snoozeOpen = snoozeMenuId === item.id
                    return (
                      <li
                        key={item.id}
                        className={`notif-item${
                          item.read ? " is-read" : " is-unread"
                        }`}
                      >
                        <button
                          type="button"
                          className="notif-item-main"
                          onClick={() => onSelect(item)}
                        >
                          <span
                            className={`notif-item-icon is-${item.severity}`}
                            aria-hidden="true"
                          >
                            <CategoryIcon kind={item.kind} />
                          </span>
                          <span className="notif-item-content">
                            <span className="notif-item-top">
                              <span className="notif-item-title">
                                {item.title}
                              </span>
                              <span className="notif-item-time">
                                {formatRelativeTime(item.timestampMs, nowMs)}
                              </span>
                            </span>
                            <span
                              className="notif-item-subject"
                              title={item.subject}
                            >
                              {item.subject}
                            </span>
                            <span className="notif-item-meta">
                              <span
                                className={`notif-item-badge is-${item.severity}`}
                              >
                                {item.detail}
                              </span>
                              {item.exactTimeLabel && (
                                <span className="notif-item-exact">
                                  {item.exactTimeLabel}
                                </span>
                              )}
                            </span>
                          </span>
                          {!item.read && (
                            <span
                              className="notif-unread-dot"
                              aria-label="Chưa đọc"
                            />
                          )}
                        </button>

                        <div className="notif-item-actions">
                          <button
                            type="button"
                            className="notif-action-btn"
                            aria-label={
                              item.read
                                ? "Đánh dấu chưa đọc"
                                : "Đánh dấu đã đọc"
                            }
                            title={
                              item.read
                                ? "Đánh dấu chưa đọc"
                                : "Đánh dấu đã đọc"
                            }
                            onClick={() => onToggleRead(item.id)}
                          >
                            {item.read ? (
                              <CircleDot size={14} aria-hidden="true" />
                            ) : (
                              <Check size={14} aria-hidden="true" />
                            )}
                          </button>

                          {item.snoozable && (
                            <div className="notif-snooze-wrap">
                              <button
                                type="button"
                                className={`notif-action-btn${
                                  snoozeOpen ? " is-active" : ""
                                }`}
                                aria-label="Nhắc lại sau"
                                aria-expanded={snoozeOpen}
                                title="Nhắc lại sau"
                                onClick={() =>
                                  setSnoozeMenuId((cur) =>
                                    cur === item.id ? null : item.id,
                                  )
                                }
                              >
                                <AlarmClock size={14} aria-hidden="true" />
                              </button>
                              {snoozeOpen && (
                                <div
                                  className="notif-snooze-menu"
                                  role="group"
                                  aria-label="Chọn thời gian nhắc lại"
                                >
                                  <button
                                    type="button"
                                    className="notif-snooze-option"
                                    onClick={() => {
                                      setSnoozeMenuId(null)
                                      onSnooze(item.id, 15)
                                    }}
                                  >
                                    Nhắc lại sau 15 phút
                                  </button>
                                  <button
                                    type="button"
                                    className="notif-snooze-option"
                                    onClick={() => {
                                      setSnoozeMenuId(null)
                                      onSnooze(item.id, 60)
                                    }}
                                  >
                                    Nhắc lại sau 1 giờ
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            className="notif-action-btn"
                            aria-label="Ẩn thông báo"
                            title="Ẩn thông báo"
                            onClick={() => {
                              setSnoozeMenuId(null)
                              onDismiss(item.id)
                            }}
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))
          )}
        </div>
      </section>
    </>
  )

  return typeof document !== "undefined"
    ? createPortal(content, document.body)
    : content
}
