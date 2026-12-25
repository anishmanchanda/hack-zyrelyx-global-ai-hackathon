// Two ways agents are commonly run, given the same journal store and the same services.
import { TOOLS } from '../src/contracts.js'
import { Refused, Timeout } from '../src/runtime.js'
// once: never retries a call that takes no key, and treats no answer as a failure.
// keys: true is the strong rival: a checkpoint after every step, retries, idempotency keys where the tool takes them, and undo in reverse.
export async function checkpointed({ store, world, steps, keys, once = false, tries = 3 }) {
  const saved = () => store.list(), did = async id => (await saved()).some(e => e.t === 'done' && e.id === id)
  const undoing = async () => (await saved()).some(e => e.t === 'undo-all')
  for (const s of steps) {
    if (await undoing()) break
    if (await did(s.id)) continue
    let ok = false, no = false
    for (let i = 0; i < (once && !TOOLS[s.tool].key ? 1 : tries) && !ok && !no; i++) try { await world.call(s.tool, s.args, keys ? s.id : undefined); ok = true } catch (e) { if (e instanceof Refused) no = true; else if (!(e instanceof Timeout)) throw e }
    if (ok) await store.append({ t: 'done', id: s.id }); else await store.append({ t: 'undo-all', id: s.id })
  }
  if (await undoing()) for (const s of [...steps].reverse()) { const j = await saved(); if (keys && TOOLS[s.tool].undo !== null && j.some(e => e.t === 'done' && e.id === s.id) && !j.some(e => e.t === 'undone' && e.id === s.id)) { let ok = false; for (let i = 0; i < tries && !ok; i++) try { await world.undo(s.id); ok = true } catch (e) { if (!(e instanceof Timeout || e instanceof Refused)) throw e } if (ok) await store.append({ t: 'undone', id: s.id }) } }
  const j = await saved(); return { done: steps.filter(s => j.some(e => e.t === 'done' && e.id === s.id) && !j.some(e => e.t === 'undone' && e.id === s.id)), unknown: [] }
}
