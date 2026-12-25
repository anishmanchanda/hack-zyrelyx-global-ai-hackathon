import test from 'node:test'
import assert from 'node:assert/strict'
import { best, expected, needs, plainRule, valid } from '../src/order.js'
export function rng(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32 } }
function* orders(need, done = []) { if (done.length === need.length) { yield done; return } for (let i = 0; i < need.length; i++) if (!done.includes(i) && need[i].every(j => done.includes(j))) yield* orders(need, [...done, i]) }
test('the best order matches trying every allowed order', () => {
  const r = rng(1)
  for (let k = 0; k < 600; k++) {
    const n = 2 + Math.floor(r() * 6), cost = Array.from({ length: n }, () => r() < .4 ? 0 : Math.round(r() * 500)), fail = Array.from({ length: n }, () => r() * .3), need = Array.from({ length: n }, (_, i) => Array.from({ length: i }, (_, j) => j).filter(() => r() < .25))
    let low = Infinity; for (const o of orders(need)) low = Math.min(low, expected(o, cost, fail))
    const o = best(cost, fail, need); assert.ok(Math.abs(expected(o, cost, fail) - low) < 1e-9); o.forEach((i, at) => need[i].forEach(j => assert.ok(o.indexOf(j) < at)))
  }
})
test('with no dependencies it is a sort by cost x success / failure', () => {
  const r = rng(2)
  for (let k = 0; k < 200; k++) { const n = 8, cost = Array.from({ length: n }, () => r() * 500), fail = Array.from({ length: n }, () => .01 + r() * .3), key = i => cost[i] * (1 - fail[i]) / fail[i], sorted = [...cost.keys()].sort((a, b) => key(a) - key(b)); assert.ok(Math.abs(expected(best(cost, fail, cost.map(() => [])), cost, fail) - expected(sorted, cost, fail)) < 1e-9) }
})
test('finds dependencies the plan did not mention', () => {
  const s = [{ id: 'a', tool: 'backup_data', args: { dataset: 'orders' } }, { id: 'b', tool: 'delete_data', args: { dataset: 'Orders' } }, { id: 'c', tool: 'send_email', args: { to: 'Bo', about: '$a' } }]
  const n = needs(s); assert.deepEqual(n[1], [0]); assert.deepEqual(n[2], [0]); assert.ok(valid(n)); assert.ok(!valid([[1], [0]])); assert.deepEqual(plainRule([true, false, true], n), [0, 2, 1])
})
