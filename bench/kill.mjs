// The kill test in docs/PLAN.md: is an exact order much better than just telling the model to be careful? Writes results/kill.json.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { TOOLS } from '../src/contracts.js'
import { best, costs, expected, needs, plainRule, valid } from '../src/order.js'
import { parse } from '../src/prompts.js'
const tasks = JSON.parse(readFileSync('bench/tasks.json')), rows = [], bad = []
let a = 5; const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32 }
const off = x => x * 3 ** (2 * r() - 1) // wrong by up to 3 times either way
const load = (i, kind) => {
  const f = `results/plans/${String(i + 1).padStart(2, '0')}-${kind}.txt`; if (!existsSync(f)) return null
  const s = parse(readFileSync(f, 'utf8')); if (!s || s.some(x => !TOOLS[x.tool])) { bad.push([f, s ? s.filter(x => !TOOLS[x.tool]).map(x => x.tool) : 'not JSON']); return null }
  const need = needs(s); if (!valid(need)) { bad.push([f, 'circular']); return null }
  const own = [...s.keys()], broken = own.some(i => need[i].some(j => j > i)); return { s, need, ...costs(s), own, broken }
}
tasks.forEach((task, i) => {
  const P = Object.fromEntries(['plain', 'careful', 'informed'].map(k => [k, load(i, k)])); if (!P.plain || !P.careful || !P.informed) return
  const { s, need, cost, fail, own } = P.plain, score = (p, o) => expected(o, p.cost, p.fail), ours = best(cost, fail, need)
  const noisy = Array.from({ length: 50 }, () => expected(best(cost.map(off), fail.map(x => Math.min(.9, off(x))), need), cost, fail)).reduce((x, y) => x + y) / 50
  rows.push({ task: i + 1, steps: s.length, plain: score(P.plain, own), careful: score(P.careful, P.careful.own), informed: score(P.informed, P.informed.own), plainRule: expected(plainRule(s.map(x => TOOLS[x.tool].undo !== null), need), cost, fail), ours: expected(ours, cost, fail), oursWrongEstimates: noisy,
    oursOnCareful: score(P.careful, best(P.careful.cost, P.careful.fail, P.careful.need)), oursOnInformed: score(P.informed, best(P.informed.cost, P.informed.fail, P.informed.need)), stepsCareful: P.careful.s.length, stepsInformed: P.informed.s.length, outOfOrder: [P.plain, P.careful, P.informed].filter(p => p.broken).length })
})
const mean = k => +(rows.reduce((s, x) => s + x[k], 0) / rows.length).toFixed(2), keys = Object.keys(rows[0]).filter(k => k !== 'task')
const out = { model: 'Codex CLI, default model', tasks: rows.length, unusable: bad, average: Object.fromEntries(keys.map(k => [k, mean(k)])), rows: rows.map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, +v.toFixed(2)]))) }
writeFileSync('results/kill.json', JSON.stringify(out, null, 1) + '\n'); console.table(out.rows); console.log(out.average, 'unusable', bad)
