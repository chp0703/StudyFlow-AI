#!/usr/bin/env node
/**
 * Automated Frontend Logic & Browser QA Runner for StudyFlow AI - Feature 3 (Daily AI Learning).
 *
 * Layer 1 (Default - requires Node 22+):
 *   node docs/qa/f3/run_f3_ui_qa.mjs
 *
 * Layer 2 (Optional Playwright Browser Checks against running local web app):
 *   node docs/qa/f3/run_f3_ui_qa.mjs --browser --url http://127.0.0.1:5173 --email <qa-email> --password <qa-pass>
 */

import fs from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, "..", "..", "..")
const FRONTEND_DIR = path.join(ROOT, "frontend")
const BACKEND_DIR = path.join(ROOT, "backend")
const REPORT_DIR = path.join(ROOT, "logs", "f3-qa-reports")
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

  const learningApiSrc = fs.readFileSync(
    path.join(FRONTEND_DIR, "src", "features", "learning", "learningApi.ts"),
    "utf8",
  )
  const materialsCardSrc = fs.readFileSync(
    path.join(FRONTEND_DIR, "src", "features", "learning", "MaterialsCard.tsx"),
    "utf8",
  )
  const learningSessionSrc = fs.readFileSync(
    path.join(FRONTEND_DIR, "src", "features", "learning", "LearningSession.tsx"),
    "utf8",
  )
  const endpointsSrc = fs.readFileSync(path.join(FRONTEND_DIR, "src", "api", "endpoints.ts"), "utf8")
  const answerPySrc = fs.readFileSync(path.join(BACKEND_DIR, "app", "learning", "answer.py"), "utf8")

  // 1. F3-UI-01 / F3-FIX-01: learningError() must NOT let `error instanceof Error` shadow ApiError into raw English messages
  const errFnBlock = learningApiSrc.match(/export function learningError\([\s\S]*?\n\}/)?.[0] ?? ""
  const skipsErrorTextForApiError = /error instanceof Error \? error\.message : errorText\(error\)/.test(errFnBlock)
  results.push({
    test_id: "F3-UI-01",
    priority: "P1",
    title: "learningError() dịch lỗi API sang tiếng Việt thay vì lộ error.message tiếng Anh [F3-FIX-01]",
    status: !skipsErrorTextForApiError ? "PASS" : "BUG",
    root_cause: !skipsErrorTextForApiError ? "" : "RC-FE",
    detail: !skipsErrorTextForApiError
      ? "OK: ApiError đi qua errorText() tiếng Việt"
      : "F3-FIX-01 tái hiện: learningApi.ts:85 dùng `error instanceof Error ? error.message : errorText(error)` nên ApiError (quota/indexing/block) lộ nguyên văn tiếng Anh",
  })

  // 2. F3-UI-02 / F3-FIX-02: MaterialsCard delete Modal must surface error inside the modal on 409 MATERIAL_IN_USE
  const deleteModalBlock = materialsCardSrc.match(/deleteTarget && \([\s\S]*?<\/Modal>/)?.[0] ?? ""
  const showsErrorInModal = deleteModalBlock.length > 0 && /deleteError|role="alert"|learning-modal-error/.test(deleteModalBlock)
  results.push({
    test_id: "F3-UI-02",
    priority: "P1",
    title: "Modal 'Xoá tài liệu?' hiển thị rõ lỗi 409 MATERIAL_IN_USE bên trong hộp thoại [F3-FIX-02]",
    status: showsErrorInModal ? "PASS" : "BUG",
    root_cause: showsErrorInModal ? "" : "RC-FE",
    detail: showsErrorInModal
      ? "OK: Lỗi xoá hiển thị ngay trong Modal"
      : "F3-FIX-02 tái hiện: MaterialsCard.tsx:349-374 không render lỗi bên trong <Modal title=\"Xoá tài liệu?\"> nên lỗi 409 bị che khuất",
  })

  // 3. F3-UI-03 / F3-FIX-03 + F3-FIX-04: F5 recovery on HINT reset after new ASK & SUMMARY_PENDING restoration
  const recoveryEffect = learningSessionSrc.match(/getLearningSession\(recovered\)[\s\S]*?\.catch/)?.[0] ?? ""
  const scansHintBlindly =
    /\[\.\.\.data\.turns\]\s*\n?\s*\.reverse\(\)\s*\n?\s*\.find\(\(turn\) => turn\.role === "ASSISTANT" && turn\.kind === "HINT"\)/.test(
      recoveryEffect,
    )
  const handlesSummaryPendingOnReload =
    /SUMMARY_PENDING/.test(recoveryEffect) ||
    (/SUMMARY_PENDING/.test(learningSessionSrc) && !/!active -> "Phiên học đã kết thúc\."/.test(learningSessionSrc))
  const f3Fix0304Ok = !scansHintBlindly && /SUMMARY_PENDING/.test(learningSessionSrc)
  const f3Ui03Issues = []
  if (scansHintBlindly) f3Ui03Issues.push("F3-FIX-03: quét last HINT bỏ qua lượt ASK mới hơn sau F5")
  if (!/SUMMARY_PENDING/.test(learningSessionSrc)) {
    f3Ui03Issues.push("F3-FIX-04: không xử lý SUMMARY_PENDING khi F5 (rơi về 'Phiên học đã kết thúc.')")
  }
  results.push({
    test_id: "F3-UI-03",
    priority: "P0",
    title: "Khôi phục sau F5 đúng bộ đếm Gợi ý theo câu mới & không mất SUMMARY_PENDING [F3-FIX-03, F3-FIX-04]",
    status: f3Fix0304Ok ? "PASS" : "BUG",
    root_cause: f3Fix0304Ok ? "" : "RC-FE",
    detail: f3Fix0304Ok ? "OK: Phục hồi gợi ý và trạng thái tóm tắt chuẩn" : f3Ui03Issues.join("; "),
  })

  // 4. F3-UI-04 / F3-FIX-05: uploadLearningMaterial retry: false + DeepSeekLearningModel thinking disabled & finish_reason
  const uploadMatch = endpointsSrc.match(/uploadLearningMaterial\s*:[\s\S]*?(?=\n\s+listLearningMaterials)/)
  const uploadHasNoRetry = uploadMatch ? /retry\s*:\s*false/.test(uploadMatch[0]) : false
  const deepSeekLearningBlock = answerPySrc.match(/class DeepSeekLearningModel[\s\S]*$/)?.[0] ?? ""
  const hasThinkingDisabled = /"thinking"\s*:\s*\{\s*"type"\s*:\s*"disabled"\s*\}/.test(deepSeekLearningBlock)
  const checksFinishReason = /finish_reason/.test(deepSeekLearningBlock)
  const f3Fix05Ok = uploadHasNoRetry && hasThinkingDisabled && checksFinishReason
  const f3Fix05Issues = []
  if (!uploadHasNoRetry) f3Fix05Issues.push("endpoints.ts uploadLearningMaterial thiếu retry: false")
  if (!hasThinkingDisabled) f3Fix05Issues.push("answer.py DeepSeekLearningModel thiếu thinking: disabled")
  if (!checksFinishReason) f3Fix05Issues.push("answer.py DeepSeekLearningModel chưa kiểm finish_reason != stop")
  results.push({
    test_id: "F3-UI-04",
    priority: "P1",
    title: "Upload F3 tắt auto-retry trên 503 & DeepSeekLearningModel cấu hình chuẩn [F3-FIX-05]",
    status: f3Fix05Ok ? "PASS" : "BUG",
    root_cause: f3Fix05Ok ? "" : "RC-FE+BE",
    detail: f3Fix05Ok ? "OK: Upload retry:false + adapter LLM chuẩn" : `F3-FIX-05 tái hiện: ${f3Fix05Issues.join("; ")}`,
  })

  // 5. F3-FE-UNIT: Run pure-TS unit tests in frontend/src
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
    test_id: "F3-FE-UNIT",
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
        test_id: "F3-UI-BROWSER",
        priority: "P0",
        title: "Playwright Browser Layout (1366x820, 390x844) & F5 Recovery Check",
        status: "BLOCKED",
        root_cause: "RC-ENV",
        detail: "Chưa cài Playwright. Chạy `npm i -D playwright && npx playwright install chromium` rồi chạy lại với --browser.",
      },
    ]
  }
  if (!opts.email || !opts.password) {
    return [
      {
        test_id: "F3-UI-BROWSER",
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

    const emailInput = page.locator('input[type="email"]').first()
    if (await emailInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await emailInput.fill(opts.email)
      await page.locator('input[type="password"]').first().fill(opts.password)
      await page.locator('button[type="submit"]').first().click()
      await page.waitForTimeout(2500)
    }

    const studyNav = page.getByRole("button", { name: /Học tập|Daily/i }).first()
    if (await studyNav.isVisible({ timeout: 3000 }).catch(() => false)) {
      await studyNav.click()
      await page.waitForTimeout(800)
    }

    const stats1366 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      englishLeak: /quota reached|still indexing|block not found/i.test(document.body.innerText),
    }))
    await page.screenshot({ path: path.join(FIGURES_DIR, "f3_desktop_1366x820.png"), fullPage: false })
    out.push({
      test_id: "F3-UI-1366",
      priority: "P1",
      title: "[Browser] Kiểm tra tràn ngang & rò tiếng Anh ở 1366x820",
      status: stats1366.scrollWidth <= stats1366.innerWidth && !stats1366.englishLeak ? "PASS" : "BUG",
      root_cause: stats1366.scrollWidth <= stats1366.innerWidth && !stats1366.englishLeak ? "" : "RC-FE",
      detail: `scrollWidth=${stats1366.scrollWidth}, innerWidth=${stats1366.innerWidth}, englishLeak=${stats1366.englishLeak}`,
    })

    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(500)
    const stats390 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    await page.screenshot({ path: path.join(FIGURES_DIR, "f3_mobile_390x844.png"), fullPage: false })
    out.push({
      test_id: "F3-UI-390",
      priority: "P2",
      title: "[Browser] Kiểm tra tràn ngang ở 390x844",
      status: stats390.scrollWidth <= stats390.innerWidth ? "PASS" : "BUG",
      root_cause: stats390.scrollWidth <= stats390.innerWidth ? "" : "RC-FE",
      detail: `scrollWidth=${stats390.scrollWidth}, innerWidth=${stats390.innerWidth}`,
    })
  } finally {
    await browser.close()
  }
  return out
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  console.log("=== StudyFlow AI - F3 Automated UI QA Runner ===")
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
  console.log(`TỔNG KẾT F3 UI QA: ${pass}/${results.length} PASS | ${bug} BUG | ${blocked} BLOCKED`)

  fs.mkdirSync(REPORT_DIR, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
  const outPath = path.join(REPORT_DIR, `f3_ui_qa_report_${stamp}.json`)
  fs.writeFileSync(outPath, JSON.stringify({ generated_at: new Date().toISOString(), results }, null, 2) + "\n", "utf8")
  console.log(`Đã lưu báo cáo UI tại: ${outPath}`)
  process.exit(bug > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(2)
})
