export type Task = {
  id: string
  version?: number
  status?: "TODO" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED"
  startAt?: string
  deadlineAt?: string
  deadlinePrecision?: "DATE" | "DATETIME"
  deadlineDate?: string | null
  remainingMinutes?: number

  title: string

  description?: string | null

  time: string

  done: boolean

  effort: number

  priority: string | 0.1 | 0.5 | 1

  color?: string

  deadline: string

  // Khung giờ trên lịch, được gán khi planner agent xếp lịch cho công việc.

  date?: string

  hour?: number

  minute?: number
}

export type StudyFile = {
  // API mode: the server material this row represents (needed to delete it).
  id?: string

  name: string

  course: string

  status: string
}
