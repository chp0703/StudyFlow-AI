import unittest
from datetime import datetime, timezone
from types import SimpleNamespace

from backend.app.assessment.questions import AssessmentQuestionOperations
from backend.app.orchestrator.workflow_shared import Terminal

CONV = "11111111-1111-4111-8111-111111111111"
MATERIAL = "22222222-2222-4222-8222-222222222222"


def _ops(workflow_context: dict) -> AssessmentQuestionOperations:
    def rpc(ctx, operation, arguments, **kwargs):
        if operation == "lookup_operation_result":
            return {"outcome": "READ", "data": {"result": None}}
        if operation == "get_workflow_context":
            return workflow_context
        raise AssertionError(operation)

    materials = SimpleNamespace(
        get=lambda ctx, material_id, conversation_id: {"outcome": "READ", "data": {}},
        search=lambda ctx, material_id, **kwargs: {"outcome": "READ", "data": {"items": []}},
    )
    return AssessmentQuestionOperations(rpc, materials, lambda: datetime.now(timezone.utc), generator=None)


def _generate(ops):
    ctx = SimpleNamespace(user_id="33333333-3333-4333-8333-333333333333", request_id="r1")
    receipt = {"action_id": "44444444-4444-4444-8444-444444444444", "message_id": None}
    body = {"conversation_id": CONV, "material_id": MATERIAL, "topic": "Đạo hàm",
            "question_type": "MCQ", "count": 3}
    return ops.generate_drafts(ctx, receipt, "key-1", body)


class QuestionDraftConversationTest(unittest.TestCase):
    def test_fresh_workspace_conversation_is_not_an_error(self):
        missing = {"outcome": "ERROR", "error": {"code": "ENTITY_NOT_FOUND", "message": "The conversation was not found."}}
        with self.assertRaises(Terminal) as caught:
            _generate(_ops(missing))
        # It got past the workflow check and stopped at the (empty) topic search instead.
        self.assertEqual(caught.exception.error["field"], "topic")

    def test_pending_action_still_blocks_generation(self):
        busy = {"outcome": "READ", "data": {"active_action": {"action_id": "a"}}}
        with self.assertRaises(Terminal) as caught:
            _generate(_ops(busy))
        self.assertEqual(caught.exception.error["code"], "ACTION_REVIEW_REQUIRED")


if __name__ == "__main__":
    unittest.main()
