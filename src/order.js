// Finds the order of a plan that leaves the least damage behind if a later step fails.
import { TOOLS } from './contracts.js'

const fill = (names, args) => names.map(n => n.replace(/\{(\w+)\}/g, (_, k) => String(Array.isArray(args?.[k]) ? args[k].join('+') : args?.[k] ?? '?').trim().toLowerCase()))
// Which steps must come first: what the plan says, outputs used as inputs, and anything that touches what an earlier step changed.
export function needs(steps, tools = TOOLS) {
  const at = new Map(steps.map((s, i) => [s.id, i])), out = steps.map(() => new Set())
  steps.forEach((s, i) => {
    for (const id of s.needs || []) if (at.has(id) && at.get(id) !== i) out[i].add(at.get(id))
    for (const m of JSON.stringify(s.args ?? {}).matchAll(/\$\{?([\w-]+)/g)) if (at.has(m[1]) && at.get(m[1]) !== i) out[i].add(at.get(m[1]))
    const c = tools[s.tool]; if (!c) return
    const r = fill(c.reads, s.args), w = fill(c.writes, s.args)
    for (let j = 0; j < i; j++) { const d = tools[steps[j].tool]; if (!d) continue; const R = fill(d.reads, steps[j].args), W = fill(d.writes, steps[j].args); if (W.some(x => r.includes(x) || w.includes(x)) || R.some(x => w.includes(x))) out[i].add(j) }
  })
  return out.map(s => [...s])
}
// A plan that waits for itself can't run.
export function valid(need) { const done = new Set(); for (let grew = true; grew;) { grew = false; need.forEach((n, i) => { if (!done.has(i) && n.every(j => done.has(j))) { done.add(i); grew = true } }) } return done.size === need.length }

// Expected cost of what is left behind: step i's effect is stranded if everything up to it works and something later fails.
export function expected(order, cost, fail) {
  const all = order.reduce((p, i) => p * (1 - fail[i]), 1); let p = 1, sum = 0
  for (const i of order) { p *= 1 - fail[i]; sum += cost[i] * (p - all) }
  return sum
}
// Exact, by going through sets of finished steps: the chance that a set has all worked does not depend on its order.
// ponytail: 2^n sets, fine to about 20 steps; use Sidney decomposition if plans get longer.
export function best(cost, fail, need) {
  const n = cost.length; if (n > 20) throw Error('Plans are limited to 20 steps')
  const pre = need.map(l => l.reduce((m, j) => m | 1 << j, 0)), size = 1 << n, value = new Float64Array(size).fill(Infinity), last = new Int8Array(size).fill(-1), p = new Float64Array(size); value[0] = 0; p[0] = 1
  for (let S = 0; S < size; S++) if (value[S] < Infinity) for (let i = 0; i < n; i++) if (!(S >> i & 1) && (S & pre[i]) === pre[i]) {
    const T = S | 1 << i; p[T] = p[S] * (1 - fail[i]); const v = value[S] + cost[i] * p[T]
    if (v < value[T] - 1e-12) { value[T] = v; last[T] = i }
  }
  if (value[size - 1] === Infinity) return null
  const order = []; for (let S = size - 1; S; S ^= 1 << last[S]) order.push(last[S])
  return order.reverse()
}
// The plain rule people already use: steps that can't be undone go last, otherwise keep the plan's order.
export function plainRule(undoable, need) {
  const left = new Set(need.keys()), order = []
  while (left.size) { const free = [...left].filter(i => need[i].every(j => !left.has(j))); if (!free.length) return null; const i = free.find(i => undoable[i]) ?? free[0]; order.push(i); left.delete(i) }
  return order
}
export const costs = (steps, tools = TOOLS) => ({ cost: steps.map(s => tools[s.tool].stranded), fail: steps.map(s => tools[s.tool].fail) })
