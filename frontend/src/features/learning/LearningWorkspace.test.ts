import assert from "node:assert/strict"

import { readFileSync } from "node:fs"

import test from "node:test"

const demoSource = readFileSync(
  new URL("./DemoLearningWorkspace.tsx", import.meta.url),

  "utf8",
)

const sessionSource = readFileSync(
  new URL("./LearningSession.tsx", import.meta.url),

  "utf8",
)

const styles = readFileSync(
  new URL("../../styles/study.css", import.meta.url),

  "utf8",
)

test("demo workspace explains backend limits without fabricating an AI turn", () => {
  assert.match(demoSource, /Chế độ demo · Chưa kết nối AI và tài liệu thật/)

  assert.match(demoSource, /Cần kết nối API và có tài liệu READY/)

  assert.doesNotMatch(demoSource, /setMessages|citations|Trợ lý học tập.*text:/)
})

test("API session requires a goal and READY material before starting", () => {
  assert.match(sessionSource, /!goal\.trim\(\)/)

  assert.match(sessionSource, /!selectedMaterials\.length/)

  assert.match(sessionSource, /role="log"/)

  assert.match(sessionSource, /nativeEvent\.isComposing/)
})

test("responsive learning workspace switches panels without horizontal layout", () => {
  assert.match(styles, /\.learning-mobile-switcher \{[\s\S]*?display: none;/)

  assert.match(
    styles,

    /@media \(max-width: 960px\)[\s\S]*?\.daily-learning-workspace \{[\s\S]*?display: block;/,
  )

  assert.match(
    styles,

    /\.daily-learning-workspace \.is-mobile-hidden \{[\s\S]*?display: none;/,
  )
})

test("daily learning chat keeps an independent scroll container and deduplicates unsupported notices", () => {
  assert.match(
    styles,

    /\.main-content:has\(\.study-page-wrapper:not\(\[hidden\]\) \.study-area-panel:not\(\[hidden\]\) > \.daily-learning-shell\)\s*\{[^}]*height:\s*calc\(100dvh - 58px\)[^}]*overflow:\s*hidden;/s,
  )

  assert.doesNotMatch(
    styles,

    /\.learning-transcript\s*\{[^}]*overflow:\s*visible;/s,
  )

  assert.match(sessionSource, /transcriptRef/)

  assert.match(sessionSource, /el\.scrollTop = el\.scrollHeight/)

  assert.match(sessionSource, /unsupportedTurnDetail/)

  assert.match(sessionSource, /LearningMessageContent/)
})

test("learning composer omits the F3 hint request button and counter while preserving old hint history", () => {
  assert.doesNotMatch(
    sessionSource,
    /requestHint|hintButtonLabel|initialHintState|applyServerHintLevel|Gợi ý \$\{/,
  )

  assert.doesNotMatch(
    demoSource,
    /<Button[^>]*>\s*Gợi ý\s*<\/Button>/,
  )

  assert.match(sessionSource, /turn\.kind === "HINT"/)

  assert.match(sessionSource, /Gợi ý mức \$\{turn\.hint_level\}/)

  assert.match(sessionSource, /learning-send-button/)

  assert.match(sessionSource, /learning-citations/)
})
