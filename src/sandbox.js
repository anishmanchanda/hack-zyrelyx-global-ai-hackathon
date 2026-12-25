// Pretend services that behave like real ones: replies get lost, calls get refused, and a repeated call really does happen twice
// unless the tool accepts an idempotency key. `fault` is asked at every point where something could go wrong.
import { TOOLS } from './contracts.js'
import { Crash, Refused, Timeout } from './runtime.js'
export function sandbox(fault = () => null, tools = TOOLS) {
  const effects = [], journal = []; let clock = 0
  const strike = (where, about) => { const f = fault(where, about); if (f === 'crash') throw new Crash(where); if (f === 'timeout') throw new Timeout('no answer'); if (f === 'refuse') throw new Refused(`${about} was refused`) }
  return {
    effects, journal,
    store: { list: async () => journal.slice(), append: async e => { strike('before-write', e.t); journal.push({ ...e, at: clock++ }); strike('after-write', e.t) } },
    world: {
      async call(tool, args, key) { strike('before-call', tool); if (!(tools[tool].key && key && effects.some(e => e.key === key))) effects.push({ tool, args, key, undone: false }); strike('after-call', tool) },
      async lookup(key) { strike('lookup', key); return effects.some(e => e.key === key && !e.undone) },
      async undo(key) { strike('before-undo', key); const e = effects.find(e => e.key === key); if (e) e.undone = true; strike('after-undo', key) }
    }
  }
}
