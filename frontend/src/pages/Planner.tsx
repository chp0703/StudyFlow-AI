import WeekCalendar, { pxPerMinute } from "../features/planner/WeekCalendar"

import MonthCalendar from "../features/planner/MonthCalendar"

import { addMonths } from "../features/planner/monthGrid"

import ProposalReview from "../features/planner/ProposalReview"

import PlannerCommandComposer from "../features/planner/PlannerCommandComposer"

import { prefillPlannerCommand } from "../features/planner/plannerPrefill"

import {
  CALENDAR_VIEWS,
  DEFAULT_CALENDAR_VIEW,
  DEFAULT_DISPLAY_RANGES,
  loadDisplayRanges,
  saveDisplayRanges,
  calendarViewLabel,
  displaySettingsVisible,
  rangesIncludingNow,
  type CalendarDisplayRanges,
  type CalendarView,
} from "../features/planner/calendarDisplay"

import { usePlanner, type PlannerProps } from "../features/planner/usePlanner"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { createPortal } from "react-dom"

import gsap from "gsap"

import { useGSAP } from "@gsap/react"

import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Info,
  ListTodo,
  X,
} from "lucide-react"

import Button from "../components/ui/Button"

import Card from "../components/ui/Card"

import { ResizeHandle, useResizablePane } from "../components/ui/ResizableSplit"

import { apiEnabled } from "../api/config"

import { api } from "../api"

import { errorText } from "../api/client"

import TaskPanel from "../features/planner/TaskPanel"

import CalendarEventDetails from "../features/planner/CalendarEventDetails"

import type { Task } from "../types/task"

import {
  addCivilDays,
  civilWeekday,
  vietnamClock,
  vietnamDate,
} from "../utils/date"

export default function Planner({
  tasks,

  events,

  windows,

  userId,

  conversationId,

  reload,

  setTasks,

  availability,

  setAvailability,

  proposal,

  setProposal,

  revision,

  setRevision,

  notify,

  revisionScheduling,

  onRetryRevisionScheduling,

  onProposalDecision,

  onTaskConfirmed,

  onScheduleTask,

  onStartLearning,

  focusTarget,

  onFocusConsumed,
}: PlannerProps) {
  const [plannerNotice, setPlannerNotice] = useState("")

  const taskPane = useResizablePane({
    storageKey: "studyflow_planner_task_w",
    defaultWidth: 300,
    minWidth: 230,
    maxWidth: 520,
    side: "right",
  })

  const noticeRef = useRef<HTMLDivElement>(null)

  const noticeTimer = useRef<number>(0)

  const showPlannerNotice = (message: string) => {
    window.clearTimeout(noticeTimer.current)

    setPlannerNotice(message)

    noticeTimer.current = window.setTimeout(() => closePlannerNotice(), 3500)
  }

  const closePlannerNotice = () => {
    window.clearTimeout(noticeTimer.current)

    if (!noticeRef.current) return setPlannerNotice("")

    gsap.to(noticeRef.current, {
      y: 16,

      opacity: 0,

      duration: 0.25,

      ease: "power2.in",

      onComplete: () => setPlannerNotice(""),
    })
  }

  const {
    busy,

    input,

    setInput,

    reply,

    setReply,

    feedback,

    dismissFeedback,

    clarification,

    shown,

    stale,

    send,

    submitClarification,

    dismissClarification,

    approve,

    reject,
  } = usePlanner(
    {
      tasks,

      events,

      windows,

      userId,

      conversationId,

      reload,

      setTasks,

      availability,

      setAvailability,

      proposal,

      setProposal,

      revision,

      setRevision,

      onProposalDecision,

      onTaskConfirmed,
    },

    showPlannerNotice,
  )

  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])

  useGSAP(
    () => {
      if (plannerNotice)
        gsap.fromTo(
          noticeRef.current,

          { y: 24, opacity: 0 },

          { y: 0, opacity: 1, duration: 0.4, ease: "back.out(1.6)" },
        )
    },

    { dependencies: [plannerNotice] },
  )

  const [week, setWeek] = useState(0)

  const [calendarView, setCalendarView] = useState<CalendarView>(
    DEFAULT_CALENDAR_VIEW,
  )

  const [month, setMonth] = useState(() => vietnamDate().slice(0, 7))

  const [selectedMonthDate, setSelectedMonthDate] = useState<string | null>(
    null,
  )

  const [selectedWeekEvent, setSelectedWeekEvent] = useState<Task | null>(null)

  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null)

  const [displayRanges, setDisplayRanges] = useState<CalendarDisplayRanges>(
    () => loadDisplayRanges(userId),
  )

  const [temporaryRanges, setTemporaryRanges] =
    useState<CalendarDisplayRanges | null>(null)

  const [highlightNow, setHighlightNow] = useState(false)

  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)

    return () => window.clearInterval(timer)
  }, [])

  const todayKey = vietnamDate(now)

  const todayIndex = civilWeekday(todayKey)

  const [nowHour, nowMinutes] = vietnamClock(now).split(":").map(Number)

  const activeRanges = temporaryRanges ?? displayRanges

  const [taskPanelOpen, setTaskPanelOpen] = useState(() => {
    try {
      const saved = localStorage.getItem("studyflow_task_panel_open")

      return saved !== null ? saved === "true" : true
    } catch {
      return true
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem("studyflow_task_panel_open", String(taskPanelOpen))
    } catch {
      // Bỏ qua lỗi lưu trữ trong môi trường bị hạn chế quyền
    }
  }, [taskPanelOpen])

  const calendarRef = useRef<HTMLDivElement>(null)

  const pageRef = useRef<HTMLDivElement>(null)

  const prevWeek = useRef(0)

  const source = apiEnabled ? events : tasks

  useEffect(() => {
    if (!focusTarget) return
    if (focusTarget.kind === "task") {
      setTaskPanelOpen(true)
      setFocusedTaskId(focusTarget.taskId)
      onFocusConsumed?.()
      const timer = window.setTimeout(() => setFocusedTaskId(null), 2600)
      return () => window.clearTimeout(timer)
    }
    if (focusTarget.kind === "session") {
      const targetEvent = source.find((item) => item.id === focusTarget.eventId)
      setCalendarView("detail")
      if (targetEvent?.date) {
        const diffDays = Math.round(
          (Date.parse(`${targetEvent.date}T00:00:00Z`) -
            Date.parse(`${todayKey}T00:00:00Z`)) /
            86_400_000,
        )
        const targetMondayOffset = Math.floor((diffDays + todayIndex) / 7)
        setWeek(targetMondayOffset)
      }
      if (targetEvent) {
        setSelectedWeekEvent(targetEvent)
      }
      onFocusConsumed?.()
    }
  }, [focusTarget, source, todayKey, todayIndex, onFocusConsumed])

  const prevTasks = useRef(source)

  // Khi đổi tuần, nội dung lịch trượt vào theo hướng di chuyển.

  useGSAP(
    () => {
      const dir = Math.sign(week - prevWeek.current)

      prevWeek.current = week

      const targets = pageRef.current?.querySelectorAll(
        ".schedule-day, .schedule-event",
      )

      if (dir && targets?.length) {
        gsap.from(targets, {
          x: dir * 28,

          opacity: 0,

          duration: 0.35,

          ease: "power2.out",

          clearProps: "transform,opacity",
        })
      }
    },

    { scope: pageRef, dependencies: [week] },
  )

  // Sự kiện agent vừa thêm hoặc dời hiện bật lên để người dùng dễ nhận ra thay đổi.

  useGSAP(
    () => {
      const before = new Map(prevTasks.current.map((t) => [t.id, t]))

      const changed = new Set(
        source

          .filter((t) => {
            const old = before.get(t.id)

            return !old || old.date !== t.date || old.hour !== t.hour
          })

          .map((t) => t.id),
      )

      const targets = Array.from(
        pageRef.current?.querySelectorAll<HTMLElement>("[data-task-id]") ?? [],
      ).filter((element) => changed.has(element.dataset.taskId ?? ""))

      prevTasks.current = source

      if (targets.length) {
        gsap.fromTo(
          targets,

          { scale: 0.85, opacity: 0.3 },

          {
            scale: 1,

            opacity: 1,

            duration: 0.5,

            ease: "back.out(2)",

            clearProps: "transform,opacity",
          },
        )
      }
    },

    { scope: pageRef, dependencies: [source] },
  )

  // GSAP điều khiển khung công việc vì reduced-motion vô hiệu hóa CSS transition.

  const panelSeen = useRef(taskPanelOpen)

  useGSAP(
    () => {
      if (panelSeen.current === taskPanelOpen) return

      panelSeen.current = taskPanelOpen

      const [from, to] = taskPanelOpen
        ? [
            { width: 0, opacity: 0, x: 16 },

            { width: 300, opacity: 1, x: 0 },
          ]
        : [
            { width: 300, opacity: 1, x: 0 },

            { width: 0, opacity: 0, x: 16 },
          ]

      const opts = { duration: 0.4, ease: "power3.inOut", clearProps: "all" }

      const panel = pageRef.current?.querySelector(".task-panel-wrap")

      if (!panel || !pageRef.current) return

      gsap.fromTo(panel, from, { ...to, ...opts })

      gsap.fromTo(
        pageRef.current,

        { columnGap: taskPanelOpen ? 0 : 8 },

        { columnGap: taskPanelOpen ? 8 : 0, ...opts },
      )
    },

    { scope: pageRef, dependencies: [taskPanelOpen] },
  )

  // Block đề xuất hiện bật lên để người dùng dễ thấy thay đổi trước khi duyệt.

  useGSAP(
    () => {
      const targets = pageRef.current?.querySelectorAll(".is-proposed")

      if (proposal && targets?.length)
        gsap.fromTo(
          targets,

          { scale: 0.9, opacity: 0.4 },

          {
            scale: 1,

            opacity: 1,

            duration: 0.45,

            ease: "back.out(2)",

            clearProps: "transform,opacity",
          },
        )
    },

    { scope: pageRef, dependencies: [proposal] },
  )

  // Phản hồi thông thường (lỗi hoặc không thay đổi) tự mờ đi; đề xuất giữ lại đến khi có quyết định.

  useEffect(() => {
    if (!reply || proposal) return

    const timer = window.setTimeout(() => setReply(""), 8000)

    return () => window.clearTimeout(timer)
  }, [reply, proposal])

  // Ngày hôm nay dịch theo số tuần nguyên để theo đúng tuần đang xem.

  const mondayKey = addCivilDays(todayKey, -todayIndex + week * 7)

  const chooseView = (view: CalendarView) => {
    setTemporaryRanges(null)

    if (view === "month" && calendarView !== "month") {
      setMonth(
        week === 0
          ? todayKey.slice(0, 7)
          : addCivilDays(mondayKey, 3).slice(0, 7),
      )

      setSelectedMonthDate(null)
    }

    if (calendarView === "month" && view !== "month" && selectedMonthDate) {
      const date = selectedMonthDate

      const monday = addCivilDays(date, -civilWeekday(date))

      const todayMonday = addCivilDays(todayKey, -todayIndex)

      setWeek(
        Math.round(
          (Date.parse(`${monday}T00:00:00Z`) -
            Date.parse(`${todayMonday}T00:00:00Z`)) /
            (7 * 86400000),
        ),
      )
    }

    setCalendarView(view)
  }

  const weekDays = Array.from(
    { length: 7 },

    (_, i) => new Date(`${addCivilDays(mondayKey, i)}T12:00:00Z`),
  )

  const dateOf = (date: Date) => vietnamDate(date)

  const inputRef = useRef<HTMLTextAreaElement>(null)

  const goToNow = () => {
    const current = new Date()

    const currentDate = vietnamDate(current)

    const index = civilWeekday(currentDate)

    const [hour, minute] = vietnamClock(current).split(":").map(Number)

    setNow(current)

    setWeek(0)

    setSelectedMonthDate(currentDate)

    setCalendarView("detail")

    setTemporaryRanges(
      rangesIncludingNow(displayRanges, index, hour * 60 + minute),
    )

    setHighlightNow(true)
  }

  useEffect(() => {
    if (!highlightNow || calendarView !== "detail" || week !== 0) return

    const frame = window.requestAnimationFrame(() => {
      const line = calendarRef.current?.querySelector<HTMLElement>(".now-line")

      line?.scrollIntoView({ block: "center", behavior: "smooth" })
    })

    const timer = window.setTimeout(() => setHighlightNow(false), 1800)

    return () => {
      window.cancelAnimationFrame(frame)

      window.clearTimeout(timer)
    }
  }, [activeRanges, calendarView, highlightNow, week])

  const initialScrollDone = useRef(false)

  useEffect(() => {
    if (calendarView !== "detail" || highlightNow || initialScrollDone.current)
      return

    const frame = window.requestAnimationFrame(() => {
      const container = calendarRef.current

      if (!container) return

      const minStart = Math.min(
        ...activeRanges.map((r) => {
          const [h, m] = r.start.split(":").map(Number)

          return h * 60 + m
        }),
      )

      if (7 * 60 > minStart) {
        container.scrollTop = Math.max(
          0,
          (7 * 60 - minStart) * pxPerMinute - 12,
        )
      }

      initialScrollDone.current = true
    })

    return () => window.cancelAnimationFrame(frame)
  }, [activeRanges, calendarView, highlightNow])

  useEffect(() => {
    if (calendarView !== "detail" || !proposal) return

    const frame = window.requestAnimationFrame(() => {
      const proposedEl =
        calendarRef.current?.querySelector<HTMLElement>(".is-proposed")

      proposedEl?.scrollIntoView({ block: "center", behavior: "smooth" })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [calendarView, proposal])

  // Nhấn ô trống để bắt đầu lệnh thêm vào khung giờ đó.

  const prefill = (date: Date, minuteOfDay: number) =>
    prefillPlannerCommand(
      date,

      minuteOfDay,

      apiEnabled,

      setInput,

      inputRef.current,
    )

  const changeOf = new Map(proposal?.changes.map((c) => [c.task.id, c.kind]))

  const calendarEvents = [
    ...shown,

    ...(proposal?.changes

      .filter((change) => change.kind === "removed")

      .map((change) => change.task) ?? []),
  ]

  const weekEmpty = !calendarEvents.some(
    (event) =>
      event.date && weekDays.some((date) => dateOf(date) === event.date),
  )

  return (
    <div
      ref={pageRef}
      style={{ "--task-panel-w": `${taskPane.width}px` } as CSSProperties}
      className={`planner-page ${calendarView === "month" ? "is-month" : ""} ${
        taskPanelOpen ? "" : "is-tasks-closed"
      } ${taskPane.dragging ? "is-resizing" : ""}`}
    >
      <Card
        className="dashboard-calendar planner-calendar"
        title="Lịch"
        action={
          <div className="planner-heading-action">
            <PlannerCommandComposer
              input={input}
              setInput={setInput}
              send={send}
              busy={busy}
              apiMode={apiEnabled}
              feedback={feedback}
              clarification={clarification}
              onDismissClarification={dismissClarification}
              onSubmitClarification={submitClarification}
              textareaRef={inputRef}
            />

            <div className="dashboard-calendar-controls">
              <select
                className="calendar-view-select"
                aria-label="Chế độ xem lịch"
                value={calendarView}
                onChange={(event) =>
                  chooseView(event.target.value as CalendarView)
                }
              >
                {CALENDAR_VIEWS.map((view) => (
                  <option key={view} value={view}>
                    {calendarViewLabel(view)}
                  </option>
                ))}
              </select>
              {calendarView === "month" && (
                <span className="calendar-week-label">
                  {`Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`}
                </span>
              )}
              {calendarView === "month" && month !== todayKey.slice(0, 7) && (
                <Button
                  className="secondary calendar-today-btn"
                  onClick={() => {
                    setTemporaryRanges(null)

                    setMonth(todayKey.slice(0, 7))

                    setSelectedMonthDate(todayKey)
                  }}
                >
                  Hôm nay
                </Button>
              )}
              <Button
                className="secondary calendar-now-btn"
                type="button"
                onClick={goToNow}
              >
                <Clock3 aria-hidden="true" size={15} />
                Đến hiện tại
              </Button>
              <Button
                className="icon-button"
                aria-label={
                  calendarView === "month" ? "Tháng trước" : "Tuần trước"
                }
                onClick={() => {
                  setTemporaryRanges(null)

                  if (calendarView === "month") {
                    setMonth(addMonths(month, -1))

                    setSelectedMonthDate(null)
                  } else setWeek(week - 1)
                }}
              >
                <ChevronLeft aria-hidden="true" size={18} />
              </Button>
              <Button
                className="icon-button"
                aria-label={calendarView === "month" ? "Tháng sau" : "Tuần sau"}
                onClick={() => {
                  setTemporaryRanges(null)

                  if (calendarView === "month") {
                    setMonth(addMonths(month, 1))

                    setSelectedMonthDate(null)
                  } else setWeek(week + 1)
                }}
              >
                <ChevronRight aria-hidden="true" size={18} />
              </Button>
              <Button
                className={`secondary planner-task-toggle ${
                  taskPanelOpen ? "is-active" : ""
                }`}
                type="button"
                aria-label={
                  taskPanelOpen
                    ? "Đóng danh sách công việc"
                    : "Mở danh sách công việc"
                }
                aria-expanded={taskPanelOpen}
                onClick={() => setTaskPanelOpen((prev) => !prev)}
                title={
                  taskPanelOpen
                    ? "Đóng danh sách công việc"
                    : "Mở danh sách công việc"
                }
              >
                <ListTodo aria-hidden="true" size={15} />
                <span>Công việc</span>
                {tasks.length > 0 && (
                  <span className="planner-task-count">{tasks.length}</span>
                )}
              </Button>
            </div>
          </div>
        }
      >
        <ProposalReview
          proposal={proposal}
          stale={stale}
          busy={busy}
          reply={reply}
          approve={approve}
          reject={reject}
        />
        <p className="planner-legend" aria-label="Chú thích">
          <span className="legend-confirmed">Đã xác nhận</span>

          <span className="legend-proposed">Đề xuất</span>
          <span>
            {weekEmpty
              ? tasks.length
                ? `Tuần này chưa có buổi học; có ${tasks.filter((task) => !task.date || !task.time || task.time === "Chưa xếp").length} công việc chưa xếp.`
                : "Tuần này chưa có buổi học."
              : calendarView === "month"
                ? "Chọn ngày để xem chi tiết"
                : "Chọn giờ để nhập yêu cầu"}
          </span>
        </p>
        {calendarView === "month" ? (
          <MonthCalendar
            month={month}
            todayKey={todayKey}
            selectedDate={selectedMonthDate}
            onSelect={setSelectedMonthDate}
            events={calendarEvents}
            windows={windows ?? []}
            availability={
              apiEnabled ? [] : (proposal?.next.availability ?? availability)
            }
            changeOf={changeOf}
          />
        ) : (
          <WeekCalendar
            calendarRef={calendarRef}
            weekDays={weekDays}
            week={week}
            todayIndex={todayIndex}
            ranges={activeRanges}
            onRangesChange={
              displaySettingsVisible(calendarView)
                ? (ranges) => {
                    setTemporaryRanges(null)

                    setDisplayRanges(ranges)

                    saveDisplayRanges(userId, ranges)
                  }
                : undefined
            }
            events={calendarEvents}
            windows={windows ?? []}
            availability={
              apiEnabled ? [] : (proposal?.next.availability ?? availability)
            }
            proposedWindowIds={
              new Set(proposal?.windowChanges.map((change) => change.window.id))
            }
            prefill={prefill}
            changeOf={changeOf}
            nowHour={nowHour}
            nowMinutes={nowMinutes}
            highlightNow={highlightNow}
            onSelectEvent={setSelectedWeekEvent}
          />
        )}
        {selectedWeekEvent && (
          <CalendarEventDetails
            event={selectedWeekEvent}
            change={changeOf.get(selectedWeekEvent.id)}
            close={() => setSelectedWeekEvent(null)}
            onStartLearning={onStartLearning}
          />
        )}
        {(() => {
          const showFeedback = Boolean(
            feedback &&
              feedback.kind !== "pending" &&
              !(clarification && feedback.kind === "clarification"),
          )
          if (!plannerNotice && !showFeedback) return null
          const overlay = (
            <div className="planner-notice-wrap">
              {showFeedback && feedback && (
                <div
                  id="planner-command-feedback"
                  className={`planner-notice is-${feedback.kind}`}
                  role={
                    feedback.kind === "error" ||
                    feedback.kind === "clarification"
                      ? "alert"
                      : "status"
                  }
                >
                  {feedback.kind === "error" ||
                  feedback.kind === "clarification" ? (
                    <CircleAlert size={16} aria-hidden="true" />
                  ) : (
                    <Info size={16} aria-hidden="true" />
                  )}
                  <span>{feedback.text}</span>
                  <button
                    type="button"
                    className="planner-notice-close"
                    aria-label="Đóng thông báo"
                    onClick={dismissFeedback}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
              {plannerNotice && (
                <div className="planner-notice" ref={noticeRef}>
                  <span role="status">{plannerNotice}</span>
                  <button
                    type="button"
                    className="planner-notice-close"
                    aria-label="Đóng thông báo"
                    onClick={closePlannerNotice}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )
          return typeof document !== "undefined"
            ? createPortal(overlay, document.body)
            : overlay
        })()}
      </Card>

      {taskPanelOpen && (
        <ResizeHandle
          label="Thay đổi độ rộng khung Lịch và Công việc"
          {...taskPane.handleProps}
        />
      )}

      <div
        className="task-panel-wrap"
        aria-hidden={!taskPanelOpen}
        inert={!taskPanelOpen ? true : undefined}
      >
        <TaskPanel
          tasks={apiEnabled ? tasks : shown}
          proposedIds={
            new Set(
              proposal?.server
                ? proposal.server.taskIds
                : proposal?.changes

                    .filter((c) => c.kind !== "removed")

                    .map((c) => c.task.id),
            )
          }
          week={calendarView === "month" ? undefined : weekDays.map(dateOf)}
          monthPrefix={calendarView === "month" ? month : undefined}
          revisionScheduling={revisionScheduling}
          onRetryRevisionScheduling={onRetryRevisionScheduling}
          onScheduleTask={onScheduleTask}
          focusedTaskId={focusedTaskId}
          onUpdateTask={async (task, patch) => {
            if (apiEnabled) {
              if (!task.version) throw new Error("Thiếu phiên bản công việc. Hãy tải lại trang.")
              try {
                const result = await api.updateTask(task.id, task.version, patch)
                await reload()
                notify?.(result.data.schedule_conflicts.length ? `Đã lưu. Có ${result.data.schedule_conflicts.length} buổi học cần xem lại.` : "Đã cập nhật công việc.")
              } catch (err) { throw new Error(errorText(err)) }
              return
            }
            setTasks((current) => current.map((item) => item.id === task.id ? {
              ...item,
              title: typeof patch.title === "string" ? patch.title : item.title,
              description: "description" in patch ? patch.description as string | null : item.description,
              effort: typeof patch.estimated_minutes === "number" ? patch.estimated_minutes : item.effort,
              priority: typeof patch.priority === "number" ? patch.priority as 0.1 | 0.5 | 1 : item.priority,
              color: typeof patch.color === "string" ? patch.color : item.color,
              status: typeof patch.status === "string" ? patch.status as Task["status"] : item.status,
              done: patch.status === "COMPLETED" ? true : patch.status ? false : item.done,
            } : item))
            notify?.("Đã cập nhật công việc minh họa.")
          }}
          onDeleteTask={async (taskId) => {
            if (apiEnabled) {
              try {
                await api.deleteTask(taskId)
              } catch (err) {
                throw new Error(errorText(err))
              }
              await reload()
              notify?.("Đã xóa công việc.")
            } else {
              setTasks((current) => current.filter((t) => t.id !== taskId))
              notify?.("Đã xóa công việc.")
            }
          }}
          onClose={() => setTaskPanelOpen(false)}
        />
      </div>
    </div>
  )
}
