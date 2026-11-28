#!/usr/bin/env python3
"""Load Test & Real CPU E5 Benchmark for StudyFlow AI - Feature 3 (Daily AI Learning).

Measures:
  - Tier A: Read Path Step-Load (GET /v1/materials, GET /v1/learning/sessions/{id}, /planner-blocks/{id}/context)
  - Tier B: Write Path Step-Load (POST /v1/learning/sessions/{id}/turns - isolated ASGI/RPC concurrency)
  - Tier E: Real CPU `intfloat/multilingual-e5-small` Cold-Start vs Warm Cache, Query Throughput,
            and Indexing Latency (1-page, 10-page, 50-page Vietnamese docs vs < 90s SLA from contracts/LEARNING.md).
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import pathlib
import secrets
import subprocess
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any
from uuid import uuid4
from zoneinfo import ZoneInfo

import httpx

ROOT = pathlib.Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.learning.embedding import clear_embedding_cache, embed_query, get_embedding_model
from backend.app.learning.indexing import index_document
from docs.qa.f3.run_f3_auto_qa import (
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


def seed_f3_dataset(rpc: Any, sync_c: Any, hdr: dict[str, str], uid: str) -> tuple[str, str]:
    raw = base64.b64encode("Tổng hai số chẵn luôn là số chẵn vì 2a + 2b = 2(a + b).".encode("utf-8")).decode()
    up = sync_c.post(
        "/v1/materials",
        headers={**hdr, "Idempotency-Key": f"f3-load-mat-{uuid4().hex}"},
        json={"schema_version": "1.1", "filename": "load_f3.md", "mime_type": "text/markdown", "course_label": "Toán", "content_base64": raw},
    )
    up.raise_for_status()
    mid = up.json()["data"]["material_id"]
    sess = sync_c.post(
        "/v1/learning/sessions",
        headers={**hdr, "Idempotency-Key": f"f3-load-sess-{uuid4().hex}"},
        json={"schema_version": "1.1", "goal": "Load test F3", "material_ids": [mid], "planner_block_id": None},
    )
    sess.raise_for_status()
    sid = sess.json()["data"]["session_id"]
    bid = str(uuid4())
    if rpc is not None:
        rpc.planner_blocks[bid] = {
            "owner_id": uid, "block_id": bid, "task_id": str(uuid4()), "task_title": "Load Test Block",
            "start_at": "2026-11-30T02:00:00Z", "end_at": "2026-11-30T03:00:00Z", "suggested_goal": "Ôn tập F3",
        }
    return sid, bid


async def run_tier_a_reads(http: httpx.AsyncClient, hdr: dict[str, str], sid: str, bid: str | None, ccu_steps: list[int], duration_s: float) -> list[dict]:
    print("\n--- Tier A: F3 Read Step-Load (materials, session, planner-context) ---")
    paths = ["/v1/materials", f"/v1/learning/sessions/{sid}"]
    if bid:
        paths.append(f"/v1/learning/planner-blocks/{bid}/context")
    out = []
    await http.get("/v1/materials", headers=hdr)
    for ccu in ccu_steps:
        lats: list[float] = []
        statuses: Counter[str] = Counter()
        stop_at = time.perf_counter() + duration_s

        async def worker(wid: int) -> None:
            i = wid
            while time.perf_counter() < stop_at:
                p = paths[i % len(paths)]
                i += 1
                t0 = time.perf_counter()
                r = await http.get(p, headers=hdr)
                lats.append((time.perf_counter() - t0) * 1000.0)
                statuses[str(r.status_code)] += 1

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


def run_tier_e_cpu_e5_benchmark() -> dict[str, Any]:
    print("\n--- Tier E: Real CPU intfloat/multilingual-e5-small Benchmark ---")
    # 1. Fresh subprocess cold-start from local HuggingFace cache (per contracts/LEARNING.md)
    cold_code = (
        "import time; "
        "from backend.app.learning.embedding import get_embedding_model; "
        "from backend.app.learning.indexing import index_document; "
        "t0=time.perf_counter(); get_embedding_model(); t1=time.perf_counter(); "
        "index_document(b'# T1\\nTong hai so chan la so chan.', 'text/markdown'); t2=time.perf_counter(); "
        "print(f'{(t1-t0)*1000:.2f},{(t2-t1)*1000:.2f},{(t2-t0)*1000:.2f}')"
    )
    t_sub = subprocess.run([sys.executable, "-B", "-c", cold_code], cwd=str(ROOT), capture_output=True, text=True, timeout=180, check=True)
    cold_line = [ln.strip() for ln in t_sub.stdout.splitlines() if "," in ln][-1]
    model_init_ms, first_doc_ms, cold_total_ms = [float(x) for x in cold_line.split(",")]
    print(f"Cold-start (warm disk cache): init={model_init_ms:.1f}ms | first_1p_doc={first_doc_ms:.1f}ms | total={cold_total_ms:.1f}ms (<90000ms={cold_total_ms < 90000})")

    # Ensure current process model is warm before query & scaling tests
    clear_embedding_cache()
    t_w0 = time.perf_counter()
    get_embedding_model()
    inproc_init_ms = round((time.perf_counter() - t_w0) * 1000.0, 2)

    # 2. Warm query embed_query step-load across threads (CCU 1, 10, 20)
    query_steps = []
    sample_q = "Chứng minh tổng hai số chẵn luôn là số chẵn trong số học"
    embed_query(sample_q)
    for ccu in (1, 10, 20):
        lats: list[float] = []
        errs: list[str] = []
        stop_at = time.perf_counter() + 2.0

        def q_worker() -> tuple[list[float], list[str]]:
            out_l: list[float] = []
            out_e: list[str] = []
            while time.perf_counter() < stop_at:
                t0 = time.perf_counter()
                try:
                    embed_query(sample_q)
                    out_l.append((time.perf_counter() - t0) * 1000.0)
                except Exception as exc:
                    out_e.append(f"{type(exc).__name__}: {exc}")
            return out_l, out_e

        t0 = time.perf_counter()
        with ThreadPoolExecutor(max_workers=ccu) as pool:
            for chunk_lats, chunk_errs in pool.map(lambda _: q_worker(), range(ccu)):
                lats.extend(chunk_lats)
                errs.extend(chunk_errs)
        wall = max(0.001, time.perf_counter() - t0)
        st = summarize(lats)
        total_attempts = len(lats) + len(errs)
        err_pct = round(100.0 * len(errs) / max(1, total_attempts), 2)
        qps = round(len(lats) / wall, 2)
        query_steps.append({
            "ccu": ccu,
            "queries": len(lats),
            "errors": len(errs),
            "err_pct": err_pct,
            "error_samples": sorted(set(errs))[:3],
            "qps": qps,
            **st,
        })
        print(f"Warm embed_query CCU={ccu:>2} | ok={len(lats)} err={len(errs)} ({err_pct:.1f}%) | qps={qps:>6.2f} | P50={st['p50_ms']:>6.1f}ms | P95={st['p95_ms']:>6.1f}ms")

    # 3. Document indexing latency across 1, 10, and 50 pages vs 90s deadline
    index_curve = []
    para = "Trong lý thuyết đồ thị, cây khung nhỏ nhất (Minimum Spanning Tree) kết nối mọi đỉnh với tổng trọng số nhỏ nhất. Thuật toán Kruskal và Prim đều giải quyết bài toán này trong thời gian đa thức.\n\n"
    for pages in (1, 10, 50):
        page_text = (para * 5)  # ~1,000 chars per page
        doc_bytes = "\f".join(f"Trang {i+1}\n{page_text}" for i in range(pages)).encode("utf-8")
        t0 = time.perf_counter()
        res = index_document(doc_bytes, "text/plain")
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        row = {
            "pages": pages,
            "size_kb": round(len(doc_bytes) / 1024, 1),
            "f3_chunks": len(res.f3_chunks),
            "elapsed_ms": elapsed_ms,
            "within_90s_sla": elapsed_ms < 90000.0,
        }
        index_curve.append(row)
        print(f"Index {pages:>2}p ({row['size_kb']:>5.1f} KB, {row['f3_chunks']:>3} chunks): {elapsed_ms:>8.1f}ms | SLA <90s={row['within_90s_sla']}")

    return {
        "cold_subprocess": {"model_init_ms": model_init_ms, "first_doc_ms": first_doc_ms, "total_ms": cold_total_ms, "within_90s": cold_total_ms < 90000.0},
        "inproc_init_ms": inproc_init_ms,
        "warm_query_steps": query_steps,
        "index_curve": index_curve,
    }


async def async_main() -> int:
    parser = argparse.ArgumentParser(description="StudyFlow AI F3 Load & CPU E5 Benchmark")
    parser.add_argument("--mode", choices=("embedded", "live"), default="embedded")
    parser.add_argument("--api-url", default="http://127.0.0.1:8000")
    parser.add_argument("--supabase-url", default="http://127.0.0.1:54321")
    parser.add_argument("--env-file", type=pathlib.Path, default=None)
    parser.add_argument("--ccu", default="1,10,20,40")
    parser.add_argument("--step-seconds", type=float, default=2.0)
    parser.add_argument("--output-dir", type=pathlib.Path, default=ROOT / "logs" / "f3-qa-reports")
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
            em = f"f3-load-{uuid4().hex[:8]}@example.test"
            pw = secrets.token_urlsafe(16)
            cr = sh.post("/auth/v1/admin/users", headers={"apikey": svc_key, "Authorization": f"Bearer {svc_key}"}, json={"email": em, "password": pw, "email_confirm": True})
            cr.raise_for_status()
            tk = sh.post("/auth/v1/token?grant_type=password", headers={"apikey": pub_key}, json={"email": em, "password": pw})
            tk.raise_for_status()
            uid = cr.json()["id"]
            hdr = {"Authorization": f"Bearer {tk.json()['access_token']}"}
        with httpx.Client(base_url=args.api_url.rstrip("/"), timeout=30.0) as sync_c:
            sid, _ = seed_f3_dataset(None, sync_c, hdr, uid)
            bid = None
        async_http = httpx.AsyncClient(base_url=args.api_url.rstrip("/"), timeout=20.0)
        mode_label = f"LIVE ({args.api_url})"
        ctx_close = None
    else:
        app, sync_c, tok_fn, ua, _, rpc, _, _ = make_embedded_runtime(env)
        sync_c.__enter__()
        hdr = {"Authorization": f"Bearer {tok_fn(ua)}"}
        sid, bid = seed_f3_dataset(rpc, sync_c, hdr, ua)
        async_http = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1:8000", timeout=20.0)
        mode_label = "EMBEDDED (ASGI + Real CPU E5)"
        ctx_close = sync_c

    try:
        ta = await run_tier_a_reads(async_http, hdr, sid, bid, ccu_steps, args.step_seconds)
    finally:
        await async_http.aclose()
        if ctx_close is not None:
            ctx_close.__exit__(None, None, None)

    te = run_tier_e_cpu_e5_benchmark()

    stamp = datetime.now(VN_TZ).strftime("%Y%m%d_%H%M%S")
    args.output_dir.mkdir(parents=True, exist_ok=True)
    payload = {"timestamp": stamp, "mode": mode_label, "tier_a_reads": ta, "tier_e_cpu_e5": te}
    json_p = args.output_dir / f"f3_load_test_{stamp}.json"
    md_p = args.output_dir / f"f3_load_test_{stamp}.md"
    json_p.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    cold = te["cold_subprocess"]
    md = [
        f"# Báo cáo Đo tải F3 & Benchmark CPU E5 ({stamp})",
        "",
        f"- **Chế độ:** `{mode_label}`",
        f"- **Cold-Start E5 (từ cache đĩa):** Nạp model=`{cold['model_init_ms']}ms`, index tệp đầu=`{cold['first_doc_ms']}ms`, tổng=`{cold['total_ms']}ms` (`< 90s`: `{cold['within_90s']}`)",
        "",
        "## Tier A — Read Step-Load",
        "| CCU | Req | RPS | P50 (ms) | P95 (ms) | Err % |",
        "|---|---|---|---|---|---|",
    ]
    for r in ta:
        md.append(f"| {r['ccu']} | {r['total']} | {r['rps']} | {r['p50_ms']} | {r['p95_ms']} | {r['err_pct']}% |")
    md.extend(["", "## Tier E1 — Warm `embed_query` Step-Load", "| CCU | OK | Err | Err % | QPS | P50 (ms) | P95 (ms) | Max (ms) |", "|---|---|---|---|---|---|---|---|"])
    for r in te["warm_query_steps"]:
        md.append(f"| {r['ccu']} | {r['queries']} | {r.get('errors', 0)} | {r.get('err_pct', 0.0)}% | {r['qps']} | {r['p50_ms']} | {r['p95_ms']} | {r['max_ms']} |")
    md.extend(["", "## Tier E2 — `index_document` 1 -> 50 trang (`< 90.000 ms` SLA)", "| Số trang | Cỡ (KB) | F3 Chunks | Thời gian (ms) | Đạt SLA `< 90s` |", "|---|---|---|---|---|"])
    for r in te["index_curve"]:
        md.append(f"| {r['pages']} | {r['size_kb']} | {r['f3_chunks']} | {r['elapsed_ms']} | {r['within_90s_sla']} |")
    md_p.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"\nSaved JSON: {json_p}\nSaved MD  : {md_p}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(async_main()))
