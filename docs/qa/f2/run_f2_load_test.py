#!/usr/bin/env python3
"""Load, CCU Ramp & Deterministic Grading Scale Benchmark for StudyFlow AI - Feature 2.

Measures:
  - Tier A: Read Path Step-Load (GET /v1/assessment/questions, GET /v1/assessment/topics/stats)
  - Tier B: Write Path Step-Load (PUT responses/{qid} + POST submit)
  - Tier C: Pure Python Grading Engine Stress (grade_attempt 5..50 questions x 500 reps)

Supports --mode embedded (zero-Docker ASGI via StatefulF2Rpc) and --mode live (loopback only).
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import math
import pathlib
import secrets
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4
from zoneinfo import ZoneInfo

import httpx

ROOT = pathlib.Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.assessment.attempts import grade_attempt
from docs.qa.f2.run_f2_auto_qa import (
    assert_safe_local_url,
    discover_supabase_local_env,
    load_env_file,
    make_embedded_runtime,
    percentile,
)

VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


def summarize(values: list[float]) -> dict[str, float]:
    if not values:
        return {"mean_ms": 0.0, "p50_ms": 0.0, "p95_ms": 0.0, "max_ms": 0.0}
    return {
        "mean_ms": round(sum(values) / len(values), 2),
        "p50_ms": percentile(values, 50),
        "p95_ms": percentile(values, 95),
        "max_ms": round(max(values), 2),
    }


def seed_f2_dataset(rpc: Any, client_sync: httpx.Client | Any, auth_hdr: dict[str, str], uid: str) -> tuple[str, list[str]]:
    conv = str(uuid4())
    raw = base64.b64encode("TCP truyền dữ liệu tin cậy. UDP truyền không kết nối.".encode("utf-8")).decode()
    up = client_sync.post(
        "/v1/assessment/materials",
        headers={**auth_hdr, "Idempotency-Key": f"f2-load-mat-{uuid4().hex}"},
        json={"schema_version": "1.1", "conversation_id": conv, "filename": "load.md", "mime_type": "text/markdown", "content_base64": raw, "topics": ["Mạng"]},
    )
    up.raise_for_status()
    data = up.json()["data"]
    mid = data["material"]["material_id"]
    cid = data["chunks"][0]["chunk_id"]
    qids: list[str] = []
    if rpc is not None:
        for i in range(10):
            qid = str(uuid4())
            qids.append(qid)
            rpc.questions[qid] = {
                "assessment_version": "1.0.0", "question_id": qid, "user_id": uid, "conversation_id": conv,
                "material_id": mid, "version": 2, "topic": "Mạng", "question_type": "MCQ",
                "stem": f"Load Q{i+1}?", "options": [{"option_id": "A", "text": "TCP"}, {"option_id": "B", "text": "UDP"}],
                "answer_key": "A", "explanation": None, "source_chunk_ids": [cid], "status": "VERIFIED",
                "model": "deepseek-flash", "prompt_version": "f2-question-v1", "verified_at": "2026-11-28T00:00:00Z",
                "created_at": "2026-11-28T00:00:00Z", "updated_at": "2026-11-28T00:00:00Z",
            }
    return mid, qids


async def run_tier_a_reads(http: httpx.AsyncClient, hdr: dict[str, str], mid: str, ccu_steps: list[int], duration_s: float) -> list[dict]:
    print("\n--- Tier A: F2 Read Step-Load (questions & topics/stats) ---")
    paths = [("/v1/assessment/questions", {"material_id": mid}), ("/v1/assessment/topics/stats", {"material_id": mid})]
    out = []
    await http.get("/v1/assessment/questions", headers=hdr, params={"material_id": mid})
    for ccu in ccu_steps:
        lats: list[float] = []
        statuses: Counter[str] = Counter()
        stop_at = time.perf_counter() + duration_s

        async def worker(wid: int) -> None:
            i = wid
            while time.perf_counter() < stop_at:
                p, q = paths[i % len(paths)]
                i += 1
                t0 = time.perf_counter()
                resp = await http.get(p, headers=hdr, params=q)
                lats.append((time.perf_counter() - t0) * 1000.0)
                statuses[str(resp.status_code)] += 1

        t_w0 = time.perf_counter()
        await asyncio.gather(*(worker(w) for w in range(ccu)))
        wall = max(0.001, time.perf_counter() - t_w0)
        ok = sum(v for k, v in statuses.items() if k.startswith("2"))
        tot = sum(statuses.values())
        st = summarize(lats)
        rps = round(ok / wall, 2)
        err_pct = round((tot - ok) * 100.0 / max(1, tot), 2)
        step = {"ccu": ccu, "total": tot, "ok_2xx": ok, "err_pct": err_pct, "rps": rps, **st}
        out.append(step)
        print(f"CCU={ccu:>3} | req={tot:>5} | RPS={rps:>7.2f} | P50={st['p50_ms']:>6.1f}ms | P95={st['p95_ms']:>6.1f}ms | err={err_pct}%")
    return out


async def run_tier_b_writes(http: httpx.AsyncClient, hdr: dict[str, str], mid: str, qids: list[str], ccu_steps: list[int], duration_s: float) -> list[dict]:
    print("\n--- Tier B: F2 Write Step-Load (create -> save_response -> submit) ---")
    out = []
    if not qids:
        return out
    subset = qids[:3]
    for ccu in ccu_steps:
        lats: list[float] = []
        tx_ok = 0
        tx_tot = 0
        stop_at = time.perf_counter() + duration_s

        async def worker() -> None:
            nonlocal tx_ok, tx_tot
            while time.perf_counter() < stop_at:
                tx_tot += 1
                t0 = time.perf_counter()
                r_c = await http.post("/v1/assessment/attempts", headers={**hdr, "Idempotency-Key": f"lt-c-{uuid4().hex}"}, json={"schema_version": "1.1", "material_id": mid, "question_ids": subset, "origin": "MANUAL", "session_outcome_id": None})
                if r_c.status_code != 200:
                    lats.append((time.perf_counter() - t0) * 1000.0)
                    continue
                aid = r_c.json()["data"]["attempt_id"]
                r_u = await http.put(f"/v1/assessment/attempts/{aid}/responses/{subset[0]}", headers={**hdr, "Idempotency-Key": f"lt-u-{uuid4().hex}"}, json={"schema_version": "1.1", "selected_option_id": "A"})
                r_s = await http.post(f"/v1/assessment/attempts/{aid}/submit", headers={**hdr, "Idempotency-Key": f"lt-s-{uuid4().hex}"}, json={"schema_version": "1.1"})
                lats.append((time.perf_counter() - t0) * 1000.0)
                if r_u.status_code == 200 and r_s.status_code == 200:
                    tx_ok += 1

        t_w0 = time.perf_counter()
        await asyncio.gather(*(worker() for _ in range(ccu)))
        wall = max(0.001, time.perf_counter() - t_w0)
        st = summarize(lats)
        rps = round(tx_ok / wall, 2)
        err_pct = round((tx_tot - tx_ok) * 100.0 / max(1, tx_tot), 2)
        step = {"ccu": ccu, "tx_ok": tx_ok, "tx_total": tx_tot, "err_pct": err_pct, "tx_rps": rps, **st}
        out.append(step)
        print(f"CCU={ccu:>3} | tx={tx_ok:>4}/{tx_tot:<4} | TX_RPS={rps:>6.2f} | P50={st['p50_ms']:>6.1f}ms | P95={st['p95_ms']:>6.1f}ms | err={err_pct}%")
    return out


def run_tier_c_grading_stress() -> list[dict]:
    print("\n--- Tier C: Deterministic Grading Stress (grade_attempt 5..50 questions x 500 reps) ---")
    uid = str(uuid4())
    mid = str(uuid4())
    cid = str(uuid4())
    out = []
    for n in (5, 20, 50):
        qids = [str(uuid4()) for _ in range(n)]
        qmap = {
            qid: {
                "assessment_version": "1.0.0", "question_id": qid, "user_id": uid, "conversation_id": str(uuid4()),
                "material_id": mid, "version": 2, "topic": "Toán", "question_type": "MCQ",
                "stem": f"Q{i}?", "options": [{"option_id": "A", "text": "1"}, {"option_id": "B", "text": "2"}],
                "answer_key": "A", "explanation": None, "source_chunk_ids": [cid], "status": "VERIFIED",
                "model": "deepseek-flash", "prompt_version": "f2-question-v1", "verified_at": "2026-11-28T00:00:00Z",
                "created_at": "2026-11-28T00:00:00Z", "updated_at": "2026-11-28T00:00:00Z",
            }
            for i, qid in enumerate(qids)
        }
        attempt = {"attempt_id": str(uuid4()), "user_id": uid, "material_id": mid, "question_ids": qids, "status": "IN_PROGRESS"}
        resps = {qid: {"response_id": str(uuid4()), "selected_option_id": ("A" if i % 3 == 0 else ("B" if i % 3 == 1 else None)), "created_at": "2026-11-28T00:00:00Z"} for i, qid in enumerate(qids)}
        lats: list[float] = []
        scores = set()
        for _ in range(500):
            t0 = time.perf_counter()
            res = grade_attempt(attempt=attempt, questions_by_id=qmap, responses_by_qid=resps, submitted_at="2026-11-28T01:00:00Z")
            lats.append((time.perf_counter() - t0) * 1000.0)
            scores.add(res["attempt"]["score_percent"])
        st = summarize(lats)
        row = {"question_count": n, "reps": 500, "deterministic": len(scores) == 1, **st}
        out.append(row)
        print(f"Questions={n:>2} | deterministic={len(scores)==1} | P50={st['p50_ms']:.3f}ms | P95={st['p95_ms']:.3f}ms")
    return out


async def async_main() -> int:
    parser = argparse.ArgumentParser(description="StudyFlow AI F2 Load Test")
    parser.add_argument("--mode", choices=("embedded", "live"), default="embedded")
    parser.add_argument("--api-url", default="http://127.0.0.1:8000")
    parser.add_argument("--supabase-url", default="http://127.0.0.1:54321")
    parser.add_argument("--env-file", type=pathlib.Path, default=None)
    parser.add_argument("--ccu", default="1,10,20,40")
    parser.add_argument("--step-seconds", type=float, default=2.0)
    parser.add_argument("--output-dir", type=pathlib.Path, default=ROOT / "logs" / "f2-qa-reports")
    args = parser.parse_args()

    ccu_steps = [int(x.strip()) for x in args.ccu.split(",") if x.strip()]
    env = load_env_file(args.env_file)

    if args.mode == "live":
        assert_safe_local_url(args.api_url, "--api-url")
        assert_safe_local_url(args.supabase_url, "--supabase-url")
        supa = discover_supabase_local_env()
        pub_key = env.get("SUPABASE_PUBLISHABLE_KEY") or supa.get("PUBLISHABLE_KEY") or supa.get("ANON_KEY") or ""
        svc_key = env.get("SUPABASE_SERVICE_KEY") or supa.get("SECRET_KEY") or supa.get("SERVICE_ROLE_KEY") or ""
        if not pub_key or not svc_key:
            raise SystemExit("[BLOCKED] Live mode requires local Supabase keys.")
        with httpx.Client(base_url=args.supabase_url.rstrip("/"), timeout=15.0) as sh:
            em = f"f2-load-{uuid4().hex[:8]}@example.test"
            pw = secrets.token_urlsafe(16)
            cr = sh.post("/auth/v1/admin/users", headers={"apikey": svc_key, "Authorization": f"Bearer {svc_key}"}, json={"email": em, "password": pw, "email_confirm": True})
            cr.raise_for_status()
            tk = sh.post("/auth/v1/token?grant_type=password", headers={"apikey": pub_key}, json={"email": em, "password": pw})
            tk.raise_for_status()
            uid = cr.json()["id"]
            hdr = {"Authorization": f"Bearer {tk.json()['access_token']}"}
        with httpx.Client(base_url=args.api_url.rstrip("/"), timeout=20.0) as sync_c:
            mid, qids = seed_f2_dataset(None, sync_c, hdr, uid)
        async_http = httpx.AsyncClient(base_url=args.api_url.rstrip("/"), timeout=20.0)
        mode_label = f"LIVE ({args.api_url})"
        ctx_close = None
    else:
        app, sync_c, tok_fn, ua, _, rpc, _ = make_embedded_runtime(env)
        sync_c.__enter__()
        hdr = {"Authorization": f"Bearer {tok_fn(ua)}"}
        mid, qids = seed_f2_dataset(rpc, sync_c, hdr, ua)
        async_http = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1:8000", timeout=20.0)
        mode_label = "EMBEDDED (ASGI + StatefulF2Rpc)"
        ctx_close = sync_c

    try:
        ta = await run_tier_a_reads(async_http, hdr, mid, ccu_steps, args.step_seconds)
        tb = await run_tier_b_writes(async_http, hdr, mid, qids, [c for c in ccu_steps if c <= 20] or [1, 10], args.step_seconds)
        tc = run_tier_c_grading_stress()
    finally:
        await async_http.aclose()
        if ctx_close is not None:
            ctx_close.__exit__(None, None, None)

    stamp = datetime.now(VN_TZ).strftime("%Y%m%d_%H%M%S")
    args.output_dir.mkdir(parents=True, exist_ok=True)
    payload = {"timestamp": stamp, "mode": mode_label, "tier_a_reads": ta, "tier_b_writes": tb, "tier_c_grading": tc}
    json_p = args.output_dir / f"f2_load_test_{stamp}.json"
    md_p = args.output_dir / f"f2_load_test_{stamp}.md"
    json_p.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    md = [f"# Báo cáo Đo tải F2 ({stamp})", "", f"- **Chế độ:** `{mode_label}`", "", "## Tier A — Read Step-Load", "| CCU | Req | RPS | P50 (ms) | P95 (ms) | Err % |", "|---|---|---|---|---|---|"]
    for r in ta:
        md.append(f"| {r['ccu']} | {r['total']} | {r['rps']} | {r['p50_ms']} | {r['p95_ms']} | {r['err_pct']}% |")
    md.extend(["", "## Tier B — Write Step-Load", "| CCU | TX OK/Total | TX RPS | P50 (ms) | P95 (ms) | Err % |", "|---|---|---|---|---|---|"])
    for r in tb:
        md.append(f"| {r['ccu']} | {r['tx_ok']}/{r['tx_total']} | {r['tx_rps']} | {r['p50_ms']} | {r['p95_ms']} | {r['err_pct']}% |")
    md.extend(["", "## Tier C — Grading Engine Stress (500 reps)", "| Câu hỏi | Tất định | P50 (ms) | P95 (ms) | Max (ms) |", "|---|---|---|---|---|"])
    for r in tc:
        md.append(f"| {r['question_count']} | {r['deterministic']} | {r['p50_ms']} | {r['p95_ms']} | {r['max_ms']} |")
    md_p.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"\nSaved JSON: {json_p}\nSaved MD  : {md_p}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(async_main()))
