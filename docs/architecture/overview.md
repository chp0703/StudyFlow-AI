# StudyFlow AI architecture overview

This document describes the code that currently exists and its runtime relationships. It is not a proposed directory tree.

StudyFlow AI's product boundary includes Planner, Assessment & Adaptive Revision, and Daily AI Learning. All three features, along with source ingestion and cross-feature chat orchestration (`CREATE_QUIZ`, `PROPOSE_REVISION` → task → plan proposal, plus F1→F3 block context and F2→F1 revision handoffs), share the pending-action and `/v1/decisions` path.

## Runtime flow

```text
React frontend
    |
    | HTTP /v1, Supabase access token
    v
backend/app/main.py
    |
    v
backend/app/api/v1/routes.py
    |
    +--> workflow.py --> orchestrator/{receipts,actions,chat}.py
    |                         |
    |                         +--> NLU extractor
    |                         +--> deterministic Planner scheduler
    |
    +--> clients/rpc.py --> signed app_api RPC --> Supabase/PostgreSQL
```

The HTTP layer verifies the user JWT and creates server-owned request context. The workflow layer prepares and reviews actions. Database mutations are performed through approved RPCs and retain PostgreSQL transaction boundaries. The scheduler is pure and does not authenticate users or persist plans.

Confirmed academic tasks are managed deterministically through `PATCH /v1/tasks/{task_id}` and the attested `app_api.update_task` RPC. The request carries an expected task version, so concurrent stale updates fail instead of overwriting newer data. Scheduling-relevant edits, including priority changes, increment `schedule_revision`, invalidate pending proposals, preserve approved study blocks, and return blocks outside the task window for explicit user review. Cancellation remains terminal; reopening a completed task restores the full current estimate.

## Product-level module boundaries

```text
Student web application
        |
Shared authentication, orchestration and authorized source access
        |
        +--> Intelligent Academic Planner
        +--> Learning Assessment & Adaptive Revision
        +--> Daily AI Learning
        |
Shared academic records with feature-owned domain entities
```

All three modules share the current FastAPI runtime. Assessment owns quiz and revision records. Daily Learning owns learning sessions and confirmed outcomes. Cross-feature handoffs are typed proposals; no module may silently modify another feature's confirmed state.

## Top-level directories

| Path | Responsibility |
|---|---|
| `backend/app/api/v1/` | All `/v1/*` HTTP endpoints (Planner, Ingestion, Assessment, Learning) and workflow adapter |
| `backend/app/orchestrator/` | Durable receipt, action and chat workflow steps (including cross-feature handoffs) |
| `backend/app/clients/rpc.py` | Approved RPC transport and request signing |
| `backend/app/core/` | Configuration, contract validation and JWT verification |
| `backend/app/f1/scheduler/` | Deterministic Planner implementation; path retained for compatibility |
| `backend/app/ingestion/` | Source upload, calendar/document/image parsing and extraction |
| `backend/app/assessment/` | Materials, verified question drafts, deterministic grading, topic stats and revision recommendations |
| `backend/app/learning/` | Shared material indexing (E5), learning sessions, grounded Q&A, hints and outcomes |
| `backend/app/nlu/` | Untrusted extraction |
| `backend/tests/` | Unit, independent acceptance and local integration tests |
| `contracts/` | Approved OpenAPI, schema bundle, registries and fixtures |
| `frontend/` | React/Vite user interface and API adapters |
| `supabase/migrations/` | Append-only database history |
| `supabase/tests/` | pgTAP database behavior and security tests |
| `supabase/tests_concurrency/` | Real-PostgreSQL transaction and concurrency tests |

## Sources of truth

Product scope and feature boundaries are defined in `docs/product/requirements.md`. The implemented Planner model is defined in `docs/features/planner/schema.md`. Machine-readable Planner HTTP, service and data contracts live in `contracts/`. Physical database behavior is defined by the ordered migrations and verified by database tests.

Historical proposals and parallel draft dispatcher/service implementations have been removed so that the repository exposes one current runtime path.
