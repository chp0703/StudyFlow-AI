import assert from "node:assert/strict"
import test from "node:test"
import {
  BRAND_NUMBERS,
  PROJECT_TECHNOLOGIES,
  TEAM_MEMBERS,
} from "./teamData.ts"
import { parseSavedPage } from "./teamNavigation.ts"

test("contains exactly six unique team members in approved order", () => {
  assert.equal(TEAM_MEMBERS.length, 6)
  const ids = new Set(TEAM_MEMBERS.map((m) => m.id))
  assert.equal(ids.size, 6)

  assert.deepEqual(
    TEAM_MEMBERS.map((m) => m.name),
    [
      "Châu Hòa Phát",
      "Nguyễn Trần Minh Khang",
      "Huỳnh Nguyễn Thế Hiển",
      "Nguyễn Ngọc Thanh Hương",
      "Phạm Hùng Khôi",
      "Đặng Minh Hùng",
    ],
  )
})

test("preserves required role labels and QA responsibilities", () => {
  const phat = TEAM_MEMBERS.find((m) => m.id === "chau-hoa-phat")
  const khang = TEAM_MEMBERS.find((m) => m.id === "nguyen-tran-minh-khang")
  const hien = TEAM_MEMBERS.find((m) => m.id === "huynh-nguyen-the-hien")
  const huong = TEAM_MEMBERS.find((m) => m.id === "nguyen-ngoc-thanh-huong")
  const khoi = TEAM_MEMBERS.find((m) => m.id === "pham-hung-khoi")
  const hung = TEAM_MEMBERS.find((m) => m.id === "dang-minh-hung")

  assert.ok(phat)
  assert.match(phat.role, /QA Lead/)
  assert.match(phat.bio, /workflow QA/i)
  assert.ok(phat.skills.includes("QA Workflow"))

  assert.equal(khoi?.role, "Full-stack Developer")

  for (const qaMember of [khang, hien, huong, hung]) {
    assert.ok(qaMember)
    assert.match(qaMember.role, /Manual QA/)
    assert.ok(qaMember.skills.includes("Manual QA"))
  }

  assert.ok(khang)
  assert.match(khang.bio, /thông báo/i)
  assert.match(khang.bio, /cài đặt/i)
  assert.match(khang.bio, /kiểm thử/i)
  assert.ok(khang.skills.includes("Notifications"))
  assert.ok(khang.skills.includes("Settings"))
})

test("all members have valid GitHub URLs and optional portrait paths", () => {
  for (const member of TEAM_MEMBERS) {
    assert.match(member.githubUrl, /^https:\/\/github\.com\/[A-Za-z0-9-]+$/)
    assert.ok(member.portraitPath?.startsWith("/team/"))
    assert.ok(member.portraitPath?.endsWith(".webp"))
  }
})

test("brand numbers and technology list remain factual", () => {
  assert.deepEqual(
    BRAND_NUMBERS.map((n) => n.value),
    ["06", "03", "01"],
  )
  assert.ok(PROJECT_TECHNOLOGIES.includes("React"))
  assert.ok(PROJECT_TECHNOLOGIES.includes("GSAP"))
  assert.ok(PROJECT_TECHNOLOGIES.includes("FastAPI"))
})

test("parseSavedPage restores Team and falls back safely", () => {
  assert.equal(parseSavedPage("Team"), "Team")
  assert.equal(parseSavedPage("Planner"), "Planner")
  assert.equal(parseSavedPage("Study"), "Study")
  assert.equal(parseSavedPage("Unknown"), "Assistant")
  assert.equal(parseSavedPage(null), "Assistant")
})

import { resolveMemberPortrait } from "./teamPortraits.ts"

test("resolveMemberPortrait activates only when asset exists in manifest", () => {
  const manifest = {
    "/public/team/chau-hoa-phat.webp": "/team/chau-hoa-phat.webp",
  }
  assert.equal(
    resolveMemberPortrait("chau-hoa-phat", manifest),
    "/team/chau-hoa-phat.webp",
  )
  assert.equal(resolveMemberPortrait("nguyen-tran-minh-khang", manifest), null)
})
