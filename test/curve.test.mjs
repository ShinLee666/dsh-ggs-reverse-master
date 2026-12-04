/**
 * Tests for the per-direction difficulty curve.
 *
 * Run with `npm test`. Everything happens in a throwaway data directory, so the
 * real arena state under `$DSH_HOME/reverse-master` is never touched.
 */
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { ArenaStore } from '../state.js'
import { categoryRatings } from '../catalog.js'
import { runAction } from '../index.js'

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-reverse-curve-'))
const sample = path.join(root, 'samples', 'app.exe')
await fs.mkdir(path.dirname(sample), { recursive: true })
await fs.writeFile(sample, 'stub')

const store = new ArenaStore({ dataRoot: root })
await store.load()
await store.initProfile('tester')

const ratingOf = (category) => store.ratings().find(item => item.id === category)
const addProblem = async (category, difficulty) => {
  const { problem } = await store.createProblem({
    title: `${category}-${difficulty}`,
    brief: 'brief',
    category,
    difficulty,
    targetPath: sample,
  })
  return problem
}
const solve = async (problem, score) => store.grade({ problemId: problem.id, score, audit: 'ran it', feedback: 'ok' })

// 1. Fresh profile: every direction starts at the default tier, auto pick is ctf.
let suggestion = store.suggestion()
assert.equal(suggestion.difficulty, 2)
assert.equal(suggestion.category, 'ctf')
assert.equal(suggestion.chosen, false)
assert.ok(store.ratings().every(item => item.stars === 2))

// 2. One 95-point 2★ solve does NOT jump the direction to 3★.
const ctfA = await addProblem('ctf', 2)
await solve(ctfA, 95)
assert.equal(ratingOf('ctf').stars, 2)
assert.ok(Math.abs(ratingOf('ctf').progress - 0.5) < 1e-9)
suggestion = store.suggestion()
assert.equal(suggestion.difficulty, 2)
assert.equal(suggestion.category, 'ctf', 'stays in the same direction while consolidating at the default tier')

// 3. Second high solve promotes exactly one star.
const ctfB = await addProblem('ctf', 2)
await solve(ctfB, 95)
assert.equal(ratingOf('ctf').stars, 3)
assert.equal(ratingOf('ctf').progress, 0)

// 4. Solving above the current rating catches up to what was proven, once.
const ctfC = await addProblem('ctf', 4)
await solve(ctfC, 90)
assert.equal(ratingOf('ctf').stars, 4)
assert.equal(ratingOf('crack').stars, 2, 'other directions are independent')
assert.equal(ratingOf('pwn').stars, 2, 'other directions are independent')

// 5. A learner preference wins for one problem and then clears.
await store.setPreference({ category: 'pwn', difficulty: 3 })
suggestion = store.suggestion()
assert.equal(suggestion.chosen, true)
assert.equal(suggestion.category, 'pwn')
assert.equal(suggestion.difficulty, 3)
const pwnA = await addProblem('pwn') // no difficulty: must inherit the preference
assert.equal(pwnA.difficulty, 3)
assert.equal(store.state.preference, null, 'preference is consumed by the matching problem')

// 6. Without a preference, create_problem(no difficulty) uses the direction rating.
const crackA = await addProblem('crack')
assert.equal(crackA.difficulty, 2)

// 7. Repeated failures demote one star, and only that direction.
const pwnB = await addProblem('pwn', 2)
await solve(pwnB, 40)
assert.equal(ratingOf('pwn').stars, 2)
const pwnC = await addProblem('pwn', 2)
await solve(pwnC, 40)
assert.equal(ratingOf('pwn').stars, 1)
assert.equal(ratingOf('ctf').stars, 4, 'a pwn failure never touches ctf')

// 8. Hints discount promotion progress.
const crackB = await addProblem('crack', 2)
await store.requestHint(crackB.id, 'nudge')
await solve(crackB, 95)
assert.ok(Math.abs(ratingOf('crack').progress - 0.44) < 1e-9, `hint damping: ${ratingOf('crack').progress}`)

// 9. Curve tunables come from config and persist.
await store.saveConfig({ promoteNeed: '4', demoteNeed: '1' })
assert.equal(store.rule().promoteNeed, 4)
assert.equal(store.state.config.promoteNeed, '4')

// 10. Snapshot exposes per-direction ratings and the one-shot preference.
const pwnD = await addProblem('pwn')
assert.equal(pwnD.difficulty, 1, 'pwn rating is now 1★')
await store.setPreference({ category: 'apk_reverse' })
const snapshot = store.snapshot()
const apkRow = snapshot.stats.byCategory.find(item => item.id === 'apk_reverse')
assert.equal(apkRow.stars, 2)
assert.ok(typeof apkRow.progress === 'number')
assert.equal(snapshot.suggestion.preference.category, 'apk_reverse')
assert.equal(snapshot.suggestion.preference.difficulty, 0)
assert.ok(snapshot.suggestion.byCategory.length === 6)
assert.ok(store.summaryText().includes('方向星级'))
assert.ok(store.summaryText().includes('学生指定'))

// 10b. A difficulty-only target means "any suggested direction at that tier".
await store.setPreference({ difficulty: 5 })
suggestion = store.suggestion()
assert.equal(suggestion.difficulty, 5)
assert.equal(suggestion.chosen, true)
assert.notEqual(suggestion.category, 'apk_reverse', 'a difficulty-only target must not keep an old direction')
await store.setPreference({ category: 'ctf', difficulty: 4 })
const mismatched = await addProblem('crack')
assert.equal(mismatched.difficulty, 2, 'a ctf-targeted tier must not leak into a crack problem')
assert.equal(store.state.preference.category, 'ctf', 'the mismatched problem does not consume the target')

// 11. Old documents without `preference` still load, and a bogus one is dropped.
const legacy = JSON.parse(await fs.readFile(store.stateFile, 'utf8'))
delete legacy.preference
await fs.writeFile(store.stateFile, JSON.stringify(legacy, null, 2))
const reloaded = new ArenaStore({ dataRoot: root })
await reloaded.load()
assert.equal(reloaded.state.preference, null)

const broken = { ...legacy, preference: { category: 'nope', difficulty: 9 } }
await fs.writeFile(store.stateFile, JSON.stringify(broken, null, 2))
const sanitized = new ArenaStore({ dataRoot: root })
await sanitized.load()
assert.equal(sanitized.state.preference, null)

// 12. The pure rating function is independent of store state.
const pure = categoryRatings({
  problems: [
    { category: 'ctf', status: 'solved', score: 95, difficulty: 2, createdAt: '2026-01-01T00:00:00Z', solvedAt: '2026-01-01T00:00:00Z', hintCount: 0 },
  ],
  defaultStars: 2,
})
assert.equal(pure.find(item => item.id === 'ctf').progress, 0.5)

// 13. The tool action layer records the preference, reports ratings, consumes it on create, and clears it.
const readOnly = await runAction(store, { action: 'get_profile' })
assert.ok(readOnly.includes('方向星级'))
const recorded = await runAction(store, { action: 'get_profile', category: 'pwn', difficulty: 4 })
assert.ok(recorded.includes('已记录本轮出题目标'), recorded.slice(0, 200))
assert.ok(recorded.includes('学生指定（一次性）：二进制漏洞挖掘 4★'))
assert.equal(store.state.preference.difficulty, 4)
const createdByTool = await runAction(store, {
  action: 'create_problem',
  title: 'pwn target',
  brief: 'brief',
  category: 'pwn',
  targetPath: sample,
})
assert.ok(createdByTool.includes('已用掉学生指定的出题目标'), createdByTool)
assert.ok(createdByTool.includes('该方向当前星级'), createdByTool)
assert.equal(store.state.preference, null)
const cleared = await runAction(store, { action: 'get_profile', clearPreference: true })
assert.ok(cleared.includes('已清除学生指定的方向/难度'))
assert.equal(store.state.preference, null)

await fs.rm(root, { recursive: true, force: true })
console.log('curve tests: all assertions passed')
