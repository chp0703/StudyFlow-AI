"""HTTP/auth/RPC acceptance tests for F2 B5 quiz attempts, responses, and grading."""

from __future__ import annotations

import base64
import copy
import json
import threading
import unittest
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid5

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from backend.app.clients.rpc import child_key, iso
from backend.app.core import contract
from backend.app.core.config import Settings
from backend.app.main import create_app
from backend.app.nlu.extractor import ScriptedExtractor

USER_A = "00000000-0000-4000-8000-000000000001"
USER_B = "00000000-0000-4000-8000-000000000002"
CONV_A = "a1b2c3d4-0000-4000-8000-000000000003"
MAT_A = "e5f6a7b8-0000-4000-8000-000000000201"
MAT_B = "00000000-0000-4000-8000-000000000203"
Q_VERIFIED_1 = "00000000-0000-4000-8000-000000000301"
Q_VERIFIED_2 = "00000000-0000-4000-8000-000000000302"
Q_VERIFIED_3 = "00000000-0000-4000-8000-000000000303"
Q_VERIFIED_4 = "00000000-0000-4000-8000-000000000304"
Q_DRAFT_1 = "00000000-0000-4000-8000-000000000305"
Q_REJECTED_1 = "00000000-0000-4000-8000-000000000306"
Q_USER_B = "00000000-0000-4000-8000-000000000307"
SESSION_OUTCOME_1 = "00000000-0000-4000-8000-000000000777"


def _make_question(
    qid: str,
    *,
    user_id: str = USER_A,
    material_id: str = MAT_A,
    question_type: str = "MCQ",
    answer_key: str = "B",
    status: str = "VERIFIED",
) -> dict:
    options = (
        [
            {"option_id": "A", "text": "UDP"},
            {"option_id": "B", "text": "TCP"},
            {"option_id": "C", "text": "ICMP"},
            {"option_id": "D", "text": "ARP"},
        ]
        if question_type == "MCQ"
        else [
            {"option_id": "TRUE", "text": "Đúng"},
            {"option_id": "FALSE", "text": "Sai"},
        ]
    )
    return {
        "assessment_version": "1.0.0",
        "question_id": qid,
        "user_id": user_id,
        "conversation_id": CONV_A,
        "material_id": material_id,
        "version": 1,
        "topic": "Mạng máy tính",
        "question_type": question_type,
        "stem": f"Câu hỏi kiểm tra {qid[-4:]}?",
        "options": options,
        "answer_key": answer_key,
        "explanation": "Giải thích chuẩn từ tài liệu.",
        "source_chunk_ids": ["00000000-0000-4000-8000-000000000211"],
        "status": status,
        "model": "deepseek-chat",
        "prompt_version": "f2-question-v1",
        "verified_at": "2026-11-18T07:05:00.000000Z" if status == "VERIFIED" else None,
        "created_at": "2026-11-18T07:00:00.000000Z",
        "updated_at": "2026-11-18T07:05:00.000000Z",
    }


class AttemptHttpAcceptanceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.now = datetime(2026, 11, 18, 9, 0, tzinfo=timezone.utc)
        cls.private_key = ec.generate_private_key(ec.SECP256R1())
        public_jwk = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(cls.private_key.public_key()))
        public_jwk.update(kid="f2-b5-key", use="sig", alg="ES256")
        cls.jwks = {"keys": [public_jwk]}

    def setUp(self):
        self.lock = threading.Lock()
        self.rpc_calls: list[tuple[str, dict]] = []
        self.idempotency: dict[tuple[str, str, str], dict] = {}
        self.attempts: dict[str, dict] = {}
        self.responses: dict[tuple[str, str], dict] = {}
        self.response_versions: dict[str, int] = {}
        self.before_context_snapshot: Callable[[], None] | None = None
        self.before_submit: Callable[[], None] | None = None
        self._in_before_submit = False
        self.materials = {
            MAT_A: {"material_id": MAT_A, "user_id": USER_A, "status": "READY"},
            MAT_B: {"material_id": MAT_B, "user_id": USER_B, "status": "READY"},
        }
        self.questions = {
            Q_VERIFIED_1: _make_question(Q_VERIFIED_1, answer_key="B", status="VERIFIED"),
            Q_VERIFIED_2: _make_question(Q_VERIFIED_2, answer_key="D", status="VERIFIED"),
            Q_VERIFIED_3: _make_question(
                Q_VERIFIED_3,
                question_type="TRUE_FALSE",
                answer_key="TRUE",
                status="VERIFIED",
            ),
            Q_VERIFIED_4: _make_question(Q_VERIFIED_4, answer_key="A", status="VERIFIED"),
            Q_DRAFT_1: _make_question(Q_DRAFT_1, answer_key="B", status="DRAFT"),
            Q_REJECTED_1: _make_question(Q_REJECTED_1, answer_key="B", status="REJECTED"),
            Q_USER_B: _make_question(
                Q_USER_B,
                user_id=USER_B,
                material_id=MAT_B,
                answer_key="A",
                status="VERIFIED",
            ),
        }
        self.settings = Settings(
            supabase_url="https://supabase.example.test",
            supabase_publishable_key="anon-key",
            supabase_jwt_audience="authenticated",
            supabase_jwt_algorithm="ES256",
            deepseek_api_key="deepseek-test-key",
            deepseek_base_url="https://deepseek.example.test/v1",
            deepseek_model="deepseek-chat",
            rpc_signing_key_id="f2-b5-sign",
            rpc_signing_secret_base64=base64.b64encode(b"secret-material-for-f2-b5-32byte").decode(),
        )
        self.client_ctx = self._new_client()
        self.client = self.client_ctx.__enter__()

    def tearDown(self):
        self.client_ctx.__exit__(None, None, None)

    def _new_client(self):
        app = create_app(
            self.settings,
            rpc_transport=httpx.MockTransport(self._rpc_handler),
            jwks_transport=httpx.MockTransport(lambda req: httpx.Response(200, json=self.jwks)),
            clock=lambda: self.now,
            extractor=ScriptedExtractor({}),
        )
        return TestClient(app)

    def _token(self, user_id: str = USER_A) -> str:
        payload = {
            "sub": user_id,
            "aud": "authenticated",
            "iss": f"{self.settings.supabase_url}/auth/v1",
            "role": "authenticated",
            "exp": int((self.now + timedelta(hours=1)).timestamp()),
        }
        return jwt.encode(payload, self.private_key, algorithm="ES256", headers={"kid": "f2-b5-key"})

    def _headers(self, key: str, user_id: str = USER_A) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self._token(user_id)}",
            "Idempotency-Key": key,
        }

    def _rpc_ok(self, req_id: str, outcome: str, data: dict) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "schema_version": "1.1",
                "request_id": req_id,
                "outcome": outcome,
                "data": data,
                "error": None,
                "warnings": [],
            },
        )

    def _rpc_err(
        self,
        req_id: str,
        code: str,
        message: str,
        *,
        field: str | None = None,
        retryable: bool = False,
    ) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "schema_version": "1.1",
                "request_id": req_id,
                "outcome": "ERROR",
                "data": None,
                "error": {
                    "code": code,
                    "message": message,
                    "field": field,
                    "details": {},
                    "retryable": retryable,
                },
                "warnings": [],
            },
        )

    def _rpc_handler(self, request: httpx.Request) -> httpx.Response:
        op = request.url.path.rsplit("/", 1)[-1]
        env = json.loads(request.content.decode("utf-8"))["p_request"]
        req_id = env["request_id"]
        uid = env["execution_context"]["trusted_context"]["principal"]["user_id"]
        idem_key = env["execution_context"]["idempotency_key"]
        args = env["arguments"]

        hook: Callable[[], None] | None = None
        if op == "get_quiz_attempt_context":
            hook = self.before_context_snapshot
        elif op == "submit_quiz_attempt":
            with self.lock:
                if self.before_submit is not None and not self._in_before_submit:
                    self._in_before_submit = True
                    hook = self.before_submit
        if hook is not None:
            try:
                hook()
            finally:
                if op == "submit_quiz_attempt":
                    with self.lock:
                        self._in_before_submit = False

        with self.lock:
            self.rpc_calls.append((op, copy.deepcopy(env)))

            if op == "lookup_operation_result":
                if not contract.is_valid("LookupOperationResultArguments", args):
                    return self._rpc_err(req_id, "INVALID_PARAMETER", "Invalid lookup_operation_result arguments.")
                existing = self.idempotency.get((uid, args["operation"], args["idempotency_key"]))
                if existing is not None and existing["fp"] != args["request_fingerprint"]:
                    return self._rpc_err(req_id, "IDEMPOTENCY_CONFLICT", "Conflicting idempotency key.")
                stored = None if existing is None else self._rpc_ok(req_id, "COMMITTED", copy.deepcopy(existing["data"])).json()
                return self._rpc_ok(req_id, "READ", {"result": stored})

            if op == "get_quiz_attempt_context":
                attempt = self.attempts.get(args["attempt_id"])
                if attempt is None or attempt["user_id"] != uid:
                    return self._rpc_err(req_id, "ENTITY_NOT_FOUND", "Attempt not found.")
                questions = [copy.deepcopy(self.questions[qid]) for qid in attempt["question_ids"]]
                responses = [
                    copy.deepcopy(self.responses[(attempt["attempt_id"], qid)])
                    for qid in attempt["question_ids"]
                    if (attempt["attempt_id"], qid) in self.responses
                ]
                return self._rpc_ok(req_id, "READ", {
                    "attempt": copy.deepcopy(attempt),
                    "questions": questions,
                    "responses": responses,
                    "response_version": self.response_versions.get(attempt["attempt_id"], 0),
                })

            if op == "list_questions":
                items = [
                    copy.deepcopy(q)
                    for q in self.questions.values()
                    if q["user_id"] == uid
                    and (args["material_id"] is None or q["material_id"] == args["material_id"])
                    and (args["status"] is None or q["status"] == args["status"])
                ]
                return self._rpc_ok(req_id, "READ", {"items": items, "next_cursor": None})

            if op == "create_quiz_attempt":
                fp = contract.sha256_hex(args)
                existing = self.idempotency.get((uid, op, idem_key))
                if existing is not None:
                    if existing["fp"] != fp:
                        return self._rpc_err(req_id, "IDEMPOTENCY_CONFLICT", "Conflicting idempotency key.")
                    return self._rpc_ok(req_id, "READ", copy.deepcopy(existing["data"]))

                mat = self.materials.get(args["material_id"])
                if mat is None or mat["user_id"] != uid or mat["status"] != "READY":
                    return self._rpc_err(req_id, "ENTITY_NOT_FOUND", "Material not found.")

                for qid in args["question_ids"]:
                    q = self.questions.get(qid)
                    if q is None or q["user_id"] != uid or q["material_id"] != args["material_id"]:
                        return self._rpc_err(req_id, "ENTITY_NOT_FOUND", "Question not found.")
                    if q["status"] != "VERIFIED":
                        return self._rpc_err(req_id, "STALE_ENTITY_VERSION", "Question is not VERIFIED.")

                stamp = iso(self.now)
                attempt = {
                    "assessment_version": "1.0.0",
                    "attempt_id": args["attempt_id"],
                    "user_id": uid,
                    "material_id": args["material_id"],
                    "origin": args["origin"],
                    "session_outcome_id": args["session_outcome_id"],
                    "status": "IN_PROGRESS",
                    "question_ids": list(args["question_ids"]),
                    "total_questions": len(args["question_ids"]),
                    "valid_response_count": 0,
                    "correct_count": 0,
                    "incorrect_count": 0,
                    "omitted_count": len(args["question_ids"]),
                    "score_percent": None,
                    "started_at": stamp,
                    "submitted_at": None,
                    "created_at": stamp,
                    "updated_at": stamp,
                }
                self.attempts[attempt["attempt_id"]] = copy.deepcopy(attempt)
                self.response_versions[attempt["attempt_id"]] = 0
                self.idempotency[(uid, op, idem_key)] = {"fp": fp, "data": copy.deepcopy(attempt)}
                return self._rpc_ok(req_id, "COMMITTED", attempt)

            if op == "save_quiz_response":
                fp_args = {k: v for k, v in args.items() if k != "include_replay_status"}
                fp = contract.sha256_hex({
                    "schema_version": "1.1", "user_id": uid, "operation": op,
                    "arguments": fp_args, "decision_binding": None,
                })
                existing = self.idempotency.get((uid, op, idem_key))
                if existing is not None:
                    if existing["fp"] != fp:
                        return self._rpc_err(req_id, "IDEMPOTENCY_CONFLICT", "Conflicting idempotency key.")
                    outcome = "READ" if args.get("include_replay_status") else "COMMITTED"
                    return self._rpc_ok(req_id, outcome, copy.deepcopy(existing["data"]))

                attempt = self.attempts.get(args["attempt_id"])
                if attempt is None or attempt["user_id"] != uid:
                    return self._rpc_err(req_id, "ENTITY_NOT_FOUND", "Attempt not found.")
                if attempt["status"] == "SUBMITTED":
                    return self._rpc_err(req_id, "STALE_ENTITY_VERSION", "Attempt already submitted.")
                if args["question_id"] not in attempt["question_ids"]:
                    return self._rpc_err(req_id, "ENTITY_NOT_FOUND", "Question not in attempt.")

                stamp = iso(self.now)
                prev = self.responses.get((args["attempt_id"], args["question_id"]))
                resp = {
                    "response_id": (
                        prev["response_id"]
                        if prev is not None
                        else str(uuid5(UUID(args["attempt_id"]), f"quiz-response:{args['question_id']}"))
                    ),
                    "attempt_id": args["attempt_id"],
                    "question_id": args["question_id"],
                    "user_id": uid,
                    "selected_option_id": args["selected_option_id"],
                    "validity": args["validity"],
                    "is_correct": None,
                    "graded_at": None,
                    "created_at": prev["created_at"] if prev is not None else stamp,
                    "updated_at": stamp,
                }
                self.responses[(args["attempt_id"], args["question_id"])] = copy.deepcopy(resp)
                self.response_versions[args["attempt_id"]] = self.response_versions.get(args["attempt_id"], 0) + 1
                self.idempotency[(uid, op, idem_key)] = {"fp": fp, "data": copy.deepcopy(resp)}
                return self._rpc_ok(req_id, "COMMITTED", resp)

            if op == "submit_quiz_attempt":
                fp = contract.sha256_hex({
                    "schema_version": "1.1", "user_id": uid, "operation": op,
                    "arguments": {"attempt_id": args["attempt_id"]}, "decision_binding": None,
                })
                existing = self.idempotency.get((uid, op, idem_key))
                if existing is not None:
                    if existing["fp"] != fp:
                        return self._rpc_err(req_id, "IDEMPOTENCY_CONFLICT", "Conflicting idempotency key.")
                    outcome = "READ" if args.get("include_replay_status") else "COMMITTED"
                    return self._rpc_ok(req_id, outcome, copy.deepcopy(existing["data"]))

                attempt = self.attempts.get(args["attempt_id"])
                if attempt is None or attempt["user_id"] != uid:
                    return self._rpc_err(req_id, "ENTITY_NOT_FOUND", "Attempt not found.")
                if attempt["status"] == "SUBMITTED":
                    return self._rpc_err(req_id, "STALE_ENTITY_VERSION", "Attempt already submitted.")
                expected_version = args.get("expected_response_version")
                if expected_version is not None and expected_version != self.response_versions.get(attempt["attempt_id"], 0):
                    return self._rpc_err(
                        req_id,
                        "STALE_ENTITY_VERSION",
                        "Attempt responses changed before submit.",
                        field="expected_response_version",
                    )

                updated_attempt = {
                    **attempt,
                    "status": "SUBMITTED",
                    "valid_response_count": args["valid_response_count"],
                    "correct_count": args["correct_count"],
                    "incorrect_count": args["incorrect_count"],
                    "omitted_count": args["omitted_count"],
                    "score_percent": args["score_percent"],
                    "submitted_at": args["submitted_at"],
                    "updated_at": args["submitted_at"],
                }
                self.attempts[attempt["attempt_id"]] = copy.deepcopy(updated_attempt)
                for item in args["graded_responses"]:
                    self.responses[(attempt["attempt_id"], item["question_id"])] = copy.deepcopy(item)
                payload = {"attempt": updated_attempt, "responses": copy.deepcopy(args["graded_responses"])}
                self.idempotency[(uid, op, idem_key)] = {"fp": fp, "data": copy.deepcopy(payload)}
                return self._rpc_ok(req_id, "COMMITTED", payload)

        raise AssertionError(f"Unexpected RPC operation: {op}")

    def test_full_attempt_lifecycle_manual_and_session_handoff(self):
        # 1. Create MANUAL attempt
        create_body = {
            "schema_version": "1.1",
            "material_id": MAT_A,
            "question_ids": [Q_VERIFIED_1, Q_VERIFIED_2, Q_VERIFIED_3, Q_VERIFIED_4],
            "origin": "MANUAL",
            "session_outcome_id": None,
        }
        r1 = self.client.post("/v1/assessment/attempts", headers=self._headers("attempt-create-0001"), json=create_body)
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.headers.get("Idempotency-Replayed"), "false")
        body1 = r1.json()
        self.assertTrue(contract.is_valid("QuizAttemptResult", body1))
        attempt_id = body1["data"]["attempt_id"]
        self.assertEqual(body1["data"]["status"], "IN_PROGRESS")
        self.assertEqual(body1["data"]["origin"], "MANUAL")
        self.assertIsNone(body1["data"]["session_outcome_id"])

        # Replay create with same key -> 200 READ & Idempotency-Replayed: true
        r1_replay = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-create-0001"),
            json=create_body,
        )
        self.assertEqual(r1_replay.status_code, 200)
        self.assertEqual(r1_replay.headers.get("Idempotency-Replayed"), "true")
        self.assertEqual(r1_replay.json()["data"]["attempt_id"], attempt_id)

        # 2. Create SESSION_HANDOFF attempt
        handoff_body = {
            "schema_version": "1.1",
            "material_id": MAT_A,
            "question_ids": [Q_VERIFIED_1],
            "origin": "SESSION_HANDOFF",
            "session_outcome_id": SESSION_OUTCOME_1,
        }
        r_handoff = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-create-handoff-1"),
            json=handoff_body,
        )
        self.assertEqual(r_handoff.status_code, 200)
        self.assertEqual(r_handoff.json()["data"]["origin"], "SESSION_HANDOFF")
        self.assertEqual(r_handoff.json()["data"]["session_outcome_id"], SESSION_OUTCOME_1)

        # 3. Save responses (1 correct MCQ, 1 wrong MCQ, 1 invalid TRUE_FALSE, 1 omitted)
        s1 = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
            headers=self._headers("resp-save-0000001"),
            json={"schema_version": "1.1", "selected_option_id": "B"},
        )
        self.assertEqual(s1.status_code, 200)
        self.assertEqual(s1.headers.get("Idempotency-Replayed"), "false")
        self.assertEqual(s1.json()["data"]["validity"], "VALID")
        self.assertIsNone(s1.json()["data"]["is_correct"])

        # Replay save response
        s1_replay = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
            headers=self._headers("resp-save-0000001"),
            json={"schema_version": "1.1", "selected_option_id": "B"},
        )
        self.assertEqual(s1_replay.status_code, 200, s1_replay.text)
        self.assertEqual(s1_replay.headers.get("Idempotency-Replayed"), "true")

        # Save wrong option on Q_VERIFIED_2
        s2 = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_2}",
            headers=self._headers("resp-save-0000002"),
            json={"schema_version": "1.1", "selected_option_id": "A"},
        )
        self.assertEqual(s2.status_code, 200)
        self.assertEqual(s2.json()["data"]["validity"], "VALID")

        # Save out-of-range option on Q_VERIFIED_3 (TRUE_FALSE)
        s3 = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_3}",
            headers=self._headers("resp-save-0000003"),
            json={"schema_version": "1.1", "selected_option_id": "OUT_OF_RANGE"},
        )
        self.assertEqual(s3.status_code, 200)
        self.assertEqual(s3.json()["data"]["validity"], "INVALID")
        self.assertIsNone(s3.json()["data"]["is_correct"])

        # 4. Submitting while Q_VERIFIED_3 is INVALID fails with 422 INVALID_PARAMETER,
        # preserving IN_PROGRESS, saved choices, and allowing the same Idempotency-Key after repair/clear.
        submit_key = "attempt-submit-0001"
        bad_sub = self.client.post(
            f"/v1/assessment/attempts/{attempt_id}/submit",
            headers=self._headers(submit_key),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(bad_sub.status_code, 422)
        self.assertEqual(bad_sub.headers.get("Idempotency-Replayed"), "false")
        bad_body = bad_sub.json()
        self.assertEqual(bad_body["state"], "ERROR")
        self.assertEqual(bad_body["error"]["code"], "INVALID_PARAMETER")
        self.assertEqual(bad_body["error"]["field"], "selected_option_id")
        self.assertIn("Câu 3", bad_body["error"]["message"])
        self.assertEqual(self.attempts[attempt_id]["status"], "IN_PROGRESS")
        self.assertEqual(self.responses[(attempt_id, Q_VERIFIED_1)]["selected_option_id"], "B")
        self.assertEqual(self.responses[(attempt_id, Q_VERIFIED_2)]["selected_option_id"], "A")
        self.assertEqual(self.responses[(attempt_id, Q_VERIFIED_3)]["selected_option_id"], "OUT_OF_RANGE")
        self.assertNotIn((USER_A, "submit_quiz_attempt", child_key(submit_key, "submit-quiz-attempt")), self.idempotency)

        # Clear invalid option on Q_VERIFIED_3 so it becomes OMITTED
        s3_clear = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_3}",
            headers=self._headers("resp-save-0000003-clr"),
            json={"schema_version": "1.1", "selected_option_id": None},
        )
        self.assertEqual(s3_clear.status_code, 200)
        self.assertEqual(s3_clear.json()["data"]["validity"], "OMITTED")
        self.assertIsNone(s3_clear.json()["data"]["selected_option_id"])
        self.assertIsNone(s3_clear.json()["data"]["is_correct"])

        # 5. Submit and grade attempt with the same Idempotency-Key after clearing invalid choice
        with self._new_client() as restarted:
            sub = restarted.post(
                f"/v1/assessment/attempts/{attempt_id}/submit",
                headers=self._headers(submit_key),
                json={"schema_version": "1.1"},
            )
        self.assertEqual(sub.status_code, 200)
        self.assertEqual(sub.headers.get("Idempotency-Replayed"), "false")
        sub_body = sub.json()
        self.assertTrue(contract.is_valid("QuizAttemptSubmissionResult", sub_body))

        graded_attempt = sub_body["data"]["attempt"]
        self.assertEqual(graded_attempt["status"], "SUBMITTED")
        self.assertEqual(graded_attempt["total_questions"], 4)
        self.assertEqual(graded_attempt["valid_response_count"], 2)
        self.assertEqual(graded_attempt["correct_count"], 1)
        self.assertEqual(graded_attempt["incorrect_count"], 1)
        self.assertEqual(graded_attempt["omitted_count"], 2)
        self.assertEqual(graded_attempt["score_percent"], 25)
        by_qid = {item["question_id"]: item for item in sub_body["data"]["responses"]}
        self.assertEqual(by_qid[Q_VERIFIED_1]["validity"], "VALID")
        self.assertIs(by_qid[Q_VERIFIED_1]["is_correct"], True)
        self.assertEqual(by_qid[Q_VERIFIED_2]["validity"], "VALID")
        self.assertIs(by_qid[Q_VERIFIED_2]["is_correct"], False)
        self.assertEqual(by_qid[Q_VERIFIED_3]["validity"], "OMITTED")
        self.assertIsNone(by_qid[Q_VERIFIED_3]["selected_option_id"])
        self.assertIsNone(by_qid[Q_VERIFIED_3]["is_correct"])
        self.assertEqual(by_qid[Q_VERIFIED_4]["validity"], "OMITTED")
        self.assertIsNone(by_qid[Q_VERIFIED_4]["selected_option_id"])
        self.assertIsNone(by_qid[Q_VERIFIED_4]["is_correct"])

        # Replay submit with same key -> 200 OK & Idempotency-Replayed: true
        sub_replay = self.client.post(
            f"/v1/assessment/attempts/{attempt_id}/submit",
            headers=self._headers("attempt-submit-0001"),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(sub_replay.status_code, 200)
        self.assertEqual(sub_replay.headers.get("Idempotency-Replayed"), "true")

        # Second submit with new key -> 409 STALE_ENTITY_VERSION
        sub_again = self.client.post(
            f"/v1/assessment/attempts/{attempt_id}/submit",
            headers=self._headers("attempt-submit-0002"),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(sub_again.status_code, 409)
        self.assertEqual(sub_again.json()["error"]["code"], "STALE_ENTITY_VERSION")

        # Saving response after submit -> 409 STALE_ENTITY_VERSION
        late_save = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_4}",
            headers=self._headers("resp-save-late-0001"),
            json={"schema_version": "1.1", "selected_option_id": "A"},
        )
        self.assertEqual(late_save.status_code, 409)
        self.assertEqual(late_save.json()["error"]["code"], "STALE_ENTITY_VERSION")

    def test_rejects_draft_or_rejected_questions_and_cross_user_access(self):
        # Attempt with DRAFT question -> 409
        for qid in (Q_DRAFT_1, Q_REJECTED_1):
            r = self.client.post(
                "/v1/assessment/attempts",
                headers=self._headers(f"attempt-unverified-{qid[-4:]}"),
                json={
                    "schema_version": "1.1",
                    "material_id": MAT_A,
                    "question_ids": [Q_VERIFIED_1, qid],
                    "origin": "MANUAL",
                    "session_outcome_id": None,
                },
            )
            self.assertEqual(r.status_code, 409)
            self.assertEqual(r.json()["error"]["code"], "STALE_ENTITY_VERSION")

        # Invalid origin/session_outcome_id combinations -> 422
        bad_manual = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-bad-manual-01"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1],
                "origin": "MANUAL",
                "session_outcome_id": SESSION_OUTCOME_1,
            },
        )
        self.assertEqual(bad_manual.status_code, 422)

        bad_handoff = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-bad-handoff-1"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1],
                "origin": "SESSION_HANDOFF",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(bad_handoff.status_code, 422)

        # Create valid attempt as USER_A, then USER_B tries to save response and submit -> 404
        ok_create = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-owner-a-0001", USER_A),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1],
                "origin": "MANUAL",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(ok_create.status_code, 200)
        attempt_id = ok_create.json()["data"]["attempt_id"]

        cross_put = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
            headers=self._headers("cross-user-put-0001", USER_B),
            json={"schema_version": "1.1", "selected_option_id": "B"},
        )
        self.assertEqual(cross_put.status_code, 404)
        self.assertEqual(cross_put.json()["error"]["code"], "ENTITY_NOT_FOUND")

        cross_submit = self.client.post(
            f"/v1/assessment/attempts/{attempt_id}/submit",
            headers=self._headers("cross-user-sub-0001", USER_B),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(cross_submit.status_code, 404)
        self.assertEqual(cross_submit.json()["error"]["code"], "ENTITY_NOT_FOUND")

    def test_save_replay_owns_idempotency_and_response_version(self):
        created = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-save-ver-0001"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1],
                "origin": "MANUAL",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(created.status_code, 200)
        attempt_id = created.json()["data"]["attempt_id"]
        self.assertEqual(self.response_versions[attempt_id], 0)

        self.rpc_calls.clear()
        save1 = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
            headers=self._headers("resp-ver-save-000001"),
            json={"schema_version": "1.1", "selected_option_id": "B"},
        )
        self.assertEqual(save1.status_code, 200)
        self.assertEqual(save1.headers.get("Idempotency-Replayed"), "false")
        self.assertTrue(contract.is_valid("QuizResponseResult", save1.json()))
        self.assertEqual(self.response_versions[attempt_id], 1)

        save1_replay = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
            headers=self._headers("resp-ver-save-000001"),
            json={"schema_version": "1.1", "selected_option_id": "B"},
        )
        self.assertEqual(save1_replay.status_code, 200)
        self.assertEqual(save1_replay.headers.get("Idempotency-Replayed"), "true")
        self.assertTrue(contract.is_valid("QuizResponseResult", save1_replay.json()))
        self.assertEqual(save1_replay.json()["outcome"], "COMMITTED")
        self.assertEqual(self.response_versions[attempt_id], 1)

        save2 = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
            headers=self._headers("resp-ver-save-000002"),
            json={"schema_version": "1.1", "selected_option_id": "A"},
        )
        self.assertEqual(save2.status_code, 200)
        self.assertEqual(save2.headers.get("Idempotency-Replayed"), "false")
        self.assertEqual(self.response_versions[attempt_id], 2)

        self.assertEqual([op for op, _ in self.rpc_calls if op == "lookup_operation_result"], [])
        save_envs = [env for op, env in self.rpc_calls if op == "save_quiz_response"]
        self.assertEqual(len(save_envs), 3)
        self.assertTrue(all(env["arguments"].get("include_replay_status") is True for env in save_envs))

    def test_submit_same_key_race_replays_when_second_commits_before_first_snapshot(self):
        created = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-submit-race-c1"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1, Q_VERIFIED_2],
                "origin": "MANUAL",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(created.status_code, 200)
        attempt_id = created.json()["data"]["attempt_id"]

        saved = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
            headers=self._headers("resp-submit-race-0001"),
            json={"schema_version": "1.1", "selected_option_id": "B"},
        )
        self.assertEqual(saved.status_code, 200)

        race_key = "attempt-submit-race-k1"
        self.rpc_calls.clear()
        first_at_snapshot = threading.Event()
        second_committed = threading.Event()
        hook_lock = threading.Lock()
        hook_armed = True

        def pause_first_snapshot():
            nonlocal hook_armed
            with hook_lock:
                if not hook_armed:
                    return
                hook_armed = False
            first_at_snapshot.set()
            if not second_committed.wait(timeout=5):
                raise AssertionError("Timed out waiting for second submit commit.")

        first_result: dict[str, object] = {}

        def run_first():
            try:
                first_result["response"] = self.client.post(
                    f"/v1/assessment/attempts/{attempt_id}/submit",
                    headers=self._headers(race_key),
                    json={"schema_version": "1.1"},
                )
            except BaseException as exc:  # pragma: no cover - surfaced below
                first_result["error"] = exc
            finally:
                first_at_snapshot.set()

        self.before_context_snapshot = pause_first_snapshot
        t1 = threading.Thread(target=run_first, daemon=True)
        t1.start()
        try:
            self.assertTrue(first_at_snapshot.wait(timeout=5))
            self.assertIsNone(first_result.get("error"))
            with self._new_client() as second_client:
                try:
                    r2 = second_client.post(
                        f"/v1/assessment/attempts/{attempt_id}/submit",
                        headers=self._headers(race_key),
                        json={"schema_version": "1.1"},
                    )
                finally:
                    second_committed.set()
            t1.join(timeout=5)
            self.assertFalse(t1.is_alive())
        finally:
            second_committed.set()
            self.before_context_snapshot = None

        self.assertIsNone(first_result.get("error"))
        r1 = first_result["response"]
        self.assertIsNotNone(r1)
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 200)

        replayed_headers = [r1.headers.get("Idempotency-Replayed"), r2.headers.get("Idempotency-Replayed")]
        self.assertEqual(replayed_headers, ["true", "false"])

        body1 = r1.json()
        body2 = r2.json()
        self.assertTrue(contract.is_valid("QuizAttemptSubmissionResult", body1))
        self.assertTrue(contract.is_valid("QuizAttemptSubmissionResult", body2))
        self.assertEqual(body1["outcome"], "COMMITTED")
        self.assertEqual(body2["outcome"], "COMMITTED")
        self.assertEqual(body1["data"], body2["data"])

        submit_envs = [env for op, env in self.rpc_calls if op == "submit_quiz_attempt"]
        self.assertEqual(len(submit_envs), 1)
        self.assertTrue(submit_envs[0]["arguments"].get("include_replay_status"))
        lookup_calls = [op for op, _ in self.rpc_calls if op == "lookup_operation_result"]
        self.assertEqual(len(lookup_calls), 3)

    def test_submit_recovers_from_stale_response_version_and_resubmits_same_key(self):
        created = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-autosave-rec-c1"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1, Q_VERIFIED_2],
                "origin": "MANUAL",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(created.status_code, 200)
        attempt_id = created.json()["data"]["attempt_id"]

        initial_save = self.client.put(
            f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
            headers=self._headers("resp-autosave-rec-001"),
            json={"schema_version": "1.1", "selected_option_id": "A"},
        )
        self.assertEqual(initial_save.status_code, 200)
        self.assertEqual(self.response_versions[attempt_id], 1)

        autosave_calls = 0

        def autosave_once_before_submit():
            nonlocal autosave_calls
            if autosave_calls > 0:
                return
            autosave_calls += 1
            with self._new_client() as autosave_client:
                saved = autosave_client.put(
                    f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
                    headers=self._headers("resp-autosave-rec-002"),
                    json={"schema_version": "1.1", "selected_option_id": "B"},
                )
            self.assertEqual(saved.status_code, 200)

        submit_key = "attempt-submit-recover-1"
        self.rpc_calls.clear()
        self.before_submit = autosave_once_before_submit
        try:
            res = self.client.post(
                f"/v1/assessment/attempts/{attempt_id}/submit",
                headers=self._headers(submit_key),
                json={"schema_version": "1.1"},
            )
        finally:
            self.before_submit = None

        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers.get("Idempotency-Replayed"), "false")
        body = res.json()
        self.assertTrue(contract.is_valid("QuizAttemptSubmissionResult", body))
        self.assertEqual(body["outcome"], "COMMITTED")
        graded_attempt = body["data"]["attempt"]
        self.assertEqual(graded_attempt["status"], "SUBMITTED")
        self.assertEqual(graded_attempt["valid_response_count"], 1)
        self.assertEqual(graded_attempt["correct_count"], 1)
        self.assertEqual(graded_attempt["incorrect_count"], 0)
        self.assertEqual(graded_attempt["omitted_count"], 1)
        self.assertEqual(graded_attempt["score_percent"], 50)
        self.assertEqual(self.response_versions[attempt_id], 2)

        submit_envs = [env for op, env in self.rpc_calls if op == "submit_quiz_attempt"]
        self.assertEqual(len(submit_envs), 2)
        self.assertEqual([env["arguments"]["expected_response_version"] for env in submit_envs], [1, 2])
        expected_idem = child_key(submit_key, "submit-quiz-attempt")
        self.assertTrue(all(env["execution_context"]["idempotency_key"] == expected_idem for env in submit_envs))

        lookup_calls = [op for op, _ in self.rpc_calls if op == "lookup_operation_result"]
        self.assertEqual(len(lookup_calls), 1)

    def test_submit_returns_503_after_three_stale_attempts_then_same_key_succeeds(self):
        created = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-autosave-503-c1"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1, Q_VERIFIED_2],
                "origin": "MANUAL",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(created.status_code, 200)
        attempt_id = created.json()["data"]["attempt_id"]
        self.assertEqual(self.response_versions[attempt_id], 0)

        churn_count = 0

        def churn_before_submit():
            nonlocal churn_count
            churn_count += 1
            option = "A" if churn_count % 2 == 1 else "B"
            with self._new_client() as autosave_client:
                saved = autosave_client.put(
                    f"/v1/assessment/attempts/{attempt_id}/responses/{Q_VERIFIED_1}",
                    headers=self._headers(f"resp-churn-0000000{churn_count}"),
                    json={"schema_version": "1.1", "selected_option_id": option},
                )
            self.assertEqual(saved.status_code, 200)

        submit_key = "attempt-submit-churn-01"
        expected_idem = child_key(submit_key, "submit-quiz-attempt")
        self.rpc_calls.clear()
        self.before_submit = churn_before_submit
        try:
            r_fail = self.client.post(
                f"/v1/assessment/attempts/{attempt_id}/submit",
                headers=self._headers(submit_key),
                json={"schema_version": "1.1"},
            )
        finally:
            self.before_submit = None

        self.assertEqual(r_fail.status_code, 503)
        self.assertEqual(r_fail.headers.get("Retry-After"), "1")
        self.assertEqual(r_fail.headers.get("Idempotency-Replayed"), "false")
        err_body = r_fail.json()
        self.assertEqual(err_body["state"], "ERROR")
        self.assertEqual(err_body["error"]["code"], "SERVICE_UNAVAILABLE")
        self.assertTrue(err_body["error"]["retryable"])
        self.assertEqual(churn_count, 3)
        self.assertEqual(self.response_versions[attempt_id], 3)
        self.assertEqual(self.attempts[attempt_id]["status"], "IN_PROGRESS")
        self.assertNotIn((USER_A, "submit_quiz_attempt", expected_idem), self.idempotency)

        submit_envs = [env for op, env in self.rpc_calls if op == "submit_quiz_attempt"]
        self.assertEqual(len(submit_envs), 3)
        self.assertEqual([env["arguments"]["expected_response_version"] for env in submit_envs], [0, 1, 2])
        self.assertTrue(all(env["execution_context"]["idempotency_key"] == expected_idem for env in submit_envs))

        self.rpc_calls.clear()
        r_ok = self.client.post(
            f"/v1/assessment/attempts/{attempt_id}/submit",
            headers=self._headers(submit_key),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(r_ok.status_code, 200)
        self.assertEqual(r_ok.headers.get("Idempotency-Replayed"), "false")
        ok_body = r_ok.json()
        self.assertTrue(contract.is_valid("QuizAttemptSubmissionResult", ok_body))
        self.assertEqual(ok_body["data"]["attempt"]["status"], "SUBMITTED")
        self.assertEqual(ok_body["data"]["attempt"]["incorrect_count"], 1)
        self.assertEqual(ok_body["data"]["attempt"]["score_percent"], 0)
        self.assertIn((USER_A, "submit_quiz_attempt", expected_idem), self.idempotency)

        followup_submits = [env for op, env in self.rpc_calls if op == "submit_quiz_attempt"]
        self.assertEqual(len(followup_submits), 1)
        self.assertEqual(followup_submits[0]["arguments"]["expected_response_version"], 3)

    def test_submit_mixed_ten_all_omitted_no_omitted_and_repair_flow(self):
        ten_qids = [f"00000000-0000-4000-8000-0000000008{i:02d}" for i in range(1, 11)]
        for qid in ten_qids:
            self.questions[qid] = _make_question(qid, answer_key="B", status="VERIFIED")

        # 1. Mixed 10 questions: 1 correct, 5 wrong, 4 omitted -> 10%
        c_mix = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-mix10-create-1"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": ten_qids,
                "origin": "MANUAL",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(c_mix.status_code, 200)
        mix_attempt_id = c_mix.json()["data"]["attempt_id"]

        for idx, opt in enumerate(["B", "A", "C", "D", "A", "C", None]):
            save = self.client.put(
                f"/v1/assessment/attempts/{mix_attempt_id}/responses/{ten_qids[idx]}",
                headers=self._headers(f"resp-mix10-save-000{idx}"),
                json={"schema_version": "1.1", "selected_option_id": opt},
            )
            self.assertEqual(save.status_code, 200)

        sub_mix = self.client.post(
            f"/v1/assessment/attempts/{mix_attempt_id}/submit",
            headers=self._headers("attempt-mix10-submit-1"),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(sub_mix.status_code, 200)
        self.assertTrue(contract.is_valid("QuizAttemptSubmissionResult", sub_mix.json()))
        mix_att = sub_mix.json()["data"]["attempt"]
        self.assertEqual(
            (
                mix_att["total_questions"],
                mix_att["valid_response_count"],
                mix_att["correct_count"],
                mix_att["incorrect_count"],
                mix_att["omitted_count"],
                mix_att["score_percent"],
            ),
            (10, 6, 1, 5, 4, 10),
        )
        mix_by_qid = {r["question_id"]: r for r in sub_mix.json()["data"]["responses"]}
        for qid in ten_qids[6:]:
            self.assertEqual(mix_by_qid[qid]["validity"], "OMITTED")
            self.assertIsNone(mix_by_qid[qid]["selected_option_id"])
            self.assertIsNone(mix_by_qid[qid]["is_correct"])

        # 2. All omitted -> 0%
        c_omit = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-omit-create-01"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1, Q_VERIFIED_3],
                "origin": "MANUAL",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(c_omit.status_code, 200)
        omit_attempt_id = c_omit.json()["data"]["attempt_id"]
        sub_omit = self.client.post(
            f"/v1/assessment/attempts/{omit_attempt_id}/submit",
            headers=self._headers("attempt-omit-submit-01"),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(sub_omit.status_code, 200)
        self.assertTrue(contract.is_valid("QuizAttemptSubmissionResult", sub_omit.json()))
        omit_att = sub_omit.json()["data"]["attempt"]
        self.assertEqual(
            (
                omit_att["total_questions"],
                omit_att["valid_response_count"],
                omit_att["correct_count"],
                omit_att["incorrect_count"],
                omit_att["omitted_count"],
                omit_att["score_percent"],
            ),
            (2, 0, 0, 0, 2, 0),
        )
        for resp in sub_omit.json()["data"]["responses"]:
            self.assertEqual(resp["validity"], "OMITTED")
            self.assertIsNone(resp["selected_option_id"])
            self.assertIsNone(resp["is_correct"])

        # 3. No omitted control -> 3/4 = 75%
        c_full = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-full-create-01"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1, Q_VERIFIED_2, Q_VERIFIED_3, Q_VERIFIED_4],
                "origin": "MANUAL",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(c_full.status_code, 200)
        full_attempt_id = c_full.json()["data"]["attempt_id"]
        for idx, (qid, opt) in enumerate(
            [(Q_VERIFIED_1, "B"), (Q_VERIFIED_2, "D"), (Q_VERIFIED_3, "TRUE"), (Q_VERIFIED_4, "C")]
        ):
            r_save = self.client.put(
                f"/v1/assessment/attempts/{full_attempt_id}/responses/{qid}",
                headers=self._headers(f"resp-full-save-0000{idx}"),
                json={"schema_version": "1.1", "selected_option_id": opt},
            )
            self.assertEqual(r_save.status_code, 200)
        sub_full = self.client.post(
            f"/v1/assessment/attempts/{full_attempt_id}/submit",
            headers=self._headers("attempt-full-submit-01"),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(sub_full.status_code, 200)
        full_att = sub_full.json()["data"]["attempt"]
        self.assertEqual(
            (
                full_att["total_questions"],
                full_att["valid_response_count"],
                full_att["correct_count"],
                full_att["incorrect_count"],
                full_att["omitted_count"],
                full_att["score_percent"],
            ),
            (4, 4, 3, 1, 0, 75),
        )

        # 4. Invalid selection rejected -> repair to valid option -> same key submits; malformed payload still rejected
        c_rep = self.client.post(
            "/v1/assessment/attempts",
            headers=self._headers("attempt-repair-crt-001"),
            json={
                "schema_version": "1.1",
                "material_id": MAT_A,
                "question_ids": [Q_VERIFIED_1, Q_VERIFIED_2],
                "origin": "MANUAL",
                "session_outcome_id": None,
            },
        )
        self.assertEqual(c_rep.status_code, 200)
        rep_attempt_id = c_rep.json()["data"]["attempt_id"]

        bad_body_resp = self.client.post(
            f"/v1/assessment/attempts/{rep_attempt_id}/submit",
            headers=self._headers("attempt-bad-body-00001"),
            json={"schema_version": "1.1", "unexpected_field": True},
        )
        self.assertEqual(bad_body_resp.status_code, 422)
        self.assertEqual(bad_body_resp.json()["error"]["code"], "INVALID_PARAMETER")

        save_inv = self.client.put(
            f"/v1/assessment/attempts/{rep_attempt_id}/responses/{Q_VERIFIED_2}",
            headers=self._headers("resp-repair-inv-000001"),
            json={"schema_version": "1.1", "selected_option_id": "Z_INVALID"},
        )
        self.assertEqual(save_inv.status_code, 200)
        self.assertEqual(save_inv.json()["data"]["validity"], "INVALID")

        rep_submit_key = "attempt-repair-sub-001"
        rej = self.client.post(
            f"/v1/assessment/attempts/{rep_attempt_id}/submit",
            headers=self._headers(rep_submit_key),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(rej.status_code, 422)
        self.assertEqual(rej.json()["error"]["code"], "INVALID_PARAMETER")
        self.assertEqual(rej.json()["error"]["field"], "selected_option_id")
        self.assertIn("Câu 2", rej.json()["error"]["message"])
        self.assertEqual(self.attempts[rep_attempt_id]["status"], "IN_PROGRESS")

        save_fix = self.client.put(
            f"/v1/assessment/attempts/{rep_attempt_id}/responses/{Q_VERIFIED_2}",
            headers=self._headers("resp-repair-fix-000001"),
            json={"schema_version": "1.1", "selected_option_id": "D"},
        )
        self.assertEqual(save_fix.status_code, 200)
        self.assertEqual(save_fix.json()["data"]["validity"], "VALID")

        ok_rep = self.client.post(
            f"/v1/assessment/attempts/{rep_attempt_id}/submit",
            headers=self._headers(rep_submit_key),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(ok_rep.status_code, 200)
        self.assertEqual(ok_rep.headers.get("Idempotency-Replayed"), "false")
        self.assertEqual(ok_rep.json()["data"]["attempt"]["score_percent"], 50)

        rep_replay = self.client.post(
            f"/v1/assessment/attempts/{rep_attempt_id}/submit",
            headers=self._headers(rep_submit_key),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(rep_replay.status_code, 200)
        self.assertEqual(rep_replay.headers.get("Idempotency-Replayed"), "true")
        self.assertEqual(rep_replay.json()["data"], ok_rep.json()["data"])

    def test_legacy_submitted_cached_receipt_replays_preserving_null_score(self):
        attempt_id = "00000000-0000-4000-8000-000000000901"
        legacy_key = "attempt-legacy-replay-1"
        stamp = iso(self.now)
        legacy_attempt = {
            "assessment_version": "1.0.0",
            "attempt_id": attempt_id,
            "user_id": USER_A,
            "material_id": MAT_A,
            "origin": "MANUAL",
            "session_outcome_id": None,
            "status": "SUBMITTED",
            "question_ids": [Q_VERIFIED_1],
            "total_questions": 1,
            "valid_response_count": 0,
            "correct_count": 0,
            "incorrect_count": 0,
            "omitted_count": 1,
            "score_percent": None,
            "started_at": stamp,
            "submitted_at": stamp,
            "created_at": stamp,
            "updated_at": stamp,
        }
        legacy_response = {
            "response_id": str(uuid5(UUID(attempt_id), f"quiz-response:{Q_VERIFIED_1}")),
            "attempt_id": attempt_id,
            "question_id": Q_VERIFIED_1,
            "user_id": USER_A,
            "selected_option_id": None,
            "validity": "OMITTED",
            "is_correct": None,
            "graded_at": stamp,
            "created_at": stamp,
            "updated_at": stamp,
        }
        self.attempts[attempt_id] = copy.deepcopy(legacy_attempt)
        self.responses[(attempt_id, Q_VERIFIED_1)] = copy.deepcopy(legacy_response)
        idem = child_key(legacy_key, "submit-quiz-attempt")
        fp = contract.sha256_hex({
            "schema_version": "1.1",
            "user_id": USER_A,
            "operation": "submit_quiz_attempt",
            "arguments": {"attempt_id": attempt_id},
            "decision_binding": None,
        })
        self.idempotency[(USER_A, "submit_quiz_attempt", idem)] = {
            "fp": fp,
            "data": {"attempt": legacy_attempt, "responses": [legacy_response]},
        }

        replayed = self.client.post(
            f"/v1/assessment/attempts/{attempt_id}/submit",
            headers=self._headers(legacy_key),
            json={"schema_version": "1.1"},
        )
        self.assertEqual(replayed.status_code, 200)
        self.assertEqual(replayed.headers.get("Idempotency-Replayed"), "true")
        self.assertIsNone(replayed.json()["data"]["attempt"]["score_percent"])
        self.assertEqual(replayed.json()["data"]["attempt"]["valid_response_count"], 0)


if __name__ == "__main__":
    unittest.main()
