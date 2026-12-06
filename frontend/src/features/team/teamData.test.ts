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

test("preserves required role labels and Minh Khang responsibilities", () => {
  const huong = TEAM_MEMBERS.find((m) => m.id === "nguyen-ngoc-thanh-huong")
  const khoi = TEAM_MEMBERS.find((m) => m.id === "pham-hung-khoi")
  assert.equal(huong?.role, "Full-stack Developer")
  assert.equal(khoi?.role, "Full-stack Developer")

  const khang = TEAM_MEMBERS.find((m) => m.id === "nguyen-tran-minh-khang")
  assert.ok(khang)
  assert.match(khang.role, /QA Engineer/)
  assert.match(khang.bio, /thông báo/i)
  assert.match(khang.bio, /cài đặt/i)
  assert.match(khang.bio, /kiểm thử/i)
  assert.ok(khang.skills.includes("Notifications"))
  assert.ok(khang.skills.includes("Settings"))
  assert.ok(khang.skills.includes("Quality Assurance"))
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
