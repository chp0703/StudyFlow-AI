import assert from "node:assert/strict"
import test from "node:test"

import {
  displayToIsoDate,
  formatDateTyping,
  isoToDisplayDate,
} from "./dateFormat.ts"

test("isoToDisplayDate formats YYYY-MM-DD as dd/mm/yyyy", () => {
  assert.equal(isoToDisplayDate("2026-12-03"), "03/12/2026")
  assert.equal(isoToDisplayDate("2026-01-09"), "09/01/2026")
  assert.equal(isoToDisplayDate(""), "")
  assert.equal(isoToDisplayDate("invalid"), "")
})

test("displayToIsoDate parses dd/mm/yyyy and validates calendar dates", () => {
  assert.equal(displayToIsoDate("03/12/2026"), "2026-12-03")
  assert.equal(displayToIsoDate("3/12/2026"), "2026-12-03")
  assert.equal(displayToIsoDate("29/02/2024"), "2024-02-29")
  assert.equal(displayToIsoDate("29/02/2026"), null)
  assert.equal(displayToIsoDate("31/04/2026"), null)
  assert.equal(displayToIsoDate("03/12/26"), null)
  assert.equal(displayToIsoDate(""), null)
})

test("formatDateTyping auto-formats digits as dd/mm/yyyy", () => {
  assert.equal(formatDateTyping("03", "0"), "03")
  assert.equal(formatDateTyping("031", "03"), "03/1")
  assert.equal(formatDateTyping("03122026", ""), "03/12/2026")
  assert.equal(formatDateTyping("2026-12-03", ""), "03/12/2026")
  // Backspacing preserves user deletion without fighting slashes
  assert.equal(formatDateTyping("03/1", "03/12"), "03/1")
})
