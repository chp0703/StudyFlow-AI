import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createServer } from "vite"
import type { DailyLearningMaterial } from "../../api/types.ts"

const readyMaterial: DailyLearningMaterial = {
  material_id: "mat-shared-1",
  owner_id: "user-1",
  course_label: "Mạng máy tính",
  filename: "Dia_chi_IPv4.pdf",
  mime_type: "application/pdf",
  sha256: "a".repeat(64),
  byte_size: 1024 * 500,
  page_count: 33,
  status: "READY",
  error_code: null,
  created_at: "2026-12-02T00:00:00Z",
}

test("SharedMaterialsPicker renders reusable READY materials and active badge", async () => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  })
  try {
    const { default: SharedMaterialsPicker } = await server.ssrLoadModule(
      "/src/features/assessment/SharedMaterialsPicker.tsx",
    )
    const html = renderToStaticMarkup(
      createElement(SharedMaterialsPicker, {
        materials: [readyMaterial],
        activeMaterialId: null,
        loading: false,
        busy: false,
        onRefresh: () => {},
        onSelect: () => {},
      }),
    )
    assert.match(html, /Thư viện dùng chung/)
    assert.match(html, /Dia_chi_IPv4\.pdf/)
    assert.match(html, /Mạng máy tính/)
    assert.match(html, /33 trang/)
    assert.match(html, /Dùng tài liệu/)
  } finally {
    await server.close()
  }
})
