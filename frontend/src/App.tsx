import { useEffect, useMemo, useRef, useState } from "react"

import gsap from "gsap"

import { useGSAP } from "@gsap/react"

import {
  BookOpen,
  CircleHelp,
  BrainCircuit,
  CalendarDays,
  ChevronDown,
  House,
  PanelLeft,
  PanelLeftClose,
  Settings,
  Moon,
  Sparkles,
  Sun,
  Users,
} from "lucide-react"

import NotificationBell from "./features/notifications/NotificationBell"
import BrandLogo from "./components/ui/BrandLogo"
import NotificationCenter from "./features/notifications/NotificationCenter"
import { useNotifications } from "./features/notifications/useNotifications"
import type { AppNotification } from "./features/notifications/types"
import SettingsModal, {
  type SettingsSection,
} from "./features/settings/SettingsModal"

import Button from "./components/ui/Button"

import HomeSummary from "./components/HomeSummary"

import Modal from "./components/ui/Modal"

import Assistant from "./features/assistant/Assistant"

import Planner from "./pages/Planner"

import LoginPage from "./features/auth/LoginPage"

import { signOut, updateDisplayName, useSession } from "./api/auth"
import AccountModal from "./features/auth/AccountModal"
import {
  loadUserProfile,
  saveUserProfile,
  type UserProfile,
} from "./features/auth/userProfile"

import { apiEnabled } from "./api/config"

import { useServerData } from "./api/useServerData"

import { loadPending, plannerConversationId, savePending } from "./api/pending"

import { api } from "./api"

import { proposalFromReply } from "./api/mappers"

import { mapTask } from "./api/mappers"

import { ApiError, errorText } from "./api/client"

import type { ApiTask } from "./api/types"

import {
  revisionScheduleArguments,
  revisionScheduleAttempt,
  type RevisionScheduleAttempt,
  type RevisionSchedulingState,
} from "./features/planner/revisionScheduling"

import Study from "./pages/Study"
import Guide from "./pages/Guide"
import GuideTour from "./features/GuideTour"
import Team from "./pages/Team"
import { parseSavedPage } from "./features/team/teamNavigation"

import type { Proposal, TimeWindow } from "./types/planner"

import type { Task } from "./types/task"

const destinations = [
  { name: "Assistant", label: "Trang chủ", icon: House },

  { name: "Planner", label: "Lập kế hoạch", icon: CalendarDays },

  { name: "Study", label: "Học tập", icon: BookOpen },
]

const supportDestinations = [
  { name: "Guide", label: "Hướng dẫn", icon: CircleHelp },
  { name: "Team", label: "Giới thiệu", icon: Users },
]

const guideTourStorageKey = "studyflow_guide_tour_v2"
const themeStorageKey = "studyflow_theme"

type PageInfo = {
  title: string

  description?: string
}

const pageInfo: Record<string, PageInfo> = {
  Planner: {
    title: "Lập kế hoạch",

    description: "Quản lý công việc và lịch học trong tuần.",
  },

  Study: {
    title: "Học tập",
    description: "Tài liệu, câu hỏi và luyện tập có kiểm chứng.",
  },
  Guide: {
    title: "Hướng dẫn sử dụng",
    description: "Cách lập kế hoạch, đánh giá kiến thức và học cùng AI.",
  },
}

type ModalInfo = {
  title: string

  text: string
}

const infoModals: Record<string, ModalInfo> = {
  account: {
    title: "Tài khoản (Chế độ Demo)",

    text: "Bạn đang dùng bản xem thử cục bộ. Dữ liệu học tập chỉ lưu tạm trong phiên và chưa đồng bộ lên tài khoản.",
  },

  help: {
    title: "Trợ giúp & phản hồi",

    text: "Bạn có thể hỏi Trợ lý AI ở Trang chủ hoặc điều chỉnh lịch trực tiếp bằng lệnh tại Lập kế hoạch.",
  },
}

export default function App() {
  const [page, setPage] = useState<string>(() => {
    try {
      const saved = localStorage.getItem("studyflow_page")
      return parseSavedPage(saved)
    } catch {
      return "Assistant"
    }
  })

  const [studyArea, setStudyArea] = useState<"assessment" | "learning">(() => {
    try {
      return localStorage.getItem("studyflow_study_area") === "learning"
        ? "learning"
        : "assessment"
    } catch {
      return "assessment"
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem("studyflow_page", page)
      localStorage.setItem("studyflow_study_area", studyArea)
    } catch {}
  }, [page, studyArea])

  const [learningEntry, setLearningEntry] = useState<{
    blockId: string

    goal: string
  } | null>(null)

  // Demo mode keeps everything in memory; API mode reads it from the server (see api/useServerData).

  const { session, loading: sessionLoading } = useSession()

  const server = useServerData(apiEnabled && !!session, session?.user.id)

  const [demoTasks, setTasks] = useState<Task[]>([])

  const [demoAvailability, setAvailability] = useState<TimeWindow[]>([])

  // Thay đổi lịch đang chờ người dùng duyệt và số phiên bản sửa đổi của lịch đã xác nhận.

  const [proposal, setProposal] = useState<Proposal | null>(null)

  const [revisionScheduling, setRevisionScheduling] =
    useState<RevisionSchedulingState | null>(null)

  const revisionAttempt = useRef<RevisionScheduleAttempt | null>(null)

  const activeUserId = useRef(session?.user.id)

  activeUserId.current = session?.user.id

  const [demoRevision, setRevision] = useState(0)

  const tasks = apiEnabled ? server.tasks : demoTasks

  const availability = apiEnabled ? server.availability : demoAvailability

  const revision = apiEnabled ? server.revision : demoRevision

  const [modal, setModal] = useState("")
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem(themeStorageKey) === "dark" ? "dark" : "light"
    } catch {
      return "light"
    }
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(themeStorageKey, theme)
    } catch {
      // Ignore storage failures in restricted browser modes.
    }
  }, [theme])

  const toggleTheme = (event?: React.MouseEvent<HTMLButtonElement>) => {
    const nextTheme = theme === "dark" ? "light" : "dark"
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    const applyTheme = () => {
      document.documentElement.dataset.theme = nextTheme
      setTheme(nextTheme)
    }

    const docWithTransition = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> }
    }

    if (!reduced && typeof docWithTransition.startViewTransition === "function") {
      const rect = event?.currentTarget?.getBoundingClientRect()
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 120
      const y = rect ? rect.top + rect.height / 2 : 28
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      )

      const transition = docWithTransition.startViewTransition(() => {
        applyTheme()
      })
      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 380,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            },
          )
        })
        .catch(() => {
          // View transition animation interrupted; theme is already applied.
        })
      return
    }

    if (!reduced) {
      document.documentElement.dataset.themeTransitioning = "true"
      window.setTimeout(() => {
        delete document.documentElement.dataset.themeTransitioning
      }, 260)
    }
    applyTheme()
  }
  const [showGuideTour, setShowGuideTour] = useState(() => {
    try {
      return localStorage.getItem(guideTourStorageKey) !== "seen"
    } catch {
      return true
    }
  })

  const dismissGuideTour = () => {
    setShowGuideTour(false)
    try {
      localStorage.setItem(guideTourStorageKey, "seen")
    } catch {
      // The dialog can still be dismissed when browser storage is unavailable.
    }
  }

  useEffect(() => {
    setModal("")
  }, [session])

  const [notice, setNotice] = useState("")
  const [noticeAction, setNoticeAction] = useState<{
    label: string
    onAction: () => void
  } | null>(null)

  useEffect(() => {
    if (!notice) {
      setNoticeAction(null)
      return
    }

    const timer = window.setTimeout(() => {
      setNotice("")
      setNoticeAction(null)
    }, 3500)

    return () => window.clearTimeout(timer)
  }, [notice])

  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      const saved = localStorage.getItem("studyflow_sidebar_open")

      return saved !== null ? saved === "true" : true
    } catch {
      return true
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem("studyflow_sidebar_open", String(sidebarOpen))
    } catch {}
  }, [sidebarOpen])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault()

        setSidebarOpen((v) => !v)
      }
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 800px)").matches
      : false,
  )

  useEffect(() => {
    const media = window.matchMedia("(max-width: 800px)")

    const onChange = () => setIsMobile(media.matches)

    media.addEventListener("change", onChange)

    return () => media.removeEventListener("change", onChange)
  }, [])

  const revealBtnRef = useRef<HTMLButtonElement>(null)

  const mainHeadingRef = useRef<HTMLHeadingElement>(null)

  const mainRef = useRef<HTMLElement>(null)

  const firstPage = useRef(true)

  const shellMounted = !apiEnabled || !!session

  // Khi đổi kích thước qua điểm ngắt responsive, bố cục sắp lại; cho các thẻ chuyển vị trí nhẹ nhàng.

  useEffect(() => {
    const queries = [1250, 800, 480].map((w) =>
      window.matchMedia(`(max-width: ${w}px)`),
    )

    const onChange = () => {
      const cards = gsap.utils

        .toArray<HTMLElement>(".card, .assistant-shell")

        .filter((el) => el.offsetParent !== null)

      gsap.from(cards, {
        opacity: 0.4,

        y: 14,

        scale: 0.985,

        duration: 0.45,

        ease: "power2.out",

        stagger: 0.04,

        clearProps: "transform,opacity",
      })
    }

    queries.forEach((q) => q.addEventListener("change", onChange))

    return () =>
      queries.forEach((q) => q.removeEventListener("change", onChange))
  }, [])

  const firstSidebar = useRef(true)

  // Mở menu: các mục lần lượt hiện ra; đóng menu: nút mở và logo hiện lại nhẹ nhàng.

  useGSAP(
    () => {
      if (!shellMounted || isMobile) return

      if (firstSidebar.current) {
        firstSidebar.current = false

        return
      }

      // GSAP điều khiển hiệu ứng trượt cả khi hệ điều hành tắt chuyển động và CSS transition bị vô hiệu hóa.

      gsap.fromTo(
        ".app-shell",

        { "--sb-offset": sidebarOpen ? "24px" : "248px" },

        {
          "--sb-offset": sidebarOpen ? "248px" : "24px",

          duration: 0.5,

          ease: "power3.inOut",

          clearProps: "--sb-offset",
        },
      )

      gsap.fromTo(
        ".sidebar",

        { x: sidebarOpen ? -236 : 0, autoAlpha: sidebarOpen ? 0 : 1 },

        {
          x: sidebarOpen ? 0 : -236,

          autoAlpha: sidebarOpen ? 1 : 0,

          duration: 0.5,

          ease: "power3.inOut",

          clearProps: "transform,opacity,visibility",
        },
      )

      if (sidebarOpen) {
        gsap.from(".sidebar .nav-item", {
          x: -16,

          opacity: 0,

          duration: 0.4,

          ease: "power2.out",

          stagger: 0.05,

          delay: 0.12,

          clearProps: "transform,opacity",
        })
      } else {
        gsap.from(".sidebar-reveal-btn", {
          scale: 0.4,

          opacity: 0,

          rotate: -90,

          duration: 0.5,

          ease: "back.out(2)",

          delay: 0.15,

          clearProps: "transform,opacity",
        })

        gsap.from(".brand", {
          x: -6,

          duration: 0.45,

          ease: "power2.out",

          clearProps: "transform",
        })
      }
    },

    { dependencies: [sidebarOpen, shellMounted, isMobile] },
  )

  // Các thẻ trượt lên mỗi lần mở trang.

  useGSAP(
    () => {
      if (!shellMounted) return

      const cards = gsap.utils

        .toArray<HTMLElement>(".card, .assistant-shell")

        .filter((el) => el.offsetParent !== null)

      if (!cards.length) return

      gsap.from(cards, {
        y: 48,

        opacity: 0,

        duration: 0.5,

        ease: "power2.out",

        stagger: 0.08,

        clearProps: "transform,opacity",
      })
    },

    { scope: mainRef, dependencies: [page, shellMounted] },
  )

  useEffect(() => {
    document.documentElement.lang = "vi"
  }, [])

  useEffect(() => {
    if (!shellMounted) return

    const title =
      [...destinations, ...supportDestinations].find((d) => d.name === page)
        ?.label ?? page

    document.title = `${title} | StudyFlow AI`
  }, [page, shellMounted])

  useEffect(() => {
    if (firstPage.current) {
      firstPage.current = false

      return
    }

    if (page === "Assistant")
      document.querySelector<HTMLElement>("[data-assistant-heading]")?.focus()
    else if (page === "Team")
      document.querySelector<HTMLElement>("[data-team-heading]")?.focus()
    else mainHeadingRef.current?.focus()

    window.scrollTo({ top: 0, behavior: "instant" })
    mainRef.current?.scrollTo({ top: 0, behavior: "instant" })
  }, [page])

  const go = (p: string) => {
    if (p === "Study") setLearningEntry(null)

    setPage(p)
  }

  // After a reload the pending approval is rebuilt by the server from its reference, never from stored content.

  const restoredFor = useRef("")

  useEffect(() => {
    const userId = session?.user.id

    if (
      !apiEnabled ||
      !userId ||
      server.loading ||
      restoredFor.current === userId
    )
      return

    restoredFor.current = userId

    const pending = loadPending(userId)

    const serverConversationId = plannerConversationId(userId)

    api

      .getConversationPending(serverConversationId)

      .then(async (pendingReply) => {
        const reply =
          pendingReply?.state === "AWAITING_APPROVAL" &&
          pendingReply.action_reference
            ? await api.reviewAction(
                serverConversationId,
                pendingReply.action_reference.action_id,

                pendingReply.action_reference.action_version,
              )
            : pendingReply

        if (!reply || reply.state !== "AWAITING_APPROVAL") {
          if (pending) savePending(userId, null)

          return
        }

        const next = proposalFromReply(reply, {
          tasks: server.tasks,

          events: server.events,

          windows: server.windows,

          availability: server.availability,

          revision: server.revision,
        })

        if (next && reply.action_reference) {
          setProposal(next)

          savePending(userId, {
            conversationId: serverConversationId,

            reference: reply.action_reference,
          })
        } else if (pending) savePending(userId, null)
      })

      .catch((cause) => {
        if (cause instanceof ApiError && !cause.retryable)
          savePending(userId, null)
      })
  }, [session?.user.id, server])

  const info = pageInfo[page]

  const visibleInfo =
    page === "Study" && studyArea === "learning"
      ? {
          title: "Học tập",

          description: "Học cùng AI dựa trên tài liệu của bạn.",
        }
      : info

  const email = session?.user.email ?? ""
  const profileUserId = session?.user.id ?? "demo"
  const authDisplayName =
    typeof session?.user.user_metadata?.display_name === "string"
      ? session.user.user_metadata.display_name.trim()
      : ""
  const defaultDisplayName =
    authDisplayName ||
    (apiEnabled ? email.split("@")[0] || "Sinh viên" : "Sinh viên")

  const [profile, setProfile] = useState<UserProfile>(() =>
    loadUserProfile(profileUserId, defaultDisplayName),
  )

  const [notifOpen, setNotifOpen] = useState(false)
  const [settingsSection, setSettingsSection] =
    useState<SettingsSection>("general")
  const [sidebarDefaultOpen, setSidebarDefaultOpen] = useState(() => {
    try {
      const saved = localStorage.getItem(
        `studyflow_sidebar_default_v1:${profileUserId}`,
      )
      if (saved !== null) return saved === "true"
      const legacy = localStorage.getItem("studyflow_sidebar_open")
      return legacy !== null ? legacy === "true" : true
    } catch {
      return true
    }
  })

  useEffect(() => {
    try {
      const saved = localStorage.getItem(
        `studyflow_sidebar_default_v1:${profileUserId}`,
      )
      if (saved !== null) {
        const next = saved === "true"
        setSidebarDefaultOpen(next)
        setSidebarOpen(next)
      }
    } catch {}
  }, [profileUserId])

  const handleChangeSidebarDefault = (open: boolean) => {
    setSidebarDefaultOpen(open)
    setSidebarOpen(open)
    try {
      localStorage.setItem(
        `studyflow_sidebar_default_v1:${profileUserId}`,
        String(open),
      )
    } catch {}
  }

  const bellRef = useRef<HTMLButtonElement>(null)
  const notifPanelId = "studyflow-notification-center"
  const [plannerFocus, setPlannerFocus] = useState<{
    kind: "task"
    taskId: string
  } | { kind: "session"; eventId: string; date?: string } | null>(null)

  const notif = useNotifications({
    userId: profileUserId,
    apiTasks: apiEnabled ? server.apiTasks : undefined,
    tasks,
    events: apiEnabled ? server.events : tasks,
  })

  useEffect(() => {
    setNotifOpen(false)
  }, [profileUserId])

  const hydratedRevisionUserRef = useRef<string | null>(null)
  const prevRevisionRef = useRef<number | null>(null)
  useEffect(() => {
    if (hydratedRevisionUserRef.current !== profileUserId) {
      hydratedRevisionUserRef.current = profileUserId
      prevRevisionRef.current = null
    }
    if (apiEnabled && server.loading) return
    if (prevRevisionRef.current === null) {
      prevRevisionRef.current = revision
      return
    }
    if (revision > prevRevisionRef.current) {
      prevRevisionRef.current = revision
      notif.recordScheduleUpdate({
        title: "Đã cập nhật lịch học",
        subject: "Kế hoạch học tập đã được xác nhận",
        detail: "Xem các buổi học mới trên lịch",
      })
    } else {
      prevRevisionRef.current = revision
    }
  }, [profileUserId, revision, server.loading, notif.recordScheduleUpdate])

  const handleCloseNotif = (restoreFocus = false) => {
    setNotifOpen(false)
    if (restoreFocus) {
      requestAnimationFrame(() => bellRef.current?.focus())
    }
  }

  const handleSelectNotification = (item: AppNotification) => {
    notif.markRead(item.id)
    if (item.target.type === "task") {
      const targetId = item.target.taskId
      const exists = tasks.some((t) => t.id === targetId)
      if (!exists) {
        setNoticeAction(null)
        setNotice("Công việc không còn tồn tại.")
        setNotifOpen(false)
        return
      }
      setPlannerFocus({ kind: "task", taskId: targetId })
      go("Planner")
      setNotifOpen(false)
      return
    }
    if (item.target.type === "session") {
      const targetEventId = item.target.eventId
      const eventSource = apiEnabled ? server.events : tasks
      const exists = eventSource.some((e) => e.id === targetEventId)
      if (!exists) {
        setNoticeAction(null)
        setNotice("Buổi học không còn tồn tại trên lịch.")
        setNotifOpen(false)
        return
      }
      setPlannerFocus({
        kind: "session",
        eventId: targetEventId,
        date: item.target.date,
      })
      go("Planner")
      setNotifOpen(false)
      return
    }
    go("Planner")
    setNotifOpen(false)
  }

  const handleDismissNotification = (id: string) => {
    const undo = notif.dismiss(id)
    setNoticeAction({
      label: "Hoàn tác",
      onAction: () => {
        undo()
        setNotice("")
        setNoticeAction(null)
      },
    })
    setNotice("Đã ẩn thông báo.")
  }

  const handleClearAllNotifications = () => {
    const undo = notif.clearAll()
    setNoticeAction({
      label: "Hoàn tác",
      onAction: () => {
        undo()
        setNotice("")
        setNoticeAction(null)
      },
    })
    setNotice("Đã xóa tất cả thông báo.")
  }

  useEffect(() => {
    setProfile(loadUserProfile(profileUserId, defaultDisplayName))
  }, [profileUserId, defaultDisplayName])

  const handleSaveProfile = async (next: UserProfile): Promise<string> => {
    if (apiEnabled) {
      const err = await updateDisplayName(next.displayName)
      if (err) return err
    }
    saveUserProfile(profileUserId, next)
    setProfile(next)
    setNotice("Đã cập nhật thông tin tài khoản.")
    return ""
  }

  const conversationId = useMemo(
    () => plannerConversationId(session?.user.id ?? "demo"),

    [session?.user.id],
  )

  useEffect(() => {
    revisionAttempt.current = null

    setProposal(null)

    setLearningEntry(null)

    setRevisionScheduling(null)
  }, [session?.user.id])

  const scheduleConfirmedTask = async (
    task?: ApiTask,

    confirmedByPlanner = false,
  ) => {
    const userId = session?.user.id

    if (!apiEnabled || !userId) return

    const attempt = task
      ? revisionScheduleAttempt(revisionAttempt.current, userId, task)
      : revisionAttempt.current

    if (!attempt || attempt.running) {
      if (task && !attempt)
        setRevisionScheduling({
          taskId: task.task_id,

          status: "failed",

          message:
            "Đã quá hạn hoàn thành. Cần điều chỉnh hạn trước khi xếp lịch.",
        })

      return
    }

    revisionAttempt.current = attempt

    if ((!confirmedByPlanner && proposal) || loadPending(userId)) {
      setRevisionScheduling({
        taskId: attempt.task.task_id,

        status: "blocked",

        message:
          "Planner đang có một đề xuất chờ duyệt. Hãy xử lý đề xuất đó rồi thử lại.",
      })

      return
    }

    attempt.running = true

    setRevisionScheduling({
      taskId: attempt.task.task_id,

      status: "finding",

      message: "Đang tìm lịch học phù hợp…",
    })

    try {
      await server.reload()

      if (activeUserId.current !== attempt.userId) return

      if (!attempt.sent) {
        const currentArguments = revisionScheduleArguments(attempt.task)

        if (!currentArguments)
          throw new Error(
            "Đã quá hạn hoàn thành. Cần điều chỉnh hạn trước khi xếp lịch.",
          )

        attempt.arguments = currentArguments
      }

      attempt.sent = true

      const reply = await api.prepareStudyPlan(
        conversationId,

        attempt.arguments,

        attempt.key,
      )

      if (activeUserId.current !== attempt.userId) return

      if (reply.state === "AWAITING_APPROVAL") {
        const sourceTasks = server.tasks.some(
          (item) => item.id === attempt.task.task_id,
        )
          ? server.tasks
          : [...server.tasks, mapTask(attempt.task)]

        const next = proposalFromReply(reply, {
          tasks: sourceTasks,

          events: server.events,

          windows: server.windows,

          availability: server.availability,

          revision: server.revision,
        })

        if (!next || !reply.action_reference)
          throw new Error("Máy chủ chưa trả về đề xuất lịch có thể duyệt.")

        setProposal(next)

        savePending(userId, {
          conversationId,

          reference: reply.action_reference,
        })

        setRevisionScheduling({
          taskId: attempt.task.task_id,

          status: "pending",

          message:
            "Đã tìm được thời gian học. Xem và xác nhận lịch trong Planner.",
        })
      } else {
        attempt.key = crypto.randomUUID()

        attempt.sent = false

        setRevisionScheduling({
          taskId: attempt.task.task_id,

          status: "failed",

          message:
            reply.error?.message ??
            reply.message ??
            "Chưa tìm được khung giờ phù hợp.",
        })
      }
    } catch (cause) {
      if (cause instanceof ApiError && !cause.retryable) {
        attempt.key = crypto.randomUUID()

        attempt.sent = false
      }

      if (activeUserId.current === attempt.userId)
        setRevisionScheduling({
          taskId: attempt.task.task_id,

          status: "failed",

          message: errorText(cause),
        })
    } finally {
      attempt.running = false
    }
  }

  const handleProposalDecision = (
    decision: "APPROVE" | "REJECT",

    taskIds: string[],
  ) => {
    const taskId = revisionScheduling?.taskId
    if (!taskId || !taskIds.includes(taskId)) return

    if (decision === "APPROVE") {
      revisionAttempt.current = null

      setRevisionScheduling({
        taskId,

        status: "scheduled",

        message: "Đã xếp lịch.",
      })
    } else {
      if (revisionAttempt.current) {
        revisionAttempt.current.key = crypto.randomUUID()

        revisionAttempt.current.sent = false
      }

      setRevisionScheduling({
        taskId,

        status: "failed",

        message: "Đã từ chối đề xuất. Lịch đã xác nhận không thay đổi.",
      })
    }
  }

  if (apiEnabled && sessionLoading) return null

  if (apiEnabled && !session) return <LoginPage />

  const infoModal = infoModals[modal]

  return (
    <div
      data-page={page}
      className={`app-shell ${page === "Assistant" ? "assistant-app" : ""} ${
        sidebarOpen ? "sidebar-open" : "sidebar-collapsed"
      }`}
    >
      <a className="skip-link" href="#main-content">
        Bỏ qua đến nội dung chính
      </a>
      <header className="topbar">
        <div
          className={`brand-container ${
            !sidebarOpen ? "can-open-sidebar" : ""
          }`}
        >
          <div
            className="brand"
            onClick={() => {
              if (!sidebarOpen) setSidebarOpen(true)
            }}
          >
            <BrandLogo className="brand-logo" fetchPriority="high" />
          </div>
          {!sidebarOpen && !isMobile && (
            <button
              ref={revealBtnRef}
              type="button"
              className="button icon-button sidebar-reveal-btn"
              aria-label="Mở thanh menu"
              title="Mở menu (Ctrl+B)"
              onClick={() => setSidebarOpen(true)}
            >
              <PanelLeft aria-hidden="true" size={17} />
            </button>
          )}
        </div>
        <div className="top-actions">
          {!apiEnabled && (
            <span className="demo-mode-pill" title="Dữ liệu minh họa cục bộ">
              Chế độ Demo
            </span>
          )}
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
            title={theme === "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
          >
            {theme === "dark" ? (
              <Sun size={16} aria-hidden="true" />
            ) : (
              <Moon size={16} aria-hidden="true" />
            )}
            <span className="theme-toggle-label">
              {theme === "dark" ? "Sáng" : "Tối"}
            </span>
          </button>
          <NotificationBell
            ref={bellRef}
            unreadCount={notif.unreadCount}
            open={notifOpen}
            pulse={notif.bellPulse}
            panelId={notifPanelId}
            onToggle={() => setNotifOpen((prev) => !prev)}
          />
          <span className="top-divider" />
          <Button
            className="profile"
            aria-label={
              apiEnabled ? "Tài khoản sinh viên" : "Thông tin chế độ Demo"
            }
            onClick={() => setModal("account")}
          >
            <span className="avatar">
              {profile.avatarDataUrl ? (
                <img src={profile.avatarDataUrl} alt="" />
              ) : (
                (profile.displayName[0] ?? email[0] ?? "S").toUpperCase()
              )}
            </span>
            <span>{profile.displayName || defaultDisplayName}</span>
            <ChevronDown aria-hidden="true" size={13} />
          </Button>
        </div>
      </header>
      <aside
        className="sidebar"
        aria-hidden={!isMobile && !sidebarOpen}
        inert={!isMobile && !sidebarOpen ? true : undefined}
        tabIndex={!isMobile && !sidebarOpen ? -1 : undefined}
      >
        <div className="sidebar-top">
          <span className="sidebar-top-label">Điều hướng</span>
          <Button
            className="sidebar-collapse-btn"
            aria-label="Thu gọn thanh menu"
            title="Thu gọn menu (Ctrl+B)"
            onClick={() => {
              setSidebarOpen(false)

              requestAnimationFrame(() => revealBtnRef.current?.focus())
            }}
          >
            <PanelLeftClose aria-hidden="true" size={15} />
          </Button>
        </div>
        <nav aria-label="Điều hướng chính">
          {destinations.map((n) =>
            n.name === "Study" ? (
              <div
                key={n.name}
                className={`nav-group-study${
                  page === "Study" ? " is-active" : ""
                }`}
              >
                <Button
                  className={`nav-item ${page === n.name ? "active" : ""}`}
                  data-page={n.name}
                  aria-label={n.label}
                  aria-current={page === n.name ? "page" : undefined}
                  onClick={() => go(n.name)}
                >
                  <n.icon size={18} />
                  <span>{n.label}</span>
                  {page === n.name && <i />}
                </Button>
                <div
                  className="nav-submenu"
                  role="group"
                  aria-label="Mục con Học tập"
                >
                  <button
                    type="button"
                    className={`nav-subitem ${
                      page === "Study" && studyArea === "assessment"
                        ? "active"
                        : ""
                    }`}
                    onClick={() => {
                      setStudyArea("assessment")

                      go("Study")
                    }}
                  >
                    <BrainCircuit size={15} aria-hidden="true" />
                    <span>Đánh giá kiến thức</span>
                  </button>
                  <button
                    type="button"
                    className={`nav-subitem ${
                      page === "Study" && studyArea === "learning"
                        ? "active"
                        : ""
                    }`}
                    onClick={() => {
                      setStudyArea("learning")

                      go("Study")
                    }}
                  >
                    <Sparkles size={15} aria-hidden="true" />
                    <span>Học cùng AI</span>
                  </button>
                </div>
              </div>
            ) : (
              <Button
                key={n.name}
                className={`nav-item ${page === n.name ? "active" : ""}`}
                data-page={n.name}
                aria-label={n.label}
                aria-current={page === n.name ? "page" : undefined}
                onClick={() => go(n.name)}
              >
                <n.icon size={18} />
                <span>{n.label}</span>
                {n.name === "Planner" && proposal && (
                  <span className="nav-badge">Chờ duyệt</span>
                )}
                {page === n.name && <i />}
              </Button>
            ),
          )}
        </nav>
        <nav className="sidebar-bottom" aria-label="Trợ giúp và cài đặt">
          {supportDestinations.map((item) => (
            <Button
              key={item.name}
              className={`nav-item ${page === item.name ? "active" : ""}`}
              data-page={item.name}
              aria-label={item.label}
              aria-current={page === item.name ? "page" : undefined}
              onClick={() => go(item.name)}
            >
              <item.icon size={18} aria-hidden="true" />
              <span>{item.label}</span>
              {page === item.name && <i />}
            </Button>
          ))}
          <Button
            className="nav-item"
            aria-label="Cài đặt"
            onClick={() => {
              setSettingsSection("general")
              setModal("settings")
            }}
          >
            <Settings aria-hidden="true" size={18} />
            <span>Cài đặt</span>
          </Button>
        </nav>
      </aside>
      <main
        ref={mainRef}
        className={`main-content ${page === "Assistant" ? "home-content" : ""}`}
        id="main-content"
        tabIndex={-1}
      >
        {visibleInfo && (
          <div className="page-heading">
            <div>
              <h1 ref={mainHeadingRef} tabIndex={-1}>
                {visibleInfo.title}
              </h1>
              {visibleInfo.description && <p>{visibleInfo.description}</p>}
            </div>
          </div>
        )}
        <div className="home-layout" hidden={page !== "Assistant"}>
          <Assistant
            key={session?.user.id ?? "demo"}
            userId={session?.user.id ?? "demo"}
            onOpenPlanner={() => go("Planner")}
            onServerChange={() => void server.reload()}
          />
          <aside className="home-summary" aria-label="Tổng quan việc học">
            <HomeSummary tasks={tasks} go={go} />
          </aside>
        </div>
        {page === "Team" && (
          <Team
            onNavigateAssistant={() => go("Assistant")}
            onNavigatePlanner={() => go("Planner")}
            onNavigateStudy={(area) => {
              setStudyArea(area)
              go("Study")
            }}
          />
        )}
        {page === "Guide" && (
          <Guide
            connected={apiEnabled}
            onOpenPlanner={() => go("Planner")}
            onReplayTour={() => setShowGuideTour(true)}
            onOpenStudy={() => go("Study")}
          />
        )}
        {page === "Planner" && (
          <Planner
            windows={apiEnabled ? server.windows : []}
            tasks={tasks}
            events={apiEnabled ? server.events : tasks}
            userId={session?.user.id ?? "demo"}
            conversationId={conversationId}
            reload={server.reload}
            setTasks={setTasks}
            availability={availability}
            setAvailability={setAvailability}
            proposal={proposal}
            setProposal={setProposal}
            revision={revision}
            setRevision={setRevision}
            notify={setNotice}
            revisionScheduling={revisionScheduling}
            onRetryRevisionScheduling={
              revisionAttempt.current
                ? () => void scheduleConfirmedTask()
                : undefined
            }
            onProposalDecision={handleProposalDecision}
            onTaskConfirmed={(task) => void scheduleConfirmedTask(task, true)}
            onScheduleTask={(taskId) => {
              const task = server.apiTasks.find(
                (item) => item.task_id === taskId,
              )

              if (task) void scheduleConfirmedTask(task)
            }}
            onStartLearning={
              apiEnabled
                ? (blockId, goal) => {
                    setLearningEntry({ blockId, goal })

                    setStudyArea("learning")

                    setPage("Study")
                  }
                : undefined
            }
            focusTarget={plannerFocus}
            onFocusConsumed={() => setPlannerFocus(null)}
          />
        )}
        <div
          hidden={page !== "Study"}
          className={page === "Study" ? "study-page-wrapper" : ""}
        >
          <Study
            notify={setNotice}
            userId={session?.user.id ?? "demo"}
            area={studyArea}
            plannerBlockId={learningEntry?.blockId ?? null}
            plannerGoal={learningEntry?.goal ?? ""}
            revisionScheduling={revisionScheduling}
            onRevisionTaskConfirmed={(task) => void scheduleConfirmedTask(task)}
            onOpenPlanner={() => go("Planner")}
            onRetryScheduling={
              revisionAttempt.current
                ? () => void scheduleConfirmedTask()
                : undefined
            }
            onAreaChange={setStudyArea}
          />
        </div>
        <footer className="app-footer" aria-label="Thông tin phiên bản và bản quyền">
          <span>
            <strong>StudyFlow AI</strong> · Phiên bản <strong>v1.0.0</strong>
          </span>
          <span className="app-footer-sep" aria-hidden="true">·</span>
          <span>Phát triển bởi Nhóm 3 - FIT@HCMUS</span>
          <span className="app-footer-sep" aria-hidden="true">·</span>
          <span>© 2026 StudyFlow AI. All rights reserved.</span>
        </footer>
      </main>
      {showGuideTour && (
        <GuideTour
          connected={apiEnabled}
          destination={page === "Study" ? studyArea : page}
          onNavigate={(destination) => {
            if (destination === "assessment" || destination === "learning") {
              setStudyArea(destination)
              go("Study")
            } else {
              go(destination)
            }
          }}
          onClose={dismissGuideTour}
        />
      )}
      {modal === "account" && (
        <AccountModal
          apiEnabled={apiEnabled}
          email={email}
          profile={profile}
          onSave={handleSaveProfile}
          onSignOut={() => {
            setModal("")

            void signOut()
          }}
          onClose={() => setModal("")}
        />
      )}
      {modal === "settings" && (
        <SettingsModal
          initialSection={settingsSection}
          apiEnabled={apiEnabled}
          conversationId={conversationId}
          revision={revision}
          schedulingPolicy={apiEnabled ? server.schedulingPolicy : undefined}
          sidebarDefaultOpen={sidebarDefaultOpen}
          onChangeSidebarDefault={handleChangeSidebarDefault}
          notificationPrefs={notif.preferences}
          onUpdateNotificationPrefs={notif.updatePreferences}
          onReloadServer={server.reload}
          onClose={() => setModal("")}
        />
      )}
      {infoModal && modal !== "account" && modal !== "settings" && (
        <Modal title={infoModal.title} close={() => setModal("")}>
          <p>{infoModal.text}</p>
          <Button className="secondary" onClick={() => setModal("")}>
            Đã hiểu
          </Button>
        </Modal>
      )}
      <NotificationCenter
        open={notifOpen}
        panelId={notifPanelId}
        anchorRef={bellRef}
        notifications={notif.notifications}
        unreadCount={notif.unreadCount}
        nowMs={notif.nowMs}
        notificationsEnabled={notif.preferences.enabled}
        hasClearable={notif.hasClearable}
        loading={apiEnabled ? server.loading : false}
        error={apiEnabled ? server.error : ""}
        onRetry={apiEnabled ? () => void server.reload() : undefined}
        onClose={handleCloseNotif}
        onSelect={handleSelectNotification}
        onToggleRead={notif.toggleRead}
        onMarkAllRead={notif.markAllRead}
        onClearAll={handleClearAllNotifications}
        onOpenSettings={() => {
          setNotifOpen(false)
          setSettingsSection("notifications")
          setModal("settings")
        }}
        onSnooze={notif.snooze}
        onDismiss={handleDismissNotification}
      />
      {notice && (
        <div className="toast">
          <span role="status">{notice}</span>
          {noticeAction && (
            <button
              type="button"
              className="toast-undo-btn"
              onClick={noticeAction.onAction}
            >
              {noticeAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
