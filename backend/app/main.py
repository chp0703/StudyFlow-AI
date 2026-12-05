"""Hàm tạo ứng dụng. Ba transport và đồng hồ có thể truyền vào để test chỉ mô phỏng HTTP ra ngoài."""

from __future__ import annotations

import contextlib
import logging
import threading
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
from .learning.embedding import get_embedding_model

log = logging.getLogger(__name__)


def _warm_embedding_model() -> None:
    try:
        get_embedding_model()
    except Exception:  # best-effort: the first upload loads the model lazily and reports its own error
        log.warning("Embedding model warm-up failed")


def create_app(settings: Settings | None = None, *, rpc_transport: httpx.BaseTransport | None = None,
               llm_transport: httpx.BaseTransport | None = None, jwks_transport: httpx.BaseTransport | None = None,
               clock=None, extractor=None, question_generator=None, learning_indexer=None,
               learning_embedder=None, learning_model=None) -> FastAPI:
    settings = settings or Settings.from_env()
    clock = clock or (lambda: datetime.now(timezone.utc))
    warm_model = learning_indexer is None and learning_embedder is None

    @contextlib.asynccontextmanager
    async def lifespan(_app):
        # Load the CPU embedding model in the background so the first upload is not slow.
        if warm_model:
            threading.Thread(target=_warm_embedding_model, daemon=True).start()
        yield

    app = FastAPI(title="StudyFlow F1 API", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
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
        CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Idempotency-Key", "Content-Type"],
        expose_headers=["X-Request-ID", "Idempotency-Replayed", "Retry-After"], max_age=600)
    return app
