"""Chuẩn bị, xem lại và xử lý quyết định cho action F1."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

from ..clients.rpc import child_key, iso
from ..f1.planning.generate import generate
from ..nlu.extractor import Extractor
from .chat import ChatProcessor
from .workflow_ports import Clock, RpcCall, WorkflowError
from .workflow_shared import (
    AWAITING, DONE_TEXT, FORM_TEXT, INTENT, MAX_DEADLINE_DAYS, MAX_PLAN_DAYS, POLICY_DEFAULT, PRODUCT_TIMEZONE,
    Terminal, _ok, day_limit, deadline_instant, default_task_color, end_instant_from_start, minute_instant, reply,
)


class ActionProcessor:
    def __init__(self, rpc: RpcCall, clock: Clock, extractor: Extractor, timezone: str = PRODUCT_TIMEZONE, *,
                 questions=None, recommendations=None, learning_outcomes=None):
        if timezone != PRODUCT_TIMEZONE:
            raise ValueError(f"timezone must be {PRODUCT_TIMEZONE}")
        self.rpc, self.clock = rpc, clock
        self.questions_ops = questions
        self.recommendations_ops = recommendations
        self.learning_outcomes_ops = learning_outcomes
        self.chat = ChatProcessor(self, extractor, clock=clock, timezone=timezone)

    def step(self, ctx, operation: str, arguments: dict, **kwargs) -> dict:
        """Một bước database. Lỗi nghiệp vụ chuyển thành Terminal; lỗi tạm thời truyền lên để thử lại."""
        result = self.rpc(ctx, operation, arguments, **kwargs)
        if result.get("outcome") == "ERROR":
            error = result["error"]
            if error["code"] in ("SERVICE_UNAVAILABLE", "INTERNAL_ERROR", "UNAUTHENTICATED"):
                raise WorkflowError(error["code"], error["message"], retryable=True, retry_after=1)
            raise Terminal(error["code"], error["message"], error.get("field"))
        return result

    def dispatch(self, ctx, receipt, http_operation, key, body, path):
        if http_operation == "send_message":
            return self.chat.handle_message(ctx, receipt, key, body)
        if http_operation == "prepare_action":
            return self.prepare(ctx, receipt, key, body)
        if http_operation == "create_revision_recommendation":
            if self.recommendations_ops is None:
                raise Terminal("UNSUPPORTED_OPERATION", "Revision recommendations are not configured.")
            return self.recommendations_ops.create(ctx, receipt, key, body)
        if http_operation == "generate_question_drafts":
            if self.questions_ops is None:
                raise Terminal("UNSUPPORTED_OPERATION", "Question draft generation is not configured.")
            return self.questions_ops.generate_drafts(ctx, receipt, key, body)
        if http_operation == "submit_decision":
            return self.decide(ctx, receipt, key, body)
        return self.review(ctx, receipt, key, body, path["action_id"])

    def workflow_context(self, ctx, conversation: str, action_id: str | None, key: str, tolerate_absent: bool):
        try:
            return self.step(ctx, "get_workflow_context", {"conversation_id": conversation, "action_id": action_id,
                                                           "message_id": None}, conversation_id=conversation)["data"]
        except Terminal as exc:
            if tolerate_absent and exc.error["code"] == "ENTITY_NOT_FOUND":
                return {"active_action": None, "selected_action": None}
            raise

    @staticmethod
    def pending_shell(ctx, action_id, conversation, intent, state, *, candidate_id, draft, missing):
        now = iso(datetime.now(timezone.utc))
        return {"action_id": action_id, "user_id": ctx.user_id, "conversation_id": conversation, "version": 1,
                "intent": intent, "state": state, "requires_review": False, "candidate_id": candidate_id,
                "proposal_id": None, "draft_arguments": draft, "missing_fields": missing, "ambiguities": [],
                "depends_on_action_id": None, "created_at": now, "updated_at": now}

    def prepare(self, ctx, receipt, key, body):
        operation, arguments, conversation = body["operation"], body["arguments"], body["conversation_id"]
        if operation in ("set_availability", "set_busy_interval") and arguments.get("window"):
            self.validate_window_order(arguments["window"])
        slots = None
        if operation == "create_task_candidate":
            slots = self.normalize_slots(arguments["slots"])
            self.validate_task_slots(slots, now=self.clock())
            questions = self.questions(slots)
            if questions:
                return 200, reply(ctx.request_id, "NEEDS_CLARIFICATION", "Cần thêm thông tin để lưu công việc.", questions=questions)
        if self.workflow_context(ctx, conversation, None, key, True)["active_action"] is not None:
            raise Terminal("ACTION_REVIEW_REQUIRED", "Hãy xem lại hoặc hủy thao tác đang chờ trước khi tạo thao tác mới.")
        message_id = receipt["message_id"]
        self.step(ctx, "record_source_message", {"message": {
            "message_id": message_id, "user_id": ctx.user_id, "conversation_id": conversation, "source": "UI",
            "role": "USER", "text": FORM_TEXT[operation], "received_at": receipt["created_at"]}},
            conversation_id=conversation, idempotency_key=child_key(key, "message"), message_id=message_id)
        built = self.build_action(ctx, action_id=receipt["action_id"], message_id=message_id, key=key, tag="",
                                  conversation=conversation, operation=operation, arguments=arguments, slots=slots)
        if "report" in built:
            return 200, self.report_reply(ctx, built["report"])
        return 200, self.awaiting_reply(ctx, built["presentation"], built["target"])

    @staticmethod
    def validate_window_order(window: dict) -> None:
        if window.get("recurrence") == "WEEKLY":
            reversed_window = bool(window.get("start_time") and window.get("end_time") and
                                   window["start_time"] >= window["end_time"])
        else:
            try:
                reversed_window = bool(window.get("start_at") and window.get("end_at") and
                                       datetime.fromisoformat(window["start_at"].replace("Z", "+00:00")) >=
                                       datetime.fromisoformat(window["end_at"].replace("Z", "+00:00")))
            except (TypeError, ValueError):
                reversed_window = False
        if reversed_window:
            raise Terminal("INVALID_PARAMETER", "Giờ kết thúc phải sau giờ bắt đầu.")

    @staticmethod
    def normalize_slots(raw: dict) -> dict:
        slots = dict(raw)
        slots.pop("course_label", None)
        if type(slots.get("priority")) is float and slots["priority"] == 1.0:
            slots["priority"] = 1
        if slots.get("deadline_timezone") is None:
            slots["deadline_timezone"] = PRODUCT_TIMEZONE
        if slots.get("deadline_precision") is None and slots.get("deadline_date") is not None:
            slots["deadline_precision"] = "DATE"
        if slots.get("deadline_precision") == "DATE" and slots.get("deadline_at") is None:
            slots["deadline_at"] = deadline_instant(slots)
        for field in ("start_at", "available_from_at", "deadline_at"):
            if slots.get(field) is not None:
                aligned = minute_instant(slots[field], ceiling=field != "deadline_at")
                if aligned is not None:
                    slots[field] = aligned
        if slots.get("start_at") is not None:
            if slots.get("available_from_at") is None:
                slots["available_from_at"] = slots["start_at"]
            if (
                slots.get("deadline_precision") in (None, "DATETIME")
                and slots.get("deadline_at") is None
                and slots.get("estimated_minutes") is not None
            ):
                slots["deadline_precision"] = "DATETIME"
                slots["deadline_at"] = end_instant_from_start(slots["start_at"], slots["estimated_minutes"])
        if not (isinstance(slots.get("color"), str) and slots["color"].strip()):
            slots["color"] = default_task_color(slots)
        return slots

    @staticmethod
    def validate_task_slots(slots: dict, now: datetime | None = None) -> None:
        minutes = slots.get("estimated_minutes")
        if type(minutes) is int and minutes <= 0:
            raise Terminal("INVALID_PARAMETER", "Thời lượng dự kiến phải lớn hơn 0 phút.", "estimated_minutes")
        if type(minutes) is int and minutes > 1440:
            raise Terminal("INVALID_PARAMETER", "Thời lượng dự kiến không được quá 1440 phút.", "estimated_minutes")
        try:
            start = datetime.fromisoformat(slots["start_at"].replace("Z", "+00:00")) if slots.get("start_at") else None
            deadline = datetime.fromisoformat(slots["deadline_at"].replace("Z", "+00:00")) if slots.get("deadline_at") else None
            available = datetime.fromisoformat(slots["available_from_at"].replace("Z", "+00:00")) if slots.get("available_from_at") else None
        except (TypeError, ValueError):
            return
        if now and deadline and deadline < now:
            raise Terminal("INVALID_PARAMETER", "Hạn hoàn thành đã qua.", "deadline_at")
        if now and deadline and deadline > day_limit(now, MAX_DEADLINE_DAYS):
            raise Terminal("INVALID_PARAMETER", f"Hạn hoàn thành tối đa là {MAX_DEADLINE_DAYS} ngày kể từ hôm nay.",
                           "deadline_at")
        if start and deadline and deadline <= start:
            raise Terminal("INVALID_PARAMETER", "Thời gian bắt đầu phải trước hạn hoàn thành.", "start_at")
        if available and deadline and available > deadline:
            raise Terminal("INVALID_PARAMETER", "Thời gian có thể bắt đầu phải trước hạn hoàn thành.", "available_from_at")
        if start and deadline and type(minutes) is int and (deadline - start).total_seconds() < minutes * 60:
            raise Terminal("INVALID_PARAMETER", "Khoảng thời gian trước hạn không đủ cho thời lượng dự kiến.", "deadline_at")

    @staticmethod
    def validate_plan_period(scope: dict, now: datetime) -> None:
        try:
            end = datetime.fromisoformat(scope["end_at"].replace("Z", "+00:00"))
        except (KeyError, TypeError, ValueError):
            return  # hình dạng sai do contract/engine từ chối
        if end > day_limit(now, MAX_PLAN_DAYS):
            raise Terminal("INVALID_PARAMETER", f"Chỉ xếp lịch tối đa {MAX_PLAN_DAYS} ngày kể từ hôm nay.",
                           "generation_scope")

    @staticmethod
    def report_reply(ctx, report: dict) -> dict:
        text = "Lịch hiện tại đã phù hợp, không có thay đổi." if report["coverage"] == "NO_CHANGE" \
            else "Chưa xếp được khối học nào trong khoảng thời gian này."
        return reply(ctx.request_id, "SUCCEEDED", text, result=_ok(ctx.request_id, "READ", report))

    def build_action(self, ctx, *, action_id, message_id, key, tag, conversation, operation, arguments, slots=None,
                     missing=None) -> dict:
        """Tạo bản nháp/đề xuất và nội dung hiển thị để duyệt do server cấp cho một thao tác.

        Trả {"presentation", "target"}, hoặc {"report"} khi engine không có thay đổi để đề xuất.
        `tag` phân biệt khóa chống ghi trùng của nhiều thao tác trong cùng một yêu cầu."""
        if operation == "generate_study_plan":
            return self.build_plan(ctx, action_id, message_id, key, tag, conversation, arguments)
        if operation == "create_task_candidate":
            candidate = self.step(ctx, "create_task_candidate", {"slots": slots}, conversation_id=conversation,
                                  idempotency_key=child_key(key, f"candidate{tag}"), message_id=message_id)["data"]
            pending = self.pending_shell(ctx, action_id, conversation, "CREATE_TASK",
                                         "AWAITING_CLARIFICATION" if missing else "AWAITING_CONFIRMATION",
                                         candidate_id=candidate["candidate_id"], draft={"slots": slots}, missing=missing or [])
            command = None if missing else {"schema_version": "1.1", "operation": "confirm_task", "arguments": {
                "candidate_id": candidate["candidate_id"], "expected_candidate_version": candidate["version"]}}
            presentation = {"kind": "ACTION_PRESENTATION", "pending_action": pending, "candidate": candidate,
                            "proposal": None, "normalized_command": command, "effective_policy": None,
                            "schedule_confirmation": None}
            target = ("TASK_CANDIDATE", candidate["candidate_id"], candidate["version"])
        else:
            command = {"schema_version": "1.1", "operation": operation, "arguments": arguments}
            policy = self.effective_policy(ctx, arguments) if operation == "set_scheduling_preferences" else None
            pending = self.pending_shell(ctx, action_id, conversation, INTENT[operation], "AWAITING_APPROVAL",
                                         candidate_id=None, draft=arguments, missing=[])
            presentation = {"kind": "ACTION_PRESENTATION", "pending_action": pending, "candidate": None, "proposal": None,
                            "normalized_command": command, "effective_policy": policy, "schedule_confirmation": None}
            target = ("PENDING_ACTION", action_id, 1)
        stored = self.step(ctx, "prepare_pending_action", {"presentation": presentation, "expected_action_version": None},
                           conversation_id=conversation, idempotency_key=child_key(key, f"prepare{tag}"),
                           message_id=message_id)["data"]
        return {"presentation": stored, "target": target}

    def build_plan(self, ctx, action_id, message_id, key, tag, conversation, arguments) -> dict:
        """Engine -> lưu đề xuất -> thao tác chờ duyệt. Chỉ trở thành lịch hiện hành sau khi được duyệt."""
        self.validate_plan_period(arguments["generation_scope"], self.clock())
        self.step(ctx, "ensure_user_context", {})
        snapshot = self.step(ctx, "get_scheduling_context", {"generation_scope": arguments["generation_scope"]},
                             conversation_id=conversation)["data"]
        try:
            generated = generate(snapshot, arguments, now=self.clock())
        except ValueError as exc:
            raise Terminal("INVALID_PARAMETER", f"Dữ liệu lập lịch không hợp lệ: {exc}") from None
        if generated.conflicts:
            first = generated.conflicts[0]
            code = "ACTIVE_BLOCK_REQUIRES_REVIEW" if first.code == "ACTIVE_BLOCK_REQUIRES_REVIEW" else "INVALID_PARAMETER"
            raise Terminal(code, first.message)
        if generated.report is not None:
            return {"report": generated.report}
        proposal = self.step(ctx, "persist_plan_proposal", {"command_arguments": arguments, "proposal": generated.proposal},
                             conversation_id=conversation, idempotency_key=child_key(key, f"generate{tag}"),
                             message_id=message_id)["data"]
        pending = self.pending_shell(ctx, action_id, conversation, "GENERATE_STUDY_PLAN", "AWAITING_APPROVAL",
                                     candidate_id=None, draft=arguments, missing=[])
        pending["proposal_id"] = proposal["proposal_id"]
        command = {"schema_version": "1.1", "operation": "approve_study_plan", "arguments": {
            "proposal_id": proposal["proposal_id"], "expected_proposal_version": proposal["version"],
            "expected_plan_version": proposal["base_plan_version"]}}
        presentation = {"kind": "ACTION_PRESENTATION", "pending_action": pending, "candidate": None, "proposal": proposal,
                        "normalized_command": command, "effective_policy": proposal["policy_snapshot"],
                        "schedule_confirmation": proposal["payload"]["schedule_confirmation"]}
        stored = self.step(ctx, "prepare_pending_action", {"presentation": presentation, "expected_action_version": None},
                           conversation_id=conversation, idempotency_key=child_key(key, f"prepare{tag}"),
                           message_id=message_id)["data"]
        return {"presentation": stored, "target": ("PLAN_PROPOSAL", proposal["proposal_id"], proposal["version"])}

    @staticmethod
    def awaiting_reply(ctx, presentation: dict, target: tuple) -> dict:
        action = presentation["pending_action"]
        reference = {"action_id": action["action_id"], "action_version": action["version"], "target_type": target[0],
                     "target_id": target[1], "target_version": target[2]}
        return reply(ctx.request_id, "AWAITING_APPROVAL", "Xem nội dung và xác nhận thao tác.", reference=reference,
                     result=_ok(ctx.request_id, "DRAFTED", presentation))

    @staticmethod
    def questions(slots: dict) -> list[dict]:
        ask = []
        if not (slots.get("title") or "").strip():
            ask.append(("title", "Tên công việc là gì?"))
        if not slots.get("start_at"):
            ask.append(("start_at", "Thời gian bắt đầu là khi nào?"))
        if slots.get("deadline_precision") == "DATE" and (
            slots.get("deadline_date") is None or slots.get("deadline_at") is None
        ):
            ask.append(("deadline_date", "Hạn nộp là ngày nào?"))
        elif slots.get("deadline_precision") == "DATETIME" and slots.get("deadline_at") is None:
            ask.append(("deadline_at", "Hạn nộp là khi nào?"))
        if slots.get("estimated_minutes") is None:
            ask.append(("estimated_minutes", "Bạn dự kiến cần bao nhiêu phút?"))
        return [{"field": field, "message": message, "choices": []} for field, message in ask]

    def effective_policy(self, ctx, arguments: dict) -> dict:
        profile = self.step(ctx, "ensure_user_context", {})["data"]
        return {**POLICY_DEFAULT, **profile["scheduling_policy"], **arguments["policy_patch"]}

    def review(self, ctx, receipt, key, body, action_id):
        conversation = body["conversation_id"]
        data = self.workflow_context(ctx, conversation, action_id, key, False)
        action = data["selected_action"]
        pending = action["pending_action"]
        if "candidate_patch" in body:
            self.validate_task_slots(body["candidate_patch"], now=self.clock())
            last =(action["last_presentation"] or {}).get("presentation")
            if last is None:
                raise Terminal("ENTITY_NOT_FOUND", "Không tìm thấy nội dung task nháp để bổ sung.")
            self.step(ctx, "record_source_message", {"message": {
                "message_id": receipt["message_id"], "user_id": ctx.user_id, "conversation_id": conversation,
                "source": "UI", "role": "USER", "text": "Bổ sung thông tin công việc ôn tập",
                "received_at": receipt["created_at"]}}, conversation_id=conversation,
                idempotency_key=child_key(key, "patch-message"), message_id=receipt["message_id"])
            stored = self.step(ctx, "review_pending_action", {
                "action_id": action_id, "expected_action_version": body["expected_action_version"],
                "presentation": last, "candidate_patch": body["candidate_patch"],
                "expected_candidate_version": body["expected_candidate_version"]},
                conversation_id=conversation, idempotency_key=child_key(key, "review"),
                message_id=receipt["message_id"])["data"]
            return self.candidate_review_reply(ctx, stored)
        if pending["state"] not in AWAITING:
            raise Terminal("STALE_ENTITY_VERSION", "Thao tác này đã kết thúc.")
        last = (action["last_presentation"] or {}).get("presentation") or {}
        presentation = {"kind": "ACTION_PRESENTATION", "pending_action": pending, "candidate": action["candidate"],
                        "proposal": action["proposal"], "normalized_command": last.get("normalized_command"),
                        "effective_policy": last.get("effective_policy"),
                        "schedule_confirmation": last.get("schedule_confirmation")}
        if last.get("question_drafts") is not None:
            presentation["question_drafts"] = last["question_drafts"]
        for field in ("revision_recommendation", "revision_source_chunks"):
            if field in last:
                presentation[field] = last[field]
        stored = self.step(ctx, "review_pending_action", {
            "action_id": action_id, "expected_action_version": body["expected_action_version"], "presentation": presentation},
            conversation_id=conversation, idempotency_key=child_key(key, "review"), message_id=receipt["message_id"])["data"]
        new = stored["pending_action"]
        if stored.get("revision_recommendation") is not None and new["missing_fields"]:
            return self.candidate_review_reply(ctx, stored)
        if stored["candidate"] is not None:
            target = ("TASK_CANDIDATE", stored["candidate"]["candidate_id"], stored["candidate"]["version"])
        elif stored["proposal"] is not None:
            target = ("PLAN_PROPOSAL", stored["proposal"]["proposal_id"], stored["proposal"]["version"])
        else:
            target = ("PENDING_ACTION", new["action_id"], new["version"])
        return 200, self.awaiting_reply(ctx, stored, target)

    def candidate_review_reply(self, ctx, stored):
        from ..core import contract
        if not contract.is_valid("ActionPresentation", stored):
            raise WorkflowError("INTERNAL_ERROR", "Nội dung task nháp không đúng contract.")
        action = stored["pending_action"]
        if action["missing_fields"]:
            prompts = {"title": "Tên công việc là gì?", "estimated_minutes": "Bạn dự kiến cần bao nhiêu phút?",
                       "start_at": "Bạn muốn bắt đầu khi nào?", "deadline_at": "Bạn muốn hoàn thành trước khi nào?",
                       "deadline_date": "Hạn hoàn thành là ngày nào?"}
            questions = [{"field": f, "message": prompts.get(f, f"Cần bổ sung {f}."), "choices": []}
                         for f in action["missing_fields"]]
            return 200, reply(ctx.request_id, "NEEDS_CLARIFICATION", "Cần bổ sung thông tin cho task nháp.",
                              reference={"action_id": action["action_id"], "action_version": action["version"],
                                         "target_type": "TASK_CANDIDATE", "target_id": stored["candidate"]["candidate_id"],
                                         "target_version": stored["candidate"]["version"]},
                              questions=questions, result=_ok(ctx.request_id, "DRAFTED", stored))
        candidate = stored["candidate"]
        return 200, self.awaiting_reply(ctx, stored,
            ("TASK_CANDIDATE", candidate["candidate_id"], candidate["version"]))

    def decide(self, ctx, receipt, key, body):
        conversation, ref, decision = body["conversation_id"], body["action_reference"], body["decision"]
        data = self.workflow_context(ctx, conversation, ref["action_id"], key, False)
        action = data["selected_action"]
        pending = action["pending_action"]
        # Chuyển tiếp nguyên trạng thao tác đã xong: database phát lại quyết định khi dùng cùng khóa và
        # từ chối khóa khác, nhờ đó việc gửi lại sau sự cố không gây ghi trùng.
        if pending["state"] in AWAITING:
            if pending["requires_review"]:
                raise Terminal("ACTION_REVIEW_REQUIRED", "Hãy xem lại thao tác hiện tại trước khi quyết định.")
            if pending["version"] != ref["action_version"]:
                raise Terminal("STALE_ENTITY_VERSION", "Thao tác đã thay đổi; hãy tải lại trước khi quyết định.")
        last = (action["last_presentation"] or {}).get("presentation") or {}
        if pending.get("intent") == "ACCEPT_REVISION_RECOMMENDATION":
            return self.resume_cross_feature(ctx, receipt, key, body, "decide_revision_recommendation",
                                             self.recommendations_ops.decide(ctx, receipt, key, body, pending))
        if pending.get("intent") == "SAVE_SESSION_OUTCOME":
            if self.learning_outcomes_ops is None:
                raise Terminal("UNSUPPORTED_OPERATION", "Learning outcomes are not configured.")
            return self.resume_cross_feature(ctx, receipt, key, body, "decide_learning_session_outcome",
                                             self.learning_outcomes_ops.decide(ctx, receipt, key, body))
        if pending.get("intent") == "VERIFY_QUESTION_DRAFTS":
            return self.resume_cross_feature(ctx, receipt, key, body, "verify_question_drafts",
                                             self._decide_question_drafts(ctx, receipt, key, conversation, ref, pending, decision))
        command = last.get("normalized_command")
        if decision == "REJECT":
            return self.reject(ctx, receipt, key, conversation, ref, action, command)
        if command is None:
            raise Terminal("INVALID_PARAMETER", "Thao tác này chưa có nội dung để xác nhận.")
        operation = command["operation"]
        approval = {"approval_action_id": str(uuid4()), "user_id": ctx.user_id, "target_type": ref["target_type"],
                    "target_id": ref["target_id"], "target_version": ref["target_version"], "decision": "APPROVE",
                    "source": "UI", "source_message_id": None, "created_at": iso(datetime.now(timezone.utc))}
        result = self.step(ctx, operation, command["arguments"], conversation_id=conversation,
                           idempotency_key=child_key(key, "decision"), approval_action=approval,
                           action_reference=ref, message_id=receipt["message_id"])
        result = {**result, "request_id": ctx.request_id}
        resumed = self.chat.resume(ctx, receipt, key, conversation, ref, operation, result, False)
        if resumed is not None:
            return 200, resumed
        return 200, reply(ctx.request_id, "SUCCEEDED", DONE_TEXT.get(operation, "Đã hoàn tất."), result=result)

    def resume_cross_feature(self, ctx, receipt, key, body, operation, done):
        """Sau quyết định F2/F3: nếu thao tác thuộc hàng đợi chat thì tiếp tục hàng đợi, nếu không trả nguyên phản hồi."""
        status, payload = done
        resumed = self.chat.resume(ctx, receipt, key, body["conversation_id"], body["action_reference"], operation,
                                   payload["result"], body["decision"] == "REJECT", payload)
        return status, resumed or payload

    def reject(self, ctx, receipt, key, conversation, ref, action, command):
        if ref["target_type"] == "PLAN_PROPOSAL":
            approval = {"approval_action_id": str(uuid4()), "user_id": ctx.user_id, "target_type": "PLAN_PROPOSAL",
                        "target_id": ref["target_id"], "target_version": ref["target_version"], "decision": "REJECT",
                        "source": "UI", "source_message_id": None, "created_at": iso(datetime.now(timezone.utc))}
            try:
                result = self.step(ctx, "reject_study_plan", {"proposal_id": ref["target_id"],
                                                              "expected_proposal_version": ref["target_version"]},
                                   conversation_id=conversation, idempotency_key=child_key(key, "decision"),
                                   approval_action=approval, action_reference=ref, message_id=receipt["message_id"])
            except Terminal as exc:
                if exc.error["code"] != "STALE_PROPOSAL":
                    raise
                result = None  # Đề xuất đã stale: chỉ cần giải phóng thao tác đang chờ.
            if result is not None:
                done = reply(ctx.request_id, "SUCCEEDED", DONE_TEXT["reject_study_plan"],
                             result={**result, "request_id": ctx.request_id})
                return 200, self.chat.resume(ctx, receipt, key, conversation, ref, None, None, True, done) or done
        candidate_id = ref["target_id"] if ref["target_type"] == "TASK_CANDIDATE" else None
        cancelled = self.step(ctx, "cancel_pending_action", {"action_reference": ref, "candidate_id": candidate_id},
                              conversation_id=conversation, idempotency_key=child_key(key, "cancel"),
                              message_id=receipt["message_id"])["data"]
        # Contract không có tool result "cancelled", nên hiển thị thao tác đã hủy bằng presentation riêng.
        presentation = {"kind": "ACTION_PRESENTATION", "pending_action": cancelled, "candidate": None, "proposal": None,
                        "normalized_command": None, "effective_policy": None, "schedule_confirmation": None}
        done = reply(ctx.request_id, "SUCCEEDED", "Đã hủy thao tác. Không có dữ liệu nào được lưu.",
                     result=_ok(ctx.request_id, "DRAFTED", presentation))
        return 200, self.chat.resume(ctx, receipt, key, conversation, ref, None, None, True, done) or done

    def _decide_question_drafts(self, ctx, receipt, key, conversation, ref, pending, decision):
        if (ref["target_type"] != "PENDING_ACTION" or ref["target_id"] != pending["action_id"]
                or ref["target_version"] != ref["action_version"]):
            raise Terminal("APPROVAL_REQUIRED", "Tham chiếu thao tác xác nhận câu hỏi không khớp.")
        question_ids = list((pending.get("draft_arguments") or {}).get("question_ids") or [])
        if not question_ids:
            raise Terminal("INVALID_PARAMETER", "Thao tác xác nhận không chứa danh sách câu hỏi hợp lệ.")
        approval = {
            "approval_action_id": str(uuid4()),
            "user_id": ctx.user_id,
            "target_type": "PENDING_ACTION",
            "target_id": ref["action_id"],
            "target_version": ref["action_version"],
            "decision": decision,
            "source": "UI",
            "source_message_id": None,
            "created_at": iso(datetime.now(timezone.utc)),
        }
        result = self.step(
            ctx,
            "verify_question_drafts",
            {
                "conversation_id": conversation,
                "action_id": ref["action_id"],
                "expected_action_version": ref["action_version"],
                "question_ids": question_ids,
                "decision": decision,
            },
            conversation_id=conversation,
            idempotency_key=child_key(key, "decision"),
            approval_action=approval,
            action_reference=ref,
            message_id=receipt["message_id"],
        )
        result = {**result, "request_id": ctx.request_id}
        message = "Đã xác nhận bộ câu hỏi." if decision == "APPROVE" else "Đã từ chối bộ câu hỏi nháp."
        return 200, reply(ctx.request_id, "SUCCEEDED", message, result=result)
