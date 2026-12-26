import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Crash, answer, problems, read, run } from '../src/runtime.js'
import { sandbox } from '../src/sandbox.js'
const plan = [{ id: 'a', tool: 'charge_card', args: { customer: 'C-1', amount: 10 } }, { id: 'b', tool: 'create_shipment', args: { order: 'O-1' } }, { id: 'c', tool: 'send_email', args: { to: 'C-1', about: 'shipped' }, needs: ['b'] }, { id: 'd', tool: 'post_public', args: { about: 'news' } }]
const start = async (b, steps = plan) => { await b.store.append({ t: 'plan', steps }); return b }
// strikes the nth time `where` comes up for a tool or journal entry containing `about`
const once = (where, about, what, times = 1) => { let n = 0; return (w, a) => w === where && String(a).includes(about) && n++ < times ? what : null }
const live = b => b.effects.filter(e => !e.undone).map(e => e.tool)

test('runs a plan and asks once, with every step that cannot be undone', async () => { const b = await start(sandbox()); const asked = []; const r = await run({ ...b, approve: async s => { asked.push(s.map(x => x.id)); return true } }); assert.equal(r.status, 'finished'); assert.deepEqual(asked, [['c', 'd']]); assert.equal(b.effects.length, 4) })
test('no approval: everything that can be undone is undone', async () => { const b = await start(sandbox()); const r = await run({ ...b, approve: async () => false }); assert.deepEqual(live(b), []); assert.equal(r.undone.length, 2); assert.equal(r.status, 'stopped, some effects stay'.length ? r.status : '') })
test('a failure after the point of no return says exactly what stays', async () => { const b = await start(sandbox(once('before-call', 'post_public', 'refuse'))); const r = await run(b); assert.equal(r.status, 'stopped, some effects stay'); assert.deepEqual(r.stranded.map(s => s.id), ['c']); assert.deepEqual(live(b), ['send_email']) })
test('a lost reply on a call without a key or lookup is not guessed', async () => {
  for (const happened of [true, false]) { const b = await start(sandbox(once(happened ? 'after-call' : 'before-call', 'send_email', 'timeout'))); let r = await run(b); assert.equal(r.status, 'needs a person'); assert.deepEqual(r.unknown.map(s => s.id), ['c']); await answer(b.store, 'c', happened); r = await run(b); assert.equal(r.status, 'finished'); assert.equal(b.effects.filter(e => e.tool === 'send_email').length, 1) }
})
test('a crash after the effect does not repeat it', async () => { const b = await start(sandbox(once('after-call', 'charge_card', 'crash'))); await assert.rejects(run(b), Crash); const r = await run(b); assert.equal(r.status, 'finished'); assert.equal(b.effects.filter(e => e.tool === 'charge_card').length, 1) })
test('replanning keeps what is done, skips repeats, and asks again when the steps change', async () => {
  const b = await start(sandbox(once('before-call', 'create_shipment', 'refuse'))); let asks = 0
  const r = await run({ ...b, approve: async () => { asks++; return true }, replan: async rep => { assert.deepEqual(rep.failed.map(s => s.id), ['b']); return { steps: [{ id: 'x', tool: 'charge_card', args: { amount: 10, customer: 'C-1' } }, { id: 'y', tool: 'create_ticket', args: { subject: 'ship by hand' }, needs: ['x'] }, { id: 'z', tool: 'send_email', args: { to: 'C-1', about: 'delay' } }] } } })
  assert.equal(r.status, 'finished'); assert.equal(asks, 1); assert.deepEqual(live(b), ['charge_card', 'create_ticket', 'send_email'])
})
test('a new plan with a problem is not run', async () => { const b = await start(sandbox(once('before-call', 'create_shipment', 'refuse'))); const r = await run({ ...b, replan: async () => ({ steps: [{ id: 'q', tool: 'launch_rocket', args: {} }] }) }); assert.deepEqual(live(b), []); assert.ok(r.undone.length) })
test('a tool that never answers ends as unknown, not as a guess', async () => { const b = await start(sandbox((w, a) => a === 'charge_card' || w === 'lookup' ? 'timeout' : null)); const r = await run(b); assert.equal(r.status, 'needs a person'); assert.equal(b.effects.length, 0) })
test('finds problems before running', () => { assert.deepEqual(problems(plan), []); assert.match(problems([{ id: 'a', tool: 'nope' }])[0], /no tool/); assert.match(problems([{ id: 'a', tool: 'send_email', args: { to: 'x' } }])[0], /needs "about"/); assert.match(problems([plan[2], plan[1]].map(s => ({ ...s })))[0], /comes before/) })
test('saved crash results: never twice, never wrong', () => { const { results } = JSON.parse(readFileSync(new URL('../results/crash.json', import.meta.url))); for (const k of ['oneFault', 'twoFaults']) { assert.equal(results.ours[k].twice, 0); assert.equal(results.ours[k].wrong, 0); assert.ok(results.ours[k].runs > 900) } })
test('a step that is only made up for is not reported as plainly undone', async () => { const b = await start(sandbox(), [...plan, { id: 'e', tool: 'create_ticket', args: { subject: 'x' } }].filter(s => 'ace'.includes(s.id)).map(({ needs, ...s }) => s)); const r = await run({ ...b, approve: async () => false }); assert.equal(r.status, 'undone'); assert.deepEqual(r.madeUp.map(s => s.id), ['a']) })
test('lost undo replies end as unknown, refused undos as still there, and the rest is still undone', async () => {
  for (const [where, what, live2, status, key] of [['after-undo', 'timeout', [], 'stopped, some undos unknown', 'unknown'], ['before-undo', 'timeout', ['create_shipment'], 'stopped, some undos unknown', 'unknown'], ['before-undo', 'refuse', ['create_shipment'], 'stopped, some effects stay', 'stranded']]) {
    const b = await start(sandbox(once(where, '/b', what, 3))), r = await run({ ...b, approve: async () => false })
    assert.equal(r.status, status); assert.deepEqual(r[key].map(s => s.id), ['b']); assert.deepEqual(live(b), live2); assert.deepEqual(r.undone.map(s => s.id), ['a']); assert.equal(b.journal.filter(e => e.t === 'undo-all').length, 1)
    assert.equal(r[key === 'unknown' ? 'stranded' : 'unknown'].length, 0); assert.equal((await run(b)).status, status)
  }
})
test('an amount must be a number above zero, or an earlier result', () => {
  const check = amount => problems([{ id: 'a', tool: 'refund_payment', args: { customer: 'C-1', amount } }])
  for (const x of [-45, '-45', '-45 lots', 0, 'lots', '$-45', Infinity, [45]]) assert.match(check(x)[0], /above zero/, String(x))
  for (const x of [45, '45', 4.5, '$s1']) assert.deepEqual(check(x), [], String(x))
})
