"""Hàm tạo ứng dụng. Ba transport và đồng hồ có thể truyền vào để test chỉ mô phỏng HTTP ra ngoài."""

from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime, timezone

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from .api.v1.routes import Api, fallback_response
from .clients.rpc import RpcClient
from .core.config import Settings
from .core.security import JwtVerifier
from .nlu.extractor import DeepSeekExtractor, UnavailableExtractor
from .ingestion.service import SourceExtractor
from .assessment.questions import DeepSeekQuestionGenerator
from .learning.answer import DeepSeekLearningModel
from .notifications.delivery_store import PostgresReminderStore
from .notifications.email_service import ResendEmailProvider, SmtpEmailProvider
from .notifications.worker import EmailReminderWorker


def create_app(settings: Settings | None = None, *, rpc_transport: httpx.BaseTransport | None = None,
               llm_transport: httpx.BaseTransport | None = None, jwks_transport: httpx.BaseTransport | None = None,
               clock=None, extractor=None, question_generator=None, learning_indexer=None,
               learning_embedder=None, learning_model=None) -> FastAPI:
    settings = settings or Settings.from_env()
    clock = clock or (lambda: datetime.now(timezone.utc))

    worker: EmailReminderWorker | None = None
    if settings.email_reminders_enabled and settings.email_database_url:
        provider = (
            ResendEmailProvider(settings.resend_api_key, settings.email_from)
            if settings.email_provider == "resend"
            else SmtpEmailProvider(
                settings.email_smtp_host, settings.email_smtp_port, settings.email_from
            )
        )
        worker = EmailReminderWorker(
            store=PostgresReminderStore(settings.email_database_url),
            provider=provider,
            app_base_url=settings.app_base_url,
            interval_seconds=settings.email_worker_interval_seconds,
            batch_size=settings.email_worker_batch_size,
            clock=clock,
        )

    @asynccontextmanager
    async def _lifespan(_app: FastAPI):
        if worker is not None:
            worker.start()
        try:
            yield
        finally:
            if worker is not None:
                worker.stop()

    app = FastAPI(
        title="StudyFlow F1 API",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=_lifespan,
    )
    if extractor is None:
        extractor = (DeepSeekExtractor(settings.deepseek_base_url, settings.deepseek_api_key, settings.deepseek_model, llm_transport)
                     if settings.deepseek_api_key else UnavailableExtractor())
    if question_generator is None:
        question_generator = DeepSeekQuestionGenerator(
            settings.deepseek_base_url,
            settings.deepseek_api_key,
            settings.deepseek_model,
            llm_transport,
            timeout_seconds=settings.question_model_timeout_seconds,
            max_tokens=settings.question_max_tokens,
            max_input_chars=settings.question_max_input_chars,
            max_context_chunks=settings.question_max_context_chunks,
            max_response_bytes=settings.question_max_response_bytes,
        )
    if learning_model is None:
        learning_model = DeepSeekLearningModel(
            settings.deepseek_base_url,
            settings.deepseek_api_key,
            settings.deepseek_model,
            llm_transport,
            timeout_seconds=settings.learning_model_timeout_seconds,
            max_tokens=settings.learning_max_tokens,
            max_response_bytes=settings.learning_max_response_bytes,
        )
    api = Api(settings, RpcClient(settings, rpc_transport, clock), JwtVerifier(settings, jwks_transport, clock), clock, extractor,
              SourceExtractor(settings.deepseek_base_url, settings.deepseek_api_key, settings.ingestion_model, llm_transport),
              question_generator=question_generator, learning_indexer=learning_indexer,
              learning_embedder=learning_embedder, learning_model=learning_model)
    app.state.llm_transport = llm_transport  # được dùng ở bước trích xuất
    api.register(app)

    @app.exception_handler(StarletteHTTPException)
    async def _not_found(request, exc):  # dùng cấu trúc lỗi theo danh mục thay cho mặc định của framework
        return fallback_response(request, exc.status_code)

    app.add_middleware(
        CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Idempotency-Key", "Content-Type"],
        expose_headers=["X-Request-ID", "Idempotency-Replayed", "Retry-After"], max_age=600)
    return app
