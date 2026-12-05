import test from "node:test"

import assert from "node:assert/strict"

import { readFileSync } from "node:fs"

import {
  expandWindows,
  formatTimeWindow,
  mapTasksAndEvents,
  proposalFromReply,
  summarize,
} from "./mappers.ts"

import type {
  ApiBlock,
  ApiTask,
  ApiTimeWindow,
  OrchestratorReply,
  PlanProposal,
  ActionPresentation,
} from "./types.ts"

const example = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../contracts/examples/valid/${name}`, import.meta.url),

      "utf8",
    ),
  )

// Contract instants are explicit; display values always use Vietnam time.

const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(
    `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}:00+07:00`,
  ).toISOString()

const task = (over: Partial<ApiTask> = {}): ApiTask => ({
  task_id: "t1",
  version: 1,

  title: "Ôn OOP",

  description: "Đọc chương 3",

  start_at: at(2026, 11, 9, 9),

  available_from_at: null,

  deadline_at: at(2026, 11, 20),

  deadline_precision: "DATE",

  deadline_date: "2026-11-20",

  deadline_timezone: "Asia/Ho_Chi_Minh",

  estimated_minutes: 120,

  remaining_minutes: 120,

  priority: 1,

  color: "#123456",

  status: "TODO",

  ...over,
})

const block = (
  id: string,

  start: string,

  end: string,

  task_id = "t1",
): ApiBlock => ({
  block_id: id,

  task_id,

  start_at: start,

  end_at: end,

  is_locked: false,
})

test("a task maps to the list shape; a scheduled one gets its first block as slot", () => {
  const first = block("b1", at(2026, 11, 9, 9), at(2026, 11, 9, 10, 30))

  const later = block("b2", at(2026, 11, 10, 14), at(2026, 11, 10, 15))

  const { tasks, events } = mapTasksAndEvents(
    [
      task(),

      task({
        task_id: "t2",

        title: "Khác",

        status: "COMPLETED",

        priority: 0.1,
      }),
    ],

    [later, first],
  )

  assert.deepEqual(tasks[0], {
    id: "t1",
    version: 1,
    status: "TODO",
    startAt: at(2026, 11, 9, 9),
    deadlineAt: at(2026, 11, 20),
    deadlinePrecision: "DATE",
    deadlineDate: "2026-11-20",
    remainingMinutes: 120,

    title: "Ôn OOP",

    description: "Đọc chương 3",

    time: "09:00–10:30",

    done: false,

    effort: 120,

    priority: 1,

    color: "#123456",

    deadline: "2026-11-20",

    date: "2026-11-09",

    hour: 9,
  })

  assert.equal(tasks[1].done, true)

  assert.equal(tasks[1].date, undefined)

  assert.deepEqual(
    events.map((e) => [e.id, e.title, e.date, e.hour, e.time, e.effort]),

    [
      ["b2", "Ôn OOP", "2026-11-10", 14, "14:00–15:00", 60],

      ["b1", "Ôn OOP", "2026-11-09", 9, "09:00–10:30", 90],
    ],
  )
})

test("a cancelled task and its blocks are hidden", () => {
  const { tasks, events } = mapTasksAndEvents(
    [task(), task({ task_id: "t2", status: "CANCELLED" })],

    [
      block("b1", at(2026, 11, 10, 9), at(2026, 11, 10, 10)),

      block("b2", at(2026, 11, 10, 11), at(2026, 11, 10, 12), "t2"),
    ],
  )

  assert.deepEqual(
    tasks.map((t) => t.id),
    ["t1"],
  )

  assert.deepEqual(
    events.map((e) => e.id),
    ["b1"],
  )
})

test("a DATETIME deadline uses the Vietnam date of the instant", () => {
  const { tasks } = mapTasksAndEvents(
    [
      task({
        deadline_precision: "DATETIME",

        deadline_date: null,

        deadline_at: at(2026, 11, 6, 17),
      }),
    ],

    [],
  )

  assert.equal(tasks[0].deadline, "2026-11-06")
})

const win = (over: Partial<ApiTimeWindow>): ApiTimeWindow => ({
  window_id: "w",

  version: 1,

  kind: "BUSY",

  label: null,

  recurrence: "WEEKLY",

  timezone: "Asia/Ho_Chi_Minh",

  start_at: null,

  end_at: null,

  weekday: 1,

  start_time: "09:00",

  end_time: "11:00",

  valid_from: "2026-11-01",

  valid_until: null,

  archived_at: null,

  ...over,
})

test("weekly windows expand to hour cells, clipped to the grid, honouring validity", () => {
  const monday = new Date("2026-11-09T12:00:00Z") // Mon 9 Nov 2026

  const cells = expandWindows([win({ valid_from: "2026-11-01" })], monday, 8)

  assert.deepEqual(
    cells.map((c) => c.id),

    ["2026-11-09-9", "2026-11-09-10", "2026-11-16-9", "2026-11-16-10"],
  )

  assert.equal(
    expandWindows([win({ valid_until: "2026-11-10" })], monday, 8).length,

    2,
  )

  assert.equal(
    expandWindows([win({ end_time: "24:00", start_time: "16:00" })], monday, 1)

      .map((c) => c.hour)

      .join(),

    "16,17",
  )

  assert.equal(
    expandWindows([win({ archived_at: "2026-11-01T00:00:00Z" })], monday, 8)
      .length,

    0,
  )
})

test("expandWindows includes busy intervals and ignores availability windows", () => {
  const monday = new Date("2026-11-09T12:00:00Z")

  const busy = win({
    window_id: "b",

    kind: "BUSY",

    recurrence: "NONE",

    weekday: null,

    start_time: null,

    end_time: null,

    start_at: at(2026, 11, 9, 10),

    end_at: at(2026, 11, 9, 11),
  })

  const cells = expandWindows([win({ kind: "AVAILABILITY" }), busy], monday, 1)

  assert.deepEqual(
    cells.map((c) => [c.hour, c.kind]),

    [[10, "busy"]],
  )
})

test("partial busy intervals mark overlapped hours while availability is ignored", () => {
  const monday = new Date("2026-11-09T12:00:00Z")

  assert.deepEqual(
    expandWindows(
      [win({ kind: "AVAILABILITY", start_time: "08:15", end_time: "10:00" })],
      monday,
      1,
    ),

    [],
  )

  assert.deepEqual(
    expandWindows(
      [win({ start_time: "08:15", end_time: "09:45" })],

      monday,

      1,
    ).map((cell) => cell.hour),

    [8, 9],
  )
})

const proposal = (
  over: Partial<PlanProposal["payload"]> = {},
): PlanProposal => ({
  proposal_id: "p1",

  version: 1,

  status: "PROPOSED",

  base_plan_version: null,

  base_schedule_revision: 4,

  payload: {
    task_summaries: [
      {
        task_id: "t1",

        remaining_minutes: 120,

        retained_future_minutes: 0,

        newly_scheduled_minutes: 60,

        unallocated_minutes: 60,

        reason_codes: ["INSUFFICIENT_AVAILABILITY"],
      },
    ],

    study_blocks: [
      block("n1", at(2026, 11, 11, 9), at(2026, 11, 11, 10)),

      block("keep", at(2026, 11, 9, 9), at(2026, 11, 9, 10)),
    ],

    coverage: "PARTIAL",

    warnings: [{ code: "UNALLOCATED", message: "Thiếu thời gian" }],

    plan_diff: {
      added: ["n1"],

      moved: [],

      removed: ["gone"],

      unchanged: ["keep"],
    },

    ...over,
  },
})

const reply = (data: unknown): OrchestratorReply => ({
  request_id: "r",

  state: "AWAITING_APPROVAL",

  message: "Xem nội dung",

  questions: [],

  error: null,

  action_reference: {
    action_id: "a",

    action_version: 1,

    target_type: "PLAN_PROPOSAL",

    target_id: "p1",

    target_version: 1,
  },

  result: { outcome: "DRAFTED", data },
})

test("a plan proposal becomes a calendar preview with added and removed events", () => {
  const { tasks, events } = mapTasksAndEvents([task()], [
    block("keep", at(2026, 11, 9, 9), at(2026, 11, 9, 10)),

    block("gone", at(2026, 11, 12, 9), at(2026, 11, 12, 10)),
  ])

  const presentation = {
    kind: "ACTION_PRESENTATION",

    pending_action: {
      intent: "GENERATE_STUDY_PLAN",

      state: "AWAITING_APPROVAL",

      action_id: "a",
    },

    candidate: null,

    proposal: proposal(),

    normalized_command: null,

    effective_policy: null,
  }

  const result = proposalFromReply(reply(presentation), {
    tasks,

    events,

    availability: [],

    revision: 4,
  })!

  assert.equal(result.id, "p1")

  assert.equal(result.baseRevision, 4)

  assert.deepEqual(
    result.changes.map((c) => [c.kind, c.task.id]),

    [
      ["scheduled", "n1"],

      ["removed", "gone"],
    ],
  )

  assert.deepEqual(
    result.next.tasks.map((e) => e.id),

    ["n1", "keep"],
  )

  assert.deepEqual(result.server?.taskIds, ["t1"])

  assert.equal(result.server?.reference.target_type, "PLAN_PROPOSAL")

  assert.equal(result.issues[0].message, "Thiếu thời gian")

  assert.deepEqual(result.server?.unscheduled, [
    { title: "Ôn OOP", minutes: 60, reasons: ["INSUFFICIENT_AVAILABILITY"] },
  ])
})

test("the contract's task-confirmation example summarises into rows and a calendar-neutral proposal", () => {
  const body = example("OrchestratorReply.json") as OrchestratorReply

  const presentation = body.result!.data as Parameters<typeof summarize>[0]

  const summary = summarize(presentation)

  assert.match(summary.title, /^Thêm công việc: /)

  assert.ok(
    summary.details.some(
      (d) => d.label === "Thời lượng" && d.value === "60 phút",
    ),
  )

  assert.deepEqual(
    Object.fromEntries(
      summary.details.map((detail) => [detail.label, detail.value]),
    ),

    {
      "Bắt đầu": "06/11/2026, 15:00",

      "Hạn nộp": "06/11/2026",

      "Thời lượng": "60 phút",

      "Ưu tiên": "0.5",

      Màu: "#596CF0",

      "Mô tả": "Không có",
    },
  )

  const preview = proposalFromReply(body, {
    tasks: [],

    events: [],

    availability: [],

    revision: 7,
  })!

  assert.equal(preview.changes.length, 0)

  assert.equal(preview.baseRevision, 7)

  assert.equal(preview.server?.reference.target_type, "TASK_CANDIDATE")
})

test("a reply without a presentation has no proposal", () => {
  assert.equal(
    proposalFromReply({ ...reply(null), action_reference: null }, {
      tasks: [],

      events: [],

      availability: [],

      revision: 0,
    }),

    null,
  )
})

test("an archived weekly interval review names the exact existing interval", () => {
  const summary = summarize(
    {
      kind: "ACTION_PRESENTATION",

      pending_action: {
        intent: "SET_BUSY_INTERVAL",

        state: "AWAITING_APPROVAL",

        action_id: "a",

        version: 1,
      },

      candidate: null,

      proposal: null,

      normalized_command: {
        operation: "set_busy_interval",

        arguments: {
          change_type: "ARCHIVE",

          window_id: "w",

          expected_window_version: 1,

          window: null,
        },
      },

      effective_policy: null,
    },

    [win({ kind: "BUSY" })],
  )

  assert.equal(summary.title, "Xóa giờ bận")

  assert.deepEqual(summary.details[1], {
    label: "Sẽ xóa",

    value: "Thứ 2 hằng tuần, 09:00–11:00",
  })
})

const windowPresentation = (
  change_type: "ADD" | "UPDATE" | "ARCHIVE",

  window: Partial<ApiTimeWindow> | null,

  window_id: string | null = "w",

  operation = "set_busy_interval",
): ActionPresentation => ({
  kind: "ACTION_PRESENTATION",

  pending_action: {
    intent: "SET_BUSY_INTERVAL",

    state: "AWAITING_APPROVAL",

    action_id: "a",

    version: 1,
  },

  candidate: null,

  proposal: null,

  normalized_command: {
    operation,

    arguments: {
      change_type,

      window_id,

      expected_window_version: change_type === "ADD" ? null : 1,

      window,
    },
  },

  effective_policy: null,
})

const windowInput = (over: Partial<ApiTimeWindow>) => {
  const { window_id, version, archived_at, ...input } = win({
    kind: "BUSY",
    ...over,
  })

  void window_id

  void version

  void archived_at

  return input
}

const restoredWindowProposal = (
  presentation: ActionPresentation,

  windows: ApiTimeWindow[],
) => {
  const body = reply(presentation)

  body.action_reference = {
    ...body.action_reference!,

    target_type: "PENDING_ACTION",

    target_id: "a",
  }

  const reference = structuredClone(body.action_reference)

  const restored = proposalFromReply(body, {
    tasks: [],

    events: [],

    windows,

    availability: [],

    revision: 3,
  })!

  assert.deepEqual(restored.server?.reference, reference)

  assert.equal(restored.server?.reference, body.action_reference)

  return restored
}

test("restored weekly UPDATE and ARCHIVE show the authoritative old target", () => {
  const existing = win({ kind: "BUSY" })

  const proposed = windowInput({ start_time: "10:00", end_time: "12:00" })

  const update = restoredWindowProposal(
    windowPresentation("UPDATE", proposed),

    [existing],
  )

  assert.deepEqual(update.server?.details.slice(1), [
    { label: "Thời gian cũ", value: "Thứ 2 hằng tuần, 09:00–11:00" },

    { label: "Thời gian mới", value: "Thứ 2 hằng tuần, 10:00–12:00" },
  ])

  assert.equal(update.server?.approvalError, undefined)

  const archive = restoredWindowProposal(windowPresentation("ARCHIVE", null), [
    existing,
  ])

  assert.deepEqual(archive.server?.details[1], {
    label: "Sẽ xóa",

    value: "Thứ 2 hằng tuần, 09:00–11:00",
  })

  assert.equal(archive.server?.approvalError, undefined)
})

test("restored one-off UPDATE and ARCHIVE use Vietnam civil date and clock", () => {
  const existing = win({
    kind: "BUSY",
    recurrence: "NONE",

    weekday: null,

    start_time: null,

    end_time: null,

    start_at: "2026-11-09T02:15:00Z",

    end_at: "2026-11-09T03:30:00Z",
  })

  const proposed = windowInput({
    recurrence: "NONE",

    weekday: null,

    start_time: null,

    end_time: null,

    start_at: "2026-11-09T04:00:00Z",

    end_at: "2026-11-09T05:00:00Z",
  })

  assert.equal(formatTimeWindow(existing), "09/11/2026, 09:15–10:30")

  const update = restoredWindowProposal(
    windowPresentation("UPDATE", proposed),

    [existing],
  )

  assert.deepEqual(update.server?.details.slice(1), [
    { label: "Thời gian cũ", value: "09/11/2026, 09:15–10:30" },

    { label: "Thời gian mới", value: "09/11/2026, 11:00–12:00" },
  ])

  assert.equal(update.server?.approvalError, undefined)

  const archive = restoredWindowProposal(windowPresentation("ARCHIVE", null), [
    existing,
  ])

  assert.equal(archive.server?.details[1]?.value, "09/11/2026, 09:15–10:30")

  assert.equal(archive.server?.approvalError, undefined)
})

test("missing TimeWindow identity, record, or valid fields fails closed", () => {
  const existing = win({ kind: "BUSY" })

  const malformed = windowInput({ end_time: null })

  const cases = [
    restoredWindowProposal(
      windowPresentation("UPDATE", windowInput({}), null),

      [existing],
    ),

    restoredWindowProposal(windowPresentation("ARCHIVE", null, "missing"), [
      existing,
    ]),

    restoredWindowProposal(windowPresentation("UPDATE", malformed), [existing]),
  ]

  for (const proposal of cases) {
    assert.match(proposal.server?.approvalError ?? "", /Duyệt đã bị khóa/)

    const text = JSON.stringify(proposal.server?.details)

    assert.doesNotMatch(text, /null–null|undefined|Invalid Date|\?/)
  }
})

test("valid task and plan proposals remain approvable", () => {
  const taskBody = example("OrchestratorReply.json") as OrchestratorReply

  const taskProposal = proposalFromReply(taskBody, {
    tasks: [],

    events: [],

    windows: [],

    availability: [],

    revision: 0,
  })!

  assert.equal(taskProposal.server?.approvalError, undefined)

  const planProposal = proposalFromReply(
    reply({
      ...windowPresentation("ARCHIVE", null),

      normalized_command: null,

      proposal: proposal(),
    }),

    {
      tasks: [mapTasksAndEvents([task()], []).tasks[0]],

      events: [],

      windows: [],

      availability: [],

      revision: 4,
    },
  )!

  assert.equal(planProposal.server?.approvalError, undefined)
})

test("question draft presentation summarizes stems, options, answer keys, explanations, and source chunks", () => {
  const summary = summarize({
    kind: "ACTION_PRESENTATION",

    pending_action: {
      intent: "VERIFY_QUESTION_DRAFTS",
      state: "AWAITING_APPROVAL",
      action_id: "act-1",
      version: 1,
    },

    candidate: null,

    proposal: null,

    normalized_command: null,

    effective_policy: null,

    question_drafts: {
      items: [
        {
          assessment_version: "1.0.0",

          question_id: "q-1",

          user_id: "u-1",

          conversation_id: "c-1",

          material_id: "m-1",

          version: 1,

          topic: "Kỳ vọng",

          question_type: "MCQ",

          stem: "Kỳ vọng E(X) là gì?",

          options: [
            { option_id: "A", text: "Tổng có trọng số" },

            { option_id: "B", text: "Phương sai" },
          ],

          answer_key: "A",

          explanation: "Theo định nghĩa trong tài liệu.",

          source_chunk_ids: ["ch-1"],

          status: "DRAFT",

          model: "deepseek-chat",

          prompt_version: "f2-question-v1",

          verified_at: null,

          created_at: "2026-11-16T08:00:00Z",

          updated_at: "2026-11-16T08:00:00Z",
        },
      ],

      source_chunks: [
        {
          chunk_id: "ch-1",

          material_id: "m-1",

          user_id: "u-1",

          page: 3,

          topic: "Kỳ vọng",

          chunk_index: 0,

          text: "Kỳ vọng bằng tổng giá trị nhân xác suất.",

          created_at: "2026-11-16T08:00:00Z",
        },
      ],
    },
  })

  assert.equal(summary.title, "Bộ câu hỏi nháp chờ xác nhận")

  const labels = summary.details.map((d) => d.label)

  assert.equal(
    new Set(labels).size,
    labels.length,
    "detail labels must stay unique",
  )

  assert.deepEqual(summary.details, [
    { label: "Số câu hỏi", value: "1" },

    { label: "Chủ đề", value: "Kỳ vọng" },

    { label: "Loại câu hỏi", value: "MCQ" },

    { label: "Câu 1", value: "Kỳ vọng E(X) là gì?" },

    { label: "Lựa chọn câu 1", value: "A: Tổng có trọng số | B: Phương sai" },

    { label: "Đáp án đề xuất câu 1", value: "A (Tổng có trọng số)" },

    { label: "Giải thích câu 1", value: "Theo định nghĩa trong tài liệu." },

    { label: "Nguồn câu 1", value: "Trang 3 (Kỳ vọng)" },

    {
      label: "Đoạn nguồn #1 (Trang 3 - Kỳ vọng)",

      value: "Kỳ vọng bằng tổng giá trị nhân xác suất.",
    },
  ])
})
