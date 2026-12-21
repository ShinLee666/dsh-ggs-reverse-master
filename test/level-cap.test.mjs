/**
 * Tests for the Lv.1–Lv.999 progression cap.
 *
 * A small growth ratio keeps the threshold for Lv.999 inside the safe-integer
 * range, so the boundary can be asserted exactly; the default rule is checked
 * as well.
 */
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {
  LEVEL_RULE, MAX_LEVEL, MIN_LEVEL, TITLE_TIERS, levelAt, levelLadder, levelNeed, titleOf,
} from '../catalog.js'
import { ArenaStore } from '../state.js'
import { runAction } from '../index.js'

assert.equal(MIN_LEVEL, 1)
assert.equal(MAX_LEVEL, 999)
assert.equal(LEVEL_RULE.baseLevelXp, 100)

// 1. Ordinary progression below the cap is unchanged.
const fresh = levelAt(0)
assert.equal(fresh.level, 1)
assert.equal(fresh.need, 100)
assert.equal(fresh.into, 0)
assert.equal(fresh.nextLevelAt, 100)
assert.equal(fresh.progress, 0)
assert.equal(levelAt(99).level, 1)
assert.equal(levelAt(100).level, 2)
assert.equal(levelAt(100).into, 0)

// 2. Exact Lv.999 boundary: the previous XP value is still Lv.998.
const rule = { baseLevelXp: 1, growth: 1.01 }
let threshold999 = 0
for (let level = 1; level < MAX_LEVEL; level += 1) threshold999 += levelNeed(level, rule)
assert.ok(Number.isSafeInteger(threshold999))
const at998 = levelAt(threshold999 - 1, rule)
assert.equal(at998.level, 998)
assert.equal(at998.nextLevelAt, threshold999)
assert.ok(at998.progress < 1)

const at999 = levelAt(threshold999, rule)
assert.equal(at999.level, 999)
assert.equal(at999.title, '渡劫期')
assert.equal(at999.titleEn, 'Tribulation Transcendence')
assert.equal(at999.nextLevelAt, null)
assert.equal(at999.progress, 1)
assert.equal(at999.need, levelNeed(999, rule))

// 3. XP beyond the cap keeps accumulating as lifetime experience but never
//    derives a level above Lv.999, including with the default growth ratio.
const overCap = levelAt(threshold999 + 1_000_000, rule)
assert.equal(overCap.level, 999)
assert.equal(overCap.nextLevelAt, null)
assert.equal(overCap.progress, 1)
assert.ok(overCap.into > at999.into)
const absurd = levelAt(Number.MAX_VALUE)
assert.equal(absurd.level, 999)
assert.equal(absurd.nextLevelAt, null)
assert.equal(levelAt(Number.POSITIVE_INFINITY).level, 999)
assert.equal(levelAt(Number.MAX_VALUE, rule).level, 999)

// 4. Helpers clamp level numbers too, so no caller can compute Lv.1000+.
assert.equal(levelNeed(1000, rule), levelNeed(999, rule))
assert.equal(titleOf(1000), '渡劫期')
assert.equal(titleOf(1000, 'en'), 'Tribulation Transcendence')

// 4b. The level-title ladder follows cultivation realms from 炼气期 onward.
const titleCases = [
  [1, '炼气期', 'Qi Refining'],
  [9, '炼气期', 'Qi Refining'],
  [10, '筑基期', 'Foundation Establishment'],
  [29, '筑基期', 'Foundation Establishment'],
  [30, '金丹期', 'Golden Core'],
  [65, '金丹期', 'Golden Core'],
  [66, '元婴期', 'Nascent Soul'],
  [120, '元婴期', 'Nascent Soul'],
  [121, '化神期', 'Spirit Transformation'],
  [200, '化神期', 'Spirit Transformation'],
  [201, '炼虚期', 'Void Refinement'],
  [310, '炼虚期', 'Void Refinement'],
  [311, '合体期', 'Body Integration'],
  [460, '合体期', 'Body Integration'],
  [461, '大乘期', 'Mahayana'],
  [680, '大乘期', 'Mahayana'],
  [681, '渡劫期', 'Tribulation Transcendence'],
  [999, '渡劫期', 'Tribulation Transcendence'],
]
for (const [level, zh, en] of titleCases) {
  assert.equal(titleOf(level), zh)
  assert.equal(titleOf(level, 'en'), en)
}

// 4c. The realms cover Lv.1–Lv.999 contiguously and every later realm spans
// more levels than the one before it.
assert.equal(TITLE_TIERS[0].min, 1)
assert.equal(TITLE_TIERS.at(-1).max, MAX_LEVEL)
const titleSpans = TITLE_TIERS.map(tier => tier.max - tier.min + 1)
for (let index = 0; index < TITLE_TIERS.length; index += 1) {
  if (index > 0) {
    assert.equal(TITLE_TIERS[index].min, TITLE_TIERS[index - 1].max + 1)
    assert.ok(titleSpans[index] > titleSpans[index - 1], `${TITLE_TIERS[index].title} must span more levels than ${TITLE_TIERS[index - 1].title}`)
  }
}

// 5. The ladder stops at Lv.999 even when more rows are requested.
assert.deepEqual(levelLadder(rule, 995, 8).map(row => row.level), [995, 996, 997, 998, 999])
assert.equal(levelLadder(rule, 1, 2000).length, 999)
assert.equal(levelLadder(rule, 1, 2000).at(-1).level, 999)
assert.equal(levelLadder(rule, 999, 8).length, 1)
assert.equal(levelLadder(rule, 1200, 8)[0].level, 999)
assert.equal(levelLadder(rule, 1, 0).length, 0)

// 6. Store views, the snapshot, the model-facing summary and the tool output
//    all agree that the profile is at the cap.
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-reverse-cap-'))
try {
  const store = new ArenaStore({ dataRoot: root })
  await store.load()
  await store.initProfile('tester')
  store.state.profile.xp = threshold999
  store.state.config.baseLevelXp = String(rule.baseLevelXp)
  store.state.config.growth = String(rule.growth)

  const profile = store.profileView()
  assert.equal(profile.level, 999)
  assert.equal(profile.nextLevelAt, null)
  assert.equal(profile.progress, 1)
  assert.equal(profile.xp, threshold999)

  const snapshot = store.snapshot()
  assert.equal(snapshot.levels.minLevel, 1)
  assert.equal(snapshot.levels.maxLevel, 999)
  assert.equal(snapshot.levels.ladder.at(-1).level, 999)
  assert.ok(snapshot.levels.ladder.every(row => row.level >= 1 && row.level <= 999))

  const summary = store.summaryText()
  assert.ok(summary.includes('Lv.999'))
  assert.ok(summary.includes('已达最高等级 Lv.999'))
  assert.ok(summary.includes('等级范围 Lv.1–Lv.999'))
  const toolText = await runAction(store, { action: 'get_profile' })
  assert.ok(toolText.includes('Lv.999'))
  assert.ok(toolText.includes('已达最高等级 Lv.999'))

  const sample = path.join(root, 'sample.bin')
  await fs.writeFile(sample, 'stub')
  const { problem } = await store.createProblem({
    title: 'cap grading',
    brief: 'brief',
    category: 'ctf',
    difficulty: 1,
    targetPath: sample,
  })
  const graded = await store.grade({ problemId: problem.id, score: 100, audit: 'ran it', feedback: 'ok' })
  assert.equal(graded.after.level, 999)
  assert.equal(graded.after.nextLevelAt, null)
  assert.equal(graded.leveledUp, false)
  const gradeText = await runAction(store, {
    action: 'grade', problemId: problem.id, score: 100, audit: 'ran it again', feedback: 'ok',
  })
  assert.ok(gradeText.includes('已达最高等级 Lv.999'))
} finally {
  await fs.rm(root, { recursive: true, force: true })
}

console.log('level cap tests: all assertions passed')
