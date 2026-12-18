import { useEffect, useState } from "react"

import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock3,
  ListTodo,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react"

import Button from "./ui/Button"

import Card from "./ui/Card"

import type { Task } from "../types/task"

import { daysUntil } from "../utils/date"

const maxDeadlineDays = 7
const deadlineOptions = Array.from({ length: maxDeadlineDays }, (_, index) => index + 1)

const formatElapsed = (ms: number) => {
  const s = Math.floor(ms / 1000)

  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]

    .map((n) => String(n).padStart(2, "0"))

    .join(":")
}

export default function HomeSummary({
  tasks,

  go,
}: {
  tasks: Task[]

  go: (page: string) => void
}) {
  const [upcomingDeadlineDays, setUpcomingDeadlineDays] = useState(maxDeadlineDays)
  const [running, setRunning] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)

  useEffect(() => {
    if (!running) return
    const startedAt = Date.now() - elapsedMs
    const id = setInterval(() => setElapsedMs(Date.now() - startedAt), 1000)
    return () => clearInterval(id)
  }, [running])

  const todayTasks = tasks.filter((task) => daysUntil(task.deadline) === 0)

  const deadlines = tasks.filter((task) => {
    const days = daysUntil(task.deadline)

    return !task.done && days > 0 && days <= upcomingDeadlineDays
  })

  const cards = [
    {
      title: "Công việc hôm nay",

      value: `${todayTasks.filter((t) => t.done).length} / ${todayTasks.length}`,

      color: "summary-blue",

      icon: ListTodo,

      page: "Planner",
    },

    {
      title: `Deadline ${upcomingDeadlineDays} ngày tới`,

      value: String(deadlines.length),

      color: "summary-rose",

      icon: CalendarDays,

      page: "Planner",
    },

    {
      title: "Phiên tập trung",

      value: formatElapsed(elapsedMs),

      color: "summary-purple",

      icon: Clock3,

      toggle: true,
    },
  ]

  const summary = (card: typeof cards[number]) => (
    <div className="summary-main">
      <span className="summary-icon">
        <card.icon aria-hidden="true" size={20} />
      </span>
      <div>
        <p>{card.title}</p>
        <strong>{card.value}</strong>
      </div>
    </div>
  )

  return (
    <div className="home-stats" role="group" aria-label="Tổng quan việc học">
      {cards.map((card) => (
        <Card key={card.color} className={`summary-card ${card.color}`}>
          {card.page ? (
            <div className="summary-card-row">
              <Button
                className="summary-link"
                onClick={() => go(card.page)}
                aria-label={`${card.title}: ${card.value}`}
              >
                {summary(card)}
                <ChevronRight aria-hidden="true" size={17} />
              </Button>
              {card.color === "summary-rose" && (
                <div className="summary-deadline-control">
                  <select
                    className="summary-deadline-picker"
                    aria-label="Số ngày tới"
                    title="Chọn số ngày tới"
                    value={upcomingDeadlineDays}
                    onChange={(event) =>
                      setUpcomingDeadlineDays(Number(event.target.value))
                    }
                  >
                    {deadlineOptions.map((days) => (
                      <option key={days} value={days} aria-label={`${days} ngày`}>
                        {days}
                      </option>
                    ))}
                  </select>
                  <ChevronDown aria-hidden="true" size={12} />
                </div>
              )}
            </div>
          ) : card.toggle ? (
            <div className="summary-link">
              {summary(card)}
              <div className="summary-timer-actions">
                <Button
                  className="icon-button secondary"
                  aria-label={running ? "Tạm dừng đếm giờ" : "Bắt đầu đếm giờ"}
                  title={running ? "Tạm dừng" : "Bắt đầu"}
                  onClick={() => setRunning((r) => !r)}
                >
                  {running ? (
                    <Pause aria-hidden="true" size={15} />
                  ) : (
                    <Play aria-hidden="true" size={15} />
                  )}
                </Button>
                <Button
                  className="icon-button secondary"
                  aria-label="Đặt lại phiên tập trung"
                  title="Đặt lại phiên tập trung"
                  disabled={!running && elapsedMs === 0}
                  onClick={() => {
                    setRunning(false)
                    setElapsedMs(0)
                  }}
                >
                  <RotateCcw aria-hidden="true" size={15} />
                </Button>
              </div>
            </div>
          ) : (
            summary(card)
          )}
        </Card>
      ))}
    </div>
  )
}
