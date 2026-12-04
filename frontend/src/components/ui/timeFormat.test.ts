import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { formatTimeTyping, normalizeTimeInput } from "./timeFormat.ts"

describe("normalizeTimeInput", () => {
  it("normalizes valid 24-hour times to HH:mm", () => {
    assert.equal(normalizeTimeInput("08:30"), "08:30")
    assert.equal(normalizeTimeInput("8:05"), "08:05")
    assert.equal(normalizeTimeInput("00:00"), "00:00")
    assert.equal(normalizeTimeInput("23:59"), "23:59")
    assert.equal(normalizeTimeInput(" 9h15 "), "09:15")
  })

  it("rejects out-of-range or malformed times", () => {
    assert.equal(normalizeTimeInput(""), null)
    assert.equal(normalizeTimeInput("24:00"), null)
    assert.equal(normalizeTimeInput("12:60"), null)
    assert.equal(normalizeTimeInput("08:3"), null)
    assert.equal(normalizeTimeInput("abc"), null)
  })
})

describe("formatTimeTyping", () => {
  it("auto-inserts colon while typing 24-hour digits", () => {
    assert.equal(formatTimeTyping("0", ""), "0")
    assert.equal(formatTimeTyping("08", "0"), "08:")
    assert.equal(formatTimeTyping("083", "08:"), "08:3")
    assert.equal(formatTimeTyping("0830", "08:3"), "08:30")
  })

  it("pads a single-digit hour typed with a separator", () => {
    assert.equal(formatTimeTyping("9:", "9"), "09:")
    assert.equal(formatTimeTyping("09:3", "09:"), "09:3")
    assert.equal(formatTimeTyping("09:30", "09:3"), "09:30")
  })

  it("allows natural backspace across colon", () => {
    assert.equal(formatTimeTyping("08", "08:"), "08")
    assert.equal(formatTimeTyping("083", "08:30"), "08:3")
  })
})
