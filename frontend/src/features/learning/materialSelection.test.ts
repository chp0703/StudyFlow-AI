import assert from "node:assert/strict"
import test from "node:test"
import { syncedSelection } from "./materialSelection.ts"

const materials = [
  { material_id: "a", status: "READY" },
  { material_id: "b", status: "READY" },
  { material_id: "c", status: "INDEXING" },
]

test("an unchanged active session selection keeps the same array, so the effect settles", () => {
  const current = ["a"]
  assert.equal(syncedSelection(current, ["a"], materials), current)
})

test("an active session replaces the picks with its READY materials", () => {
  assert.deepEqual(syncedSelection(["b"], ["a", "c"], materials), ["a"])
})

test("without a session, picks that are no longer READY are dropped", () => {
  const current = ["a", "b"]
  assert.equal(syncedSelection(current, null, materials), current)
  assert.deepEqual(syncedSelection(["a", "c"], undefined, materials), ["a"])
})
