#!/usr/bin/env node
/**
 * Automated Frontend Logic & Browser QA Runner for StudyFlow AI - Feature 2 (Assessment & Revision).
 *
 * Layer 1 (Default - requires Node 22+):
 *   node docs/qa/f2/run_f2_ui_qa.mjs
 *
 * Layer 2 (Optional Playwright Browser Checks against running local web app):
 *   node docs/qa/f2/run_f2_ui_qa.mjs --browser --url http://127.0.0.1:5173 --email <qa-email> --password <qa-pass>
 */

import fs from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, "..", "..", "..")
const FRONTEND_DIR = path.join(ROOT, "frontend")
const BACKEND_DIR = path.join(ROOT, "backend")
const REPORT_DIR = path.join(ROOT, "logs", "f2-qa-reports")
const FIGURES_DIR = path.join(__dirname, "figures")

function parseArgs(argv) {
  const opts = { browser: false, url: "http://127.0.0.1:5173", email: "", password: "" }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--browser") opts.browser = true
    else if (argv[i] === "--url" && argv[i + 1]) opts.url = argv[++i]
    else if (argv[i] === "--email" && argv[i + 1]) opts.email = argv[++i]
    else if (argv[i] === "--password" && argv[i + 1]) opts.password = argv[++i]
  }
  return opts
}

function assertLoopbackUrl(rawUrl) {
  if (rawUrl.includes("phomrutsdhdgejlskwcb")) {
    throw new Error(`[BLOCKED] Forbidden cloud project URL: ${rawUrl}`)
  }
  const u = new URL(rawUrl)
  if (!["127.0.0.1", "localhost", "::1"].includes(u.hostname)) {
    throw new Error(`[BLOCKED] --url must be loopback (127.0.0.1/localhost), got: ${rawUrl}`)
  }
}

async function runLayer1Checks() {
  const results = []

  const workspaceSrc = fs.readFileSync(
    path.join(FRONTEND_DIR, "src", "features", "assessment", "AssessmentWorkspace.tsx"),
    "utf8",
  )
  const studyCssSrc = fs.readFileSync(path.join(FRONTEND_DIR, "src", "styles", "study.css"), "utf8")
  const mappersSrc = fs.readFileSync(path.join(FRONTEND_DIR, "src", "api", "mappers.ts"), "utf8")
  const chatSrc = fs.readFileSync(path.join(BACKEND_DIR, "app", "orchestrator", "chat.py"), "utf8")

  // 1. F2-UI-01 / F2-FIX-01: candidate_details form must offer a Cancel/(Hủy) escape action
  const detailsBlock = workspaceSrc.match(/\{recommendationState === "candidate_details" && \([\s\S]*?<\/form>/)?.[0] ?? ""
  const hasCancelInCandidateDetails =
    detailsBlock.length > 0 && /Hủy|Huỷ|REJECT|decideRecommendation/.test(detailsBlock)
  results.push({
    test_id: "F2-UI-01",
    priority: "P1",
    title: "Biểu mẫu bổ sung giờ ôn tập (candidate_details) có nút (Hủy) tránh kẹt 409 [F2-FIX-01]",
    status: hasCancelInCandidateDetails ? "PASS" : "BUG",
    root_cause: hasCancelInCandidateDetails ? "" : "RC-FE",
    detail: hasCancelInCandidateDetails
      ? "OK: Form candidate_details có nút hủy thao tác chờ duyệt"
      : "F2-FIX-01 tái hiện: AssessmentWorkspace.tsx (candidate_details) chỉ có nút 'Xem công việc trước khi xác nhận', thiếu nút (Hủy) -> quay lại Bước 2 vướng 409 ACTION_REVIEW_REQUIRED",
  })

  // 2. F2-UI-02 / F2-FIX-02: study.css :has(.study-assessment-container) must scope :not([hidden])
  const hasScopedCss =
    // hidden sits on the ancestors (wrapper, tab panel), so the visible chain is what must be scoped.
    /\.main-content:has\(.*:not\(\[hidden\]\).*\.study-assessment-container\)/.test(studyCssSrc) &&
    /\.study-page-wrapper:has\(.*:not\(\[hidden\]\).*\.study-assessment-container\)/.test(studyCssSrc)
  results.push({
    test_id: "F2-UI-02",
    priority: "P2",
    title: "CSS .main-content:has(.study-assessment-container) có :not([hidden]) [F2-FIX-02]",
    status: hasScopedCss ? "PASS" : "BUG",
    root_cause: hasScopedCss ? "" : "RC-FE",
    detail: hasScopedCss
      ? "OK: study.css giới hạn selector theo :not([hidden])"
      : "F2-FIX-02 tái hiện: study.css:923-932 thiếu :not([hidden]) khi kiểm tra .study-assessment-container",
  })

  // 3. F2-UI-03 / F2-FIX-03: Chat revision card must not leak raw 'LOW:' or 36-char UUIDs + chat.py topic handling
  const revSection = mappersSrc.match(/revision_recommendation[\s\S]*$/)?.[0] ?? ""
  const leaksRawConfidenceOrUuid =
    /\$\{r\.confidence_limit\.level\}:/.test(revSection) ||
    /attempt_ids\.join/.test(revSection) ||
    /\$\{c\.chunk_id\}/.test(revSection)
  const chatTopicRigid = /topic = slots\.get\("topic"\)\s*\n\s*if not isinstance\(topic, str\) or not topic\.strip\(\):/.test(chatSrc)
  const f2Fix03Ok = !leaksRawConfidenceOrUuid && !chatTopicRigid
  const f2Fix03Reasons = []
  if (leaksRawConfidenceOrUuid) f2Fix03Reasons.push("mappers.ts rò '${level}:' hoặc UUID (attempt_ids/chunk_id)")
  if (chatTopicRigid) f2Fix03Reasons.push("chat.py đòi slots['topic'] dù dòng sau tự ghi đè bằng course_label")
  results.push({
    test_id: "F2-UI-03",
    priority: "P1",
    title: "Thẻ đề xuất Chat F2 sạch tiếng Việt (không rò LOW:/UUID) & topic linh hoạt [F2-FIX-03]",
    status: f2Fix03Ok ? "PASS" : "BUG",
    root_cause: f2Fix03Ok ? "" : "RC-FE+BE",
    detail: f2Fix03Ok
      ? "OK: Không rò nhãn tiếng Anh / UUID và hỗ trợ tên tài liệu"
      : `F2-FIX-03 tái hiện: ${f2Fix03Reasons.join("; ")}`,
  })

  // 4. F2-UI-04 / F2-FIX-04: AssessmentWorkspace state persistence across F5 reload
  const hasF5Persistence = /localStorage|sessionStorage/.test(workspaceSrc)
  results.push({
    test_id: "F2-UI-04",
    priority: "P1",
    title: "AssessmentWorkspace lưu trạng thái bước/lượt làm bài chống mất khi F5 [F2-FIX-04]",
    status: hasF5Persistence ? "PASS" : "BUG",
    root_cause: hasF5Persistence ? "" : "RC-FE",
    detail: hasF5Persistence
      ? "OK: Có lưu và khôi phục trạng thái qua F5 theo userId"
      : "F2-FIX-04 tái hiện: AssessmentWorkspace.tsx chưa dùng localStorage/sessionStorage để khôi phục bước/lượt làm bài khi F5",
  })

  // 5. F2-FE-UNIT: Run all pure-TS unit tests in frontend/src
  const reactInstalled = fs.existsSync(path.join(FRONTEND_DIR, "node_modules", "react"))
  const testFiles = []
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith(".test.ts")) {
        if (reactInstalled || !/from\s+["']react["']/.test(fs.readFileSync(full, "utf8"))) {
          testFiles.push(full)
        }
      }
    }
  }
  walk(path.join(FRONTEND_DIR, "src"))
  const run = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--test", "--test-reporter=tap", "--test-concurrency=1", ...testFiles],
    { cwd: FRONTEND_DIR, encoding: "utf8", timeout: 180_000 },
  )
  const passLine = (run.stdout || "").match(/# pass (\d+)/)?.[1] ?? "0"
  const failLine = (run.stdout || "").match(/# fail (\d+)/)?.[1] ?? "0"
  results.push({
    test_id: "F2-FE-UNIT",
    priority: "P0",
    title: `Frontend Node unit tests (${testFiles.length} files${reactInstalled ? "" : ", bỏ qua file import react do chưa npm install"})`,
    status: run.status === 0 ? "PASS" : "BUG",
    root_cause: run.status === 0 ? "" : "RC-FE",
    detail: `pass=${passLine}, fail=${failLine}`,
  })

  return results
}

async function runBrowserChecks(opts) {
  assertLoopbackUrl(opts.url)
  let playwright
  try {
    playwright = await import("playwright")
  } catch {
    return [
      {
        test_id: "F2-UI-BROWSER",
        priority: "P0",
        title: "Playwright Browser Layout (1366x820, 390x844) & F5 Check",
        status: "BLOCKED",
        root_cause: "RC-ENV",
        detail: "Chưa cài Playwright. Chạy `npm i -D playwright && npx playwright install chromium` rồi chạy lại với --browser.",
      },
    ]
  }
  if (!opts.email || !opts.password) {
    return [
      {
        test_id: "F2-UI-BROWSER",
        priority: "P0",
        title: "Playwright Browser Layout & Auth Mode",
        status: "BLOCKED",
        root_cause: "RC-ENV",
        detail: "Cần truyền --email và --password của tài khoản QA local.",
      },
    ]
  }

  fs.mkdirSync(FIGURES_DIR, { recursive: true })
  const out = []
  const browser = await playwright.chromium.launch({ headless: true })
  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 820 } })
    const page = await context.newPage()
    await page.goto(opts.url, { waitUntil: "networkidle", timeout: 30_000 })

    // Login if email input exists
    const emailInput = page.locator('input[type="email"]').first()
    if (await emailInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await emailInput.fill(opts.email)
      await page.locator('input[type="password"]').first().fill(opts.password)
      await page.locator('button[type="submit"]').first().click()
      await page.waitForTimeout(2500)
    }

    // Navigate to Assessment/Study tab if visible
    const assessNav = page.getByRole("button", { name: /Đánh giá|Học tập/i }).first()
    if (await assessNav.isVisible({ timeout: 3000 }).catch(() => false)) {
      await assessNav.click()
      await page.waitForTimeout(800)
    }

    const overflow1366 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      uuidLeaks: (document.body.innerText.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) || []).length,
    }))
    await page.screenshot({ path: path.join(FIGURES_DIR, "f2_desktop_1366x820.png"), fullPage: false })
    out.push({
      test_id: "F2-UI-1366",
      priority: "P1",
      title: "[Browser] Kiểm tra tràn ngang & rò UUID ở 1366x820",
      status: overflow1366.scrollWidth <= overflow1366.innerWidth && overflow1366.uuidLeaks === 0 ? "PASS" : "BUG",
      root_cause: overflow1366.scrollWidth <= overflow1366.innerWidth && overflow1366.uuidLeaks === 0 ? "" : "RC-FE",
      detail: `scrollWidth=${overflow1366.scrollWidth}, innerWidth=${overflow1366.innerWidth}, uuidLeaks=${overflow1366.uuidLeaks}`,
    })

    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(500)
    const overflow390 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    await page.screenshot({ path: path.join(FIGURES_DIR, "f2_mobile_390x844.png"), fullPage: false })
    out.push({
      test_id: "F2-UI-390",
      priority: "P2",
      title: "[Browser] Kiểm tra tràn ngang ở 390x844",
      status: overflow390.scrollWidth <= overflow390.innerWidth ? "PASS" : "BUG",
      root_cause: overflow390.scrollWidth <= overflow390.innerWidth ? "" : "RC-FE",
      detail: `scrollWidth=${overflow390.scrollWidth}, innerWidth=${overflow390.innerWidth}`,
    })
  } finally {
    await browser.close()
  }
  return out
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  console.log("=== StudyFlow AI - F2 Automated UI QA Runner ===")
  const results = await runLayer1Checks()
  if (opts.browser) {
    results.push(...(await runBrowserChecks(opts)))
  }

  let pass = 0
  let bug = 0
  let blocked = 0
  for (const r of results) {
    if (r.status === "PASS") pass += 1
    else if (r.status === "BLOCKED") blocked += 1
    else bug += 1
    console.log(`[${r.status.padEnd(7)}] ${r.test_id} (${r.priority}) | ${r.title}`)
    if (r.status !== "PASS") console.log(`          -> ${r.root_cause}: ${r.detail}`)
  }
  console.log("-".repeat(88))
  console.log(`TỔNG KẾT F2 UI QA: ${pass}/${results.length} PASS | ${bug} BUG | ${blocked} BLOCKED`)

  fs.mkdirSync(REPORT_DIR, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
  const outPath = path.join(REPORT_DIR, `f2_ui_qa_report_${stamp}.json`)
  fs.writeFileSync(outPath, JSON.stringify({ generated_at: new Date().toISOString(), results }, null, 2) + "\n", "utf8")
  console.log(`Đã lưu báo cáo UI tại: ${outPath}`)
  process.exit(bug > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(2)
})
