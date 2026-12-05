from __future__ import annotations

import unittest
from unittest.mock import patch
from datetime import datetime, timezone

import httpx

from backend.app.notifications.email_service import (
    EmailPayload,
    ResendEmailProvider,
    SmtpEmailProvider,
)
from backend.app.notifications.templates import (
    format_remaining_vietnam,
    format_vietnam_deadline,
    render_deadline_reminder_email,
)


class EmailTemplateTests(unittest.TestCase):
    def test_renders_24h_vietnamese_template_and_escapes_html(self) -> None:
        deadline = datetime(2026, 12, 6, 10, 30, tzinfo=timezone.utc)  # 17:30 +07:00
        rendered = render_deadline_reminder_email(
            task_title="Nộp bài <script>alert(1)</script> Giải tích",
            threshold="24h",
            deadline_at=deadline,
            deadline_precision="DATETIME",
            deadline_date=None,
            remaining_seconds=23 * 3600 + 15 * 60,
            app_base_url="http://localhost:5173/",
        )
        self.assertIn("Deadline trong 24 giờ tới", rendered.subject)
        self.assertIn("17:30, 06/12/2026 (GMT+7)", rendered.html_body)
        self.assertIn("Còn 23 giờ 15 phút", rendered.html_body)
        self.assertNotIn("<script>", rendered.html_body)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", rendered.html_body)
        self.assertIn("Cài đặt &gt; Thông báo", rendered.html_body)
        self.assertIn("Cài đặt > Thông báo", rendered.text_body)

    def test_renders_1h_date_precision(self) -> None:
        deadline = datetime(2026, 12, 6, 16, 59, 59, tzinfo=timezone.utc)
        rendered = render_deadline_reminder_email(
            task_title="Ôn tập CTDL",
            threshold="1h",
            deadline_at=deadline,
            deadline_precision="DATE",
            deadline_date="2026-12-06",
            remaining_seconds=45 * 60,
            app_base_url="http://localhost:5173",
        )
        self.assertIn("Sắp đến hạn nộp bài", rendered.subject)
        self.assertIn("nằm trong vòng 1 giờ tới", rendered.html_body)
        self.assertIn("nằm trong vòng 1 giờ tới", rendered.text_body)
        self.assertIn("Hết ngày 06/12/2026 (GMT+7)", rendered.html_body)
        self.assertIn("Còn 45 phút", rendered.text_body)

    def test_format_helpers(self) -> None:
        self.assertEqual(format_remaining_vietnam(0), "Đã đến hạn")
        self.assertEqual(format_remaining_vietnam(3600), "Còn 1 giờ")
        dt = datetime(2026, 12, 5, 12, 0, tzinfo=timezone.utc)
        self.assertEqual(
            format_vietnam_deadline(dt, "DATETIME", None),
            "19:00, 05/12/2026 (GMT+7)",
        )


class EmailProviderTests(unittest.TestCase):
    def _payload(self) -> EmailPayload:
        return EmailPayload(
            to_email="student@example.com",
            subject="[StudyFlow AI] Test",
            html_body="<p>Xin chào</p>",
            text_body="Xin chào",
            idempotency_key="rem:u1:t1:24h:2026-12-06",
        )

    def test_resend_success_sends_idempotency_key(self) -> None:
        seen_headers: dict[str, str] = {}

        def handler(request: httpx.Request) -> httpx.Response:
            seen_headers.update(dict(request.headers))
            return httpx.Response(200, json={"id": "re_123"})

        provider = ResendEmailProvider(
            "re_test_key",
            "StudyFlow AI <noreply@studyflow.ai>",
            transport=httpx.MockTransport(handler),
        )
        res = provider.send(self._payload())
        self.assertEqual(res.status, "SENT")
        self.assertEqual(res.provider_message_id, "re_123")
        self.assertEqual(
            seen_headers.get("idempotency-key"),
            "rem:u1:t1:24h:2026-12-06",
        )

    def test_resend_5xx_returns_ambiguous(self) -> None:
        provider = ResendEmailProvider(
            "re_test_key",
            "StudyFlow AI <noreply@studyflow.ai>",
            transport=httpx.MockTransport(
                lambda _: httpx.Response(503, text="upstream busy")
            ),
        )
        res = provider.send(self._payload())
        self.assertEqual(res.status, "AMBIGUOUS")
        self.assertEqual(res.error_code, "HTTP_503")

    def test_resend_4xx_returns_failed(self) -> None:
        provider = ResendEmailProvider(
            "re_test_key",
            "StudyFlow AI <noreply@studyflow.ai>",
            transport=httpx.MockTransport(
                lambda _: httpx.Response(422, text="invalid email")
            ),
        )
        res = provider.send(self._payload())
        self.assertEqual(res.status, "FAILED")
        self.assertEqual(res.error_code, "HTTP_422")

    def test_smtp_connection_failure_returns_failed(self) -> None:
        provider = SmtpEmailProvider("127.0.0.1", 59999, "noreply@studyflow.local", timeout=0.5)
        with patch("backend.app.notifications.email_service.smtplib.SMTP", side_effect=ConnectionRefusedError):
            res = provider.send(self._payload())
        self.assertEqual(res.status, "FAILED")
        self.assertEqual(res.error_code, "SMTP_ERROR")
