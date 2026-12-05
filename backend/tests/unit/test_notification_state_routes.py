"""Unit tests for GET/PUT /v1/notification-state: contract validation and RPC delegation."""

from __future__ import annotations

import asyncio
import json
import unittest
from types import SimpleNamespace

from starlette.requests import Request

from backend.app.api.v1.http import ApiError
from backend.app.api.v1.routes import Api

PREFS = {"enabled": True, "deadline_24h": True, "deadline_1h": True, "deadline_due": True,
         "deadline_overdue": True, "session_reminder": True, "schedule_updates": True,
         "email": {"enabled": False, "deadline_24h": True, "deadline_1h": True}}
STATE = {"read_ids": ["a"], "dismissed_ids": [], "snoozed": [{"id": "a", "until_ms": 5}],
         "schedule_updates": [], "preferences": PREFS}
KEY = "notification-key-0001"


def request(body=None, *, key=KEY, method="PUT"):
    payload = json.dumps(body).encode() if body is not None else b""
    sent = False

    async def receive():
        nonlocal sent
        done, sent = sent, True
        return {"type": "http.request", "body": b"" if done else payload, "more_body": False}

    headers = [(b"content-type", b"application/json"), (b"content-length", str(len(payload)).encode())]
    if key:
        headers.append((b"idempotency-key", key.encode()))
    scope = {"type": "http", "method": method, "path": "/v1/notification-state", "headers": headers, "query_string": b""}
    return Request(scope, receive)


class NotificationStateRoutes(unittest.TestCase):
    def setUp(self):
        self.calls = []

        def rpc(ctx, name, args, idempotency_key=None):
            self.calls.append((name, args, idempotency_key))
            outcome = "READ" if name == "get_notification_state" else "COMMITTED"
            return {"schema_version": "1.1", "request_id": "r", "outcome": outcome, "data": STATE,
                    "error": None, "warnings": []}

        self.api = SimpleNamespace(rpc=rpc, settings=SimpleNamespace(max_body_bytes=1 << 20),
                                   _query=Api._query, _idempotency_key=Api._idempotency_key,
                                   validated=Api.validated)
        self.api.read_json = lambda *a, **k: Api.read_json(self.api, *a, **k)
        self.ctx = SimpleNamespace(request_id="req-1")

    def run_put(self, body, **kw):
        return asyncio.run(Api.put_notification_state(self.api, request(body, **kw), self.ctx))

    def test_get_returns_state(self):
        resp = asyncio.run(Api.get_notification_state(self.api, request(method="GET"), self.ctx))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(self.calls, [("get_notification_state", {}, None)])

    def test_put_forwards_validated_body(self):
        resp = self.run_put(STATE)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(self.calls, [("put_notification_state", STATE, KEY)])

    def test_put_rejects_body_outside_contract(self):
        for bad in (
            {**STATE, "extra": 1},
            {**STATE, "read_ids": ["x"] * 201},
            {**STATE, "preferences": {**PREFS, "email": {**PREFS["email"], "unknown": True}}},
            {k: v for k, v in STATE.items() if k != "preferences"},
        ):
            with self.assertRaises(ApiError):
                self.run_put(bad)
        self.assertEqual(self.calls, [])

    def test_put_requires_idempotency_key(self):
        with self.assertRaises(ApiError):
            self.run_put(STATE, key="")
        self.assertEqual(self.calls, [])


if __name__ == "__main__":
    unittest.main()
