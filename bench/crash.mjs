// Second kill test: on the real plans, break every single point in turn, and random pairs of points. Writes results/crash.json.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { TOOLS } from '../src/contracts.js'
import { Crash, problems, run } from '../src/runtime.js'
import { sandbox } from '../src/sandbox.js'
import { parse } from '../src/prompts.js'
import { checkpointed } from './rivals.mjs'
const plans = readdirSync('results/plans').filter(f => f.endsWith('-informed.txt')).map(f => parse(readFileSync('results/plans/' + f, 'utf8'))), bad = plans.map((p, i) => [i + 1, problems(p)]).filter(x => x[1].length)
const KINDS = { 'before-write': ['crash'], 'after-write': ['crash'], 'before-call': ['crash', 'timeout', 'refuse'], 'after-call': ['crash', 'timeout'], lookup: ['crash', 'timeout'], 'before-undo': ['crash', 'timeout'], 'after-undo': ['crash', 'timeout'] }
const ways = {
  'retries, no keys': (b, steps) => checkpointed({ ...b, steps, keys: false }),
  'checkpoints and keys': (b, steps) => checkpointed({ ...b, steps, keys: true }),
  'checkpoints and keys, one try without a key': (b, steps) => checkpointed({ ...b, steps, keys: true, once: true }),
  ours: async (b, steps) => { if (!b.journal.length) await b.store.append({ t: 'plan', steps }); return run({ ...b, run: 'r' }) }
}
let seed = 9; const r = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32 }
// hit: { position -> kind }. Positions count every point where something could go wrong, across restarts.
async function trial(way, steps, hit, seen) {
  let n = 0; const b = sandbox(where => { const i = n++; seen?.push(where); const k = hit[i]; return k && KINDS[where].includes(k) ? k : null }); let out
  for (let life = 0; ; life++) { if (life > 9) throw Error('never settles'); try { out = await ways[way](b, steps); break } catch (e) { if (!(e instanceof Crash)) throw e } }
  // Compare what the runner believes with what really happened.
  const live = s => b.effects.filter(e => !e.undone && e.tool === s.tool && JSON.stringify(e.args) === JSON.stringify(s.args)).length, believes = new Set(out.done.concat(out.stranded || []).map(s => s.id)), unsure = new Set(out.unknown.map(s => s.id))
  let twice = 0, wrong = 0; for (const s of steps) { const l = live(s), dup = steps.filter(x => x.tool === s.tool && JSON.stringify(x.args) === JSON.stringify(s.args)).length; if (l > dup) twice = 1; if (!unsure.has(s.id) && (l > 0) !== believes.has(s.id)) wrong = 1 }
  return { twice, wrong, unknown: +(unsure.size > 0), status: out.status }
}
const out = {}, undoable = plans.map(p => p.filter(s => TOOLS[s.tool].undo === null).length)
for (const way of Object.keys(ways)) {
  const t = { oneFault: { runs: 0, twice: 0, wrong: 0, unknown: 0 }, twoFaults: { runs: 0, twice: 0, wrong: 0, unknown: 0 } }, add = (o, x) => { o.runs++; for (const k of ['twice', 'wrong', 'unknown']) o[k] += x[k] }
  for (const steps of plans) {
    const seen = []; await trial(way, steps, {}, seen)
    for (let i = 0; i < seen.length; i++) for (const k of KINDS[seen[i]]) add(t.oneFault, await trial(way, steps, { [i]: k }))
    for (let q = 0; q < 200; q++) { const pick = () => { const i = Math.floor(r() * (seen.length + 6)), ks = KINDS[seen[i]] || ['crash', 'timeout']; return [i, ks[Math.floor(r() * ks.length)]] }; add(t.twoFaults, await trial(way, steps, Object.fromEntries([pick(), pick()]))) }
  }
  out[way] = t
}
writeFileSync('results/crash.json', JSON.stringify({ plans: plans.length, plansWithProblems: bad, stepsThatCannotBeUndone: undoable, approvalsAskingEachTime: undoable.reduce((a, b) => a + b, 0), approvalsAskingOnce: undoable.filter(Boolean).length, results: out }, null, 1) + '\n')
console.log('plans with problems', JSON.stringify(bad)); for (const [w, t] of Object.entries(out)) console.log(w, JSON.stringify(t))
