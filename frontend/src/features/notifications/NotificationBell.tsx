import { forwardRef } from "react"
import { Bell } from "lucide-react"
import { formatBadgeCount } from "./notificationEngine"

type NotificationBellProps = {
  unreadCount: number
  open: boolean
  pulse: boolean
  panelId: string
  onToggle: () => void
}

const NotificationBell = forwardRef<HTMLButtonElement, NotificationBellProps>(
  function NotificationBell(
    { unreadCount, open, pulse, panelId, onToggle },
    ref,
  ) {
    const badge = formatBadgeCount(unreadCount)
    const label =
      unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : "Thông báo"

    return (
      <button
        ref={ref}
        type="button"
        className={`button icon-button notification notif-bell-btn${
          open ? " is-open" : ""
        }${pulse ? " is-pulsing" : ""}`}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={label}
        onClick={onToggle}
      >
        <Bell aria-hidden="true" size={17} />
        {badge && (
          <span className="notif-bell-badge" aria-hidden="true">
            {badge}
          </span>
        )}
      </button>
    )
  },
)

export default NotificationBell
