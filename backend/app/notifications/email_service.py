"""Email delivery providers (SMTP/Mailpit for local, Resend for production)."""

from __future__ import annotations

import smtplib
from dataclasses import dataclass
from email.message import EmailMessage as MimeEmailMessage
from typing import Protocol

import httpx


@dataclass(frozen=True)
class EmailPayload:
    to_email: str
    subject: str
    html_body: str
    text_body: str
    idempotency_key: str


@dataclass(frozen=True)
class EmailDeliveryResult:
    provider: str
    status: str  # "SENT" | "AMBIGUOUS" | "FAILED"
    provider_message_id: str | None = None
    error_code: str | None = None
    error_message: str | None = None


class EmailProvider(Protocol):
    name: str

    def send(self, payload: EmailPayload) -> EmailDeliveryResult: ...


class SmtpEmailProvider:
    """SMTP provider for local Mailpit/Inbucket testing."""

    name = "smtp"

    def __init__(self, host: str, port: int, from_email: str, timeout: float = 10.0):
        self.host = host
        self.port = port
        self.from_email = from_email
        self.timeout = timeout

    def send(self, payload: EmailPayload) -> EmailDeliveryResult:
        msg = MimeEmailMessage()
        msg["From"] = self.from_email
        msg["To"] = payload.to_email
        msg["Subject"] = payload.subject
        msg["X-Idempotency-Key"] = payload.idempotency_key
        msg.set_content(payload.text_body)
        msg.add_alternative(payload.html_body, subtype="html")
        try:
            with smtplib.SMTP(self.host, self.port, timeout=self.timeout) as client:
                client.send_message(msg)
            return EmailDeliveryResult(
                provider=self.name,
                status="SENT",
                provider_message_id=payload.idempotency_key,
            )
        except (
            smtplib.SMTPConnectError,
            smtplib.SMTPAuthenticationError,
            smtplib.SMTPRecipientsRefused,
            smtplib.SMTPSenderRefused,
            ConnectionRefusedError,
        ) as exc:
            return EmailDeliveryResult(
                provider=self.name,
                status="FAILED",
                error_code="SMTP_ERROR",
                error_message=str(exc)[:240],
            )
        except (smtplib.SMTPException, TimeoutError, OSError) as exc:
            return EmailDeliveryResult(
                provider=self.name,
                status="AMBIGUOUS",
                error_code="SMTP_AMBIGUOUS",
                error_message=str(exc)[:240],
            )


class ResendEmailProvider:
    """Resend HTTP API provider with Idempotency-Key support."""

    name = "resend"

    def __init__(
        self,
        api_key: str,
        from_email: str,
        *,
        base_url: str = "https://api.resend.com",
        transport: httpx.BaseTransport | None = None,
        timeout: float = 10.0,
    ):
        self.api_key = api_key
        self.from_email = from_email
        self.base_url = base_url.rstrip("/")
        self.transport = transport
        self.timeout = timeout

    def send(self, payload: EmailPayload) -> EmailDeliveryResult:
        if not self.api_key:
            return EmailDeliveryResult(
                provider=self.name,
                status="FAILED",
                error_code="MISSING_API_KEY",
                error_message="RESEND_API_KEY is not configured.",
            )
        try:
            with httpx.Client(transport=self.transport, timeout=self.timeout) as client:
                resp = client.post(
                    f"{self.base_url}/emails",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Idempotency-Key": payload.idempotency_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": self.from_email,
                        "to": [payload.to_email],
                        "subject": payload.subject,
                        "html": payload.html_body,
                        "text": payload.text_body,
                    },
                )
            if 200 <= resp.status_code < 300:
                data = resp.json() if resp.content else {}
                return EmailDeliveryResult(
                    provider=self.name,
                    status="SENT",
                    provider_message_id=data.get("id"),
                )
            if resp.status_code >= 500 or resp.status_code == 429:
                return EmailDeliveryResult(
                    provider=self.name,
                    status="AMBIGUOUS",
                    error_code=f"HTTP_{resp.status_code}",
                    error_message=resp.text[:240],
                )
            return EmailDeliveryResult(
                provider=self.name,
                status="FAILED",
                error_code=f"HTTP_{resp.status_code}",
                error_message=resp.text[:240],
            )
        except httpx.TimeoutException as exc:
            return EmailDeliveryResult(
                provider=self.name,
                status="AMBIGUOUS",
                error_code="TIMEOUT",
                error_message=str(exc)[:240],
            )
        except httpx.HTTPError as exc:
            return EmailDeliveryResult(
                provider=self.name,
                status="FAILED",
                error_code="HTTP_ERROR",
                error_message=str(exc)[:240],
            )
