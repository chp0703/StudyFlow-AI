import type {
  ActionPresentation,
  ApiBlock,
  ApiTask,
  ApiTimeWindow,
  OrchestratorReply,
} from "./types.ts"

import { FIRST_HOUR, LAST_HOUR } from "../features/planner/plannerAgent.ts"

import { presentTaskDescription } from "../features/planner/taskPresentation.ts"

import { hourSegments } from "../features/planner/workingTime.ts"

import type {
  PlannerIssue,
  Proposal,
  TaskChange,
  TimeWindow,
} from "../types/planner.ts"

import type { Task } from "../types/task.ts"

import { addCivilDays, vietnamClock, vietnamDate } from "../utils/date.ts"

export const blockLabel = (block: Pick<ApiBlock, "start_at" | "end_at">) =>
  `${vietnamClock(new Date(block.start_at))}–${vietnamClock(new Date(block.end_at))}`

const minutesBetween = (a: string, b: string) =>
  Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000)

export function deadlineDate(task: ApiTask): string {
  return task.deadline_date ?? vietnamDate(new Date(task.deadline_at))
}

// A task for the list. Its first block (if any) gives the "confirmed" calendar slot.

export function mapTask(task: ApiTask, firstBlock?: ApiBlock): Task {
  const start = firstBlock ? new Date(firstBlock.start_at) : undefined

  return {
    id: task.task_id,
    version: task.version,
    status: task.status,
    startAt: task.start_at,
    deadlineAt: task.deadline_at,
    deadlinePrecision: task.deadline_precision,
    deadlineDate: task.deadline_date,
    remainingMinutes: task.remaining_minutes,

    title: task.title,

    description: task.description,

    time: firstBlock ? blockLabel(firstBlock) : "",

    done: task.status === "COMPLETED",

    effort: task.estimated_minutes,

    priority: task.priority,

    color: task.color,

    deadline: deadlineDate(task),

    ...(start
      ? {
          date: vietnamDate(start),

          hour: Number(vietnamClock(start).slice(0, 2)),
        }
      : {}),
  }
}

// One calendar event per study block; its id is the block id, its title the task's.

export function blockEvent(block: ApiBlock, task: Task | undefined): Task {
  const start = new Date(block.start_at)

  return {
    id: block.block_id,

    title: task?.title ?? "Công việc",

    description: task?.description,

    time: blockLabel(block),

    done: task?.done ?? false,

    effort: minutesBetween(block.start_at, block.end_at),

    priority: task?.priority ?? 0.5,

    color: task?.color,

    deadline: task?.deadline ?? vietnamDate(start),

    date: vietnamDate(start),

    hour: Number(vietnamClock(start).slice(0, 2)),
  }
}

export type MappedData = {
  tasks: Task[]

  events: Task[]
}

export function mapTasksAndEvents(
  apiTasks: ApiTask[],

  blocks: ApiBlock[],
): MappedData {
  const firstBlock = new Map<string, ApiBlock>()

  for (const b of [...blocks].sort((x, y) =>
    x.start_at.localeCompare(y.start_at),
  ))
    if (!firstBlock.has(b.task_id)) firstBlock.set(b.task_id, b)

  // A cancelled task is gone for the user, and so are the blocks of old plans that still point at it.
  const tasks = apiTasks
    .filter((t) => t.status !== "CANCELLED")
    .map((t) => mapTask(t, firstBlock.get(t.task_id)))

  const byId = new Map(tasks.map((t) => [t.id, t]))

  return {
    tasks,

    events: blocks
      .filter((b) => byId.has(b.task_id))
      .map((b) => blockEvent(b, byId.get(b.task_id))),
  }
}

// Legacy hour-cell adapter. The calendar renders exact source intervals separately.

export function expandWindows(
  windows: ApiTimeWindow[],

  from: Date,

  days: number,
): TimeWindow[] {
  const cells = new Map<string, TimeWindow>()

  for (let i = 0; i < days; i++) {
    const date = addCivilDays(vietnamDate(from), i)

    for (let hour = FIRST_HOUR; hour <= LAST_HOUR; hour++) {
      const segments = hourSegments(date, hour, windows)

      if (segments.some((segment) => segment.kind === "busy")) {
        const id = `${date}-${hour}`

        cells.set(id, { id, date, hour, kind: "busy" })
      }
    }
  }

  return [...cells.values()]
}

const CHANGE_FROM = (e: Task) => ({ date: e.date, hour: e.hour })

// The pending proposal as the calendar understands it. Non-plan proposals carry no calendar change.

export function proposalFromReply(
  reply: OrchestratorReply,

  ctx: {
    tasks: Task[]

    events: Task[]

    windows?: ApiTimeWindow[]

    availability: TimeWindow[]

    revision: number
  },
): Proposal | null {
  const reference = reply.action_reference

  const presentation = reply.result?.data as ActionPresentation | undefined

  if (
    !reference ||
    !presentation ||
    presentation.kind !== "ACTION_PRESENTATION"
  )
    return null

  const summary = summarize(presentation, ctx.windows)

  const server: NonNullable<Proposal["server"]> = {
    reference,

    title: summary.title,

    details: summary.details,

    taskIds: [] as string[],
  }

  if (summary.approvalError) server.approvalError = summary.approvalError

  const plan = presentation.proposal

  if (plan) {
    server.coverage = plan.payload.coverage

    server.unchangedBlockIds = plan.payload.plan_diff.unchanged
  }

  if (!plan)
    return {
      id: reference.action_id,

      createdAt: Date.now(),

      baseRevision: ctx.revision,

      next: { tasks: ctx.events, availability: ctx.availability },

      changes: [],

      windowChanges: [],

      issues: [],

      reply: reply.message,

      server,
    }

  const byId = new Map(ctx.tasks.map((t) => [t.id, t]))

  server.unscheduled = plan.payload.task_summaries

    .filter((item) => item.unallocated_minutes > 0)

    .map((item) => ({
      title: byId.get(item.task_id)?.title ?? "Công việc",

      minutes: item.unallocated_minutes,

      reasons: item.reason_codes,
    }))

  const nextEvents = plan.payload.study_blocks.map((b) =>
    blockEvent(b, byId.get(b.task_id)),
  )

  const current = new Map(ctx.events.map((e) => [e.id, e]))

  const next = new Map(nextEvents.map((e) => [e.id, e]))

  const diff = plan.payload.plan_diff

  const changes: TaskChange[] = [
    ...diff.added.flatMap((id) =>
      next.has(id) ? [{ kind: "scheduled" as const, task: next.get(id)! }] : [],
    ),

    ...diff.moved.flatMap((id) =>
      next.has(id)
        ? [
            {
              kind: "moved" as const,

              task: next.get(id)!,

              from: current.has(id) ? CHANGE_FROM(current.get(id)!) : undefined,
            },
          ]
        : [],
    ),

    ...diff.removed.flatMap((id) =>
      current.has(id)
        ? [{ kind: "removed" as const, task: current.get(id)! }]
        : [],
    ),
  ]

  server.taskIds = [
    ...new Set(
      plan.payload.study_blocks

        .filter(
          (b) =>
            diff.added.includes(b.block_id) || diff.moved.includes(b.block_id),
        )

        .map((b) => b.task_id),
    ),
  ]

  const issues: PlannerIssue[] = plan.payload.warnings.map((w, i) => ({
    code: w.code,

    message: w.message,

    taskId: `${w.code}-${i}`,
  }))

  return {
    id: plan.proposal_id,

    createdAt: Date.now(),

    baseRevision: plan.base_schedule_revision,

    next: { tasks: nextEvents, availability: ctx.availability },

    changes,

    windowChanges: [],

    issues,

    reply: reply.message,

    server,
  }
}

export type Summary = {
  title: string

  details: DetailRow[]

  approvalError?: string
}

export type DetailRow = {
  label: string

  value: string
}

const WEEKDAYS = [
  "",

  "Thứ 2",

  "Thứ 3",

  "Thứ 4",

  "Thứ 5",

  "Thứ 6",

  "Thứ 7",

  "Chủ nhật",
]

const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh"

const clockMinutes = (value: string) => {
  const match = /^(\d{2}):(\d{2})$/u.exec(value)

  if (!match) return null

  const hour = Number(match[1])

  const minute = Number(match[2])

  if (minute > 59 || hour > 24 || (hour === 24 && minute !== 0)) return null

  return hour * 60 + minute
}

const instantParts = (date: Date) => {
  if (!Number.isFinite(date.getTime())) return null

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: VIETNAM_TIME_ZONE,

      year: "numeric",

      month: "2-digit",

      day: "2-digit",

      hour: "2-digit",

      minute: "2-digit",

      hourCycle: "h23",
    })

      .formatToParts(date)

      .map((part) => [part.type, part.value]),
  )

  return {
    date: `${parts.day}/${parts.month}/${parts.year}`,

    time: `${parts.hour}:${parts.minute}`,
  }
}

export function formatTimeWindow(window: Partial<ApiTimeWindow>) {
  if (window.recurrence === "WEEKLY") {
    const start = window.start_time ? clockMinutes(window.start_time) : null

    const end = window.end_time ? clockMinutes(window.end_time) : null

    if (
      !Number.isInteger(window.weekday) ||
      (window.weekday ?? 0) < 1 ||
      (window.weekday ?? 0) > 7 ||
      start === null ||
      end === null ||
      start >= end
    )
      return null

    return `${WEEKDAYS[window.weekday!]!} hằng tuần, ${window.start_time}–${window.end_time}`
  }

  if (window.recurrence !== "NONE" || !window.start_at || !window.end_at)
    return null

  const startDate = new Date(window.start_at)

  const endDate = new Date(window.end_at)

  const start = instantParts(startDate)

  const end = instantParts(endDate)

  if (!start || !end || startDate >= endDate) return null

  return start.date === end.date
    ? `${start.date}, ${start.time}–${end.time}`
    : `${start.date} ${start.time}–${end.date} ${end.time}`
}

const isWindowCommand = (operation: string) => operation === "set_busy_interval"

const WINDOW_APPROVAL_ERROR =
  "Khung giờ không hợp lệ hoặc không thể xác minh. Giờ kết thúc phải sau giờ bắt đầu. Duyệt đã bị khóa; hãy từ chối và tạo lại yêu cầu."

function windowDetails(
  args: Record<string, unknown>,

  windows: ApiTimeWindow[],

  operation: string,
): Pick<Summary, "details" | "approvalError"> {
  const w = (args.window ?? {}) as Partial<ApiTimeWindow>

  const targetId =
    typeof args.window_id === "string" && args.window_id ? args.window_id : null

  const previous = targetId
    ? windows.find((item) => item.window_id === targetId)
    : undefined

  const previousText = previous ? formatTimeWindow(previous) : null

  const proposedText = args.window ? formatTimeWindow(w) : null

  const changeType = args.change_type

  const expectedKind = "BUSY"

  const needsPrevious = changeType === "UPDATE" || changeType === "ARCHIVE"

  const needsProposed = changeType === "ADD" || changeType === "UPDATE"

  const invalid =
    !["ADD", "UPDATE", "ARCHIVE"].includes(String(changeType)) ||
    (needsPrevious &&
      (!targetId ||
        !previous ||
        !previousText ||
        previous.kind !== expectedKind)) ||
    (needsProposed && (!proposedText || w.kind !== expectedKind))

  const details: DetailRow[] = [
    {
      label: "Loại",

      value: expectedKind === "BUSY" ? "Giờ bận" : "Thời gian học",
    },
  ]

  if (changeType === "UPDATE" && previousText)
    details.push({ label: "Thời gian cũ", value: previousText })

  if (changeType === "ARCHIVE" && previousText)
    details.push({ label: "Sẽ xóa", value: previousText })

  if (changeType !== "ARCHIVE" && proposedText)
    details.push({ label: "Thời gian mới", value: proposedText })

  return {
    details,

    ...(invalid ? { approvalError: WINDOW_APPROVAL_ERROR } : {}),
  }
}

// Title and rows describing what an approval would do, from the server-issued presentation.

function summarizeBase(
  p: ActionPresentation,

  windows: ApiTimeWindow[] = [],
): Summary {
  if (p.proposal) {
    const diff = p.proposal.payload.plan_diff

    return {
      title: "Kế hoạch học được đề xuất",

      details: [
        {
          label: "Lịch học",

          value: String(p.proposal.payload.study_blocks.length),
        },

        {
          label: "Thêm / dời / xóa",

          value: `${diff.added.length} / ${diff.moved.length} / ${diff.removed.length}`,
        },

        {
          label: "Mức phủ",

          value: p.proposal.payload.coverage === "FULL" ? "Đầy đủ" : "Một phần",
        },
      ],
    }
  }

  if (p.candidate) {
    const s = p.candidate.slots as Record<string, string | number | null>

    const start =
      typeof s.start_at === "string" ? instantParts(new Date(s.start_at)) : null

    const deadline =
      typeof s.deadline_date === "string"
        ? s.deadline_date.split("-").reverse().join("/")
        : typeof s.deadline_at === "string"
          ? instantParts(new Date(s.deadline_at))
          : null

    return {
      title: `Thêm công việc: ${s.title ?? ""}`,

      details: [
        {
          label: "Bắt đầu",

          value: start ? `${start.date}, ${start.time}` : "Chưa có",
        },

        {
          label: "Hạn nộp",

          value:
            typeof deadline === "string"
              ? deadline
              : deadline
                ? `${deadline.date}, ${deadline.time}`
                : "Chưa có",
        },

        {
          label: "Thời lượng",

          value: s.estimated_minutes
            ? `${s.estimated_minutes} phút`
            : "Chưa có",
        },

        { label: "Ưu tiên", value: String(s.priority ?? 0.5) },

        { label: "Màu", value: String(s.color ?? "#596CF0") },

        {
          label: "Mô tả",

          value:
            typeof s.description === "string" && s.description.trim()
              ? presentTaskDescription(s.description)?.summary ||
                "Đề xuất ôn tập từ kết quả đánh giá."
              : "Không có",
        },
      ],
    }
  }

  const command = p.normalized_command

  if (command?.operation === "set_scheduling_preferences")
    return {
      title: "Cập nhật tùy chọn lập lịch",

      details: Object.entries(p.effective_policy ?? {}).map(
        ([label, value]) => ({ label, value: String(value) }),
      ),
    }

  if (command && isWindowCommand(command.operation)) {
    const windowSummary = windowDetails(
      command.arguments,

      windows,

      command.operation,
    )

    return {
      title: `${
        command.arguments.change_type === "ARCHIVE"
          ? "Xóa"
          : command.arguments.change_type === "UPDATE"
            ? "Sửa"
            : "Thêm"
      } ${"giờ bận"}`,

      ...windowSummary,
    }
  }

  if (p.question_drafts?.items?.length) {
    const items = p.question_drafts.items

    const chunks = p.question_drafts.source_chunks ?? []

    const chunkById = new Map(chunks.map((c) => [c.chunk_id, c]))

    const first = items[0]

    const types = Array.from(
      new Set(items.map((item) => item.question_type)),
    ).join(", ")

    const details: {
      label: string

      value: string
    }[] = [
      { label: "Số câu hỏi", value: String(items.length) },

      { label: "Chủ đề", value: first.topic },

      { label: "Loại câu hỏi", value: types },
    ]

    items.forEach((item, index) => {
      const n = index + 1

      details.push({ label: `Câu ${n}`, value: item.stem })

      details.push({
        label: `Lựa chọn câu ${n}`,

        value: item.options

          .map((opt) => `${opt.option_id}: ${opt.text}`)

          .join(" | "),
      })

      const matchedOpt = item.options.find(
        (opt) => opt.option_id === item.answer_key,
      )

      details.push({
        label: `Đáp án đề xuất câu ${n}`,

        value: matchedOpt
          ? `${item.answer_key} (${matchedOpt.text})`
          : item.answer_key,
      })

      if (item.explanation) {
        details.push({ label: `Giải thích câu ${n}`, value: item.explanation })
      }

      const refs = item.source_chunk_ids.map((cid) => {
        const c = chunkById.get(cid)

        return c ? `Trang ${c.page} (${c.topic})` : cid
      })

      details.push({ label: `Nguồn câu ${n}`, value: refs.join(", ") })
    })

    chunks.forEach((chunk, index) => {
      details.push({
        label: `Đoạn nguồn #${index + 1} (Trang ${chunk.page} - ${chunk.topic})`,

        value: chunk.text,
      })
    })

    return {
      title: "Bộ câu hỏi nháp chờ xác nhận",

      details,
    }
  }

  if (command)
    return {
      title: "Thao tác đang chờ",

      details: [],
    }

  return { title: "Thao tác đang chờ", details: [] }
}

const CONFIDENCE_LABELS: Record<string, string> = {
  LOW: "Thấp",

  MEDIUM: "Trung bình",

  HIGH: "Cao",
}

export function summarize(
  p: ActionPresentation,

  windows: ApiTimeWindow[] = [],
): Summary {
  const base = summarizeBase(p, windows)

  const r = p.revision_recommendation

  if (!r) return base

  const hasGradedCount = typeof r.evidence.graded_question_count === "number"

  const denominator = hasGradedCount
    ? r.evidence.graded_question_count
    : r.evidence.valid_response_count

  const observedUnit = hasGradedCount ? "câu sai hoặc bỏ qua" : "câu sai"

  return {
    ...base,

    title: p.candidate ? base.title : "Gợi ý ôn tập chờ xác nhận",

    details: [
      ...base.details,

      { label: "Chủ đề", value: r.topic },

      {
        label: "Kết quả quan sát",

        value: `${r.evidence.error_count}/${denominator} ${observedUnit} (${Math.round(r.evidence.error_rate * 100)}%)`,
      },

      { label: "Lý do", value: r.reason_summary },

      {
        label: "Giới hạn tin cậy",

        value: `${CONFIDENCE_LABELS[r.confidence_limit.level] ?? r.confidence_limit.level}: ${r.confidence_limit.limitations.join(" ")}`,
      },

      { label: "Lượt làm bài", value: `${r.evidence.attempt_ids.length} lượt` },

      { label: "Thời lượng do bạn chọn", value: `${r.suggested_minutes} phút` },

      { label: "Ưu tiên do bạn chọn", value: String(r.priority) },

      ...(p.revision_source_chunks ?? []).map((c) => ({
        label: `Nguồn trang ${c.page}`,

        value: c.text,
      })),
    ],
  }
}
