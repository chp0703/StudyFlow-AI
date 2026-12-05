"""Deterministic Vietnamese email templates for deadline reminders."""

from __future__ import annotations

import html
from dataclasses import dataclass
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


@dataclass(frozen=True)
class RenderedReminderEmail:
    subject: str
    html_body: str
    text_body: str


def format_vietnam_deadline(
    deadline_at: datetime,
    precision: str,
    deadline_date: str | None = None,
) -> str:
    if precision == "DATE" and deadline_date:
        parts = deadline_date.split("-")
        if len(parts) == 3:
            return f"Hết ngày {parts[2]}/{parts[1]}/{parts[0]} (GMT+7)"
    local_dt = deadline_at.astimezone(VN_TZ)
    return local_dt.strftime("%H:%M, %d/%m/%Y (GMT+7)")


def format_remaining_vietnam(remaining_seconds: float) -> str:
    if remaining_seconds <= 0:
        return "Đã đến hạn"
    total_minutes = max(1, int(round(remaining_seconds / 60)))
    hours, minutes = divmod(total_minutes, 60)
    if hours >= 24:
        days = hours // 24
        rem_hours = hours % 24
        if rem_hours > 0:
            return f"Còn {days} ngày {rem_hours} giờ"
        return f"Còn {days} ngày"
    if hours > 0:
        if minutes > 0:
            return f"Còn {hours} giờ {minutes} phút"
        return f"Còn {hours} giờ"
    return f"Còn {minutes} phút"


def render_deadline_reminder_email(
    *,
    task_title: str,
    threshold: str,
    deadline_at: datetime,
    deadline_precision: str,
    deadline_date: str | None,
    remaining_seconds: float,
    app_base_url: str,
) -> RenderedReminderEmail:
    """Render deterministic Vietnamese HTML and plain-text email."""
    if threshold == "24h":
        heading = "Deadline trong 24 giờ tới"
        badge_text = "Nhắc trước 24 giờ"
        badge_bg = "#fff8f0"
        badge_fg = "#b45309"
        intro = "Bạn có một công việc học tập sắp đến hạn trong vòng 24 giờ tới."
    else:
        heading = "Sắp đến hạn nộp bài"
        badge_text = "Nhắc trước 1 giờ"
        badge_bg = "#fff0f2"
        badge_fg = "#b81d36"
        intro = "Deadline của công việc học tập này nằm trong vòng 1 giờ tới."

    deadline_str = format_vietnam_deadline(
        deadline_at, deadline_precision, deadline_date
    )
    remaining_str = format_remaining_vietnam(remaining_seconds)
    planner_url = f"{app_base_url.rstrip('/')}/"
    escaped_title = html.escape(task_title, quote=True)
    escaped_deadline = html.escape(deadline_str, quote=True)
    escaped_remaining = html.escape(remaining_str, quote=True)
    escaped_url = html.escape(planner_url, quote=True)

    subject = f"[StudyFlow AI] {heading}: {task_title}"

    text_body = (
        f"StudyFlow AI — {heading}\n\n"
        f"{intro}\n\n"
        f"Công việc: {task_title}\n"
        f"Hạn hoàn thành: {deadline_str}\n"
        f"Thời gian còn lại: {remaining_str}\n\n"
        f"Mở StudyFlow AI để xem chi tiết: {planner_url}\n\n"
        "---\n"
        "Bạn nhận được email này vì đã bật nhắc nhở deadline qua email trong StudyFlow AI.\n"
        "Để tắt hoặc thay đổi tần suất nhắc, hãy mở Cài đặt > Thông báo trong ứng dụng."
    )

    html_body = f"""<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{html.escape(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f5f7ff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#27213e;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f5f7ff;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e7dff0;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:20px 24px;background:linear-gradient(115deg,#4e469d,#663eb0 58%,#913f79);color:#ffffff;">
                <div style="font-size:15px;font-weight:700;letter-spacing:-0.2px;">StudyFlow AI</div>
                <div style="font-size:12px;opacity:0.88;margin-top:2px;">Trợ lý lập kế hoạch học tập</div>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:{badge_bg};color:{badge_fg};font-size:12px;font-weight:600;">
                  {badge_text}
                </span>
                <h1 style="margin:12px 0 8px;font-size:20px;line-height:1.3;color:#27213e;">
                  {heading}
                </h1>
                <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#615b74;">
                  {intro}
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f6f7fc;border:1px solid #e7dff0;border-radius:12px;padding:16px;">
                  <tr>
                    <td style="padding:0 0 10px;">
                      <div style="font-size:11.5px;font-weight:600;color:#615b74;text-transform:uppercase;letter-spacing:0.04em;">Công việc</div>
                      <div style="font-size:15px;font-weight:600;color:#27213e;margin-top:3px;">{escaped_title}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:0 0 8px;">
                      <div style="font-size:12.5px;color:#615b74;">Hạn hoàn thành: <strong style="color:#27213e;">{escaped_deadline}</strong></div>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <div style="font-size:12.5px;color:#615b74;">Thời gian còn lại: <strong style="color:{badge_fg};">{escaped_remaining}</strong></div>
                    </td>
                  </tr>
                </table>
                <div style="margin-top:22px;">
                  <a href="{escaped_url}" style="display:inline-block;padding:11px 20px;border-radius:10px;background-color:#5846aa;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
                    Mở StudyFlow AI
                  </a>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 24px;border-top:1px solid #e7dff0;background-color:#fbfbff;font-size:12px;line-height:1.5;color:#615b74;">
                Bạn nhận được email này vì đã bật nhắc nhở deadline qua email trong StudyFlow AI. Để tắt hoặc điều chỉnh, hãy mở <strong>Cài đặt &gt; Thông báo</strong> trong ứng dụng.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>"""

    return RenderedReminderEmail(
        subject=subject,
        html_body=html_body,
        text_body=text_body,
    )
