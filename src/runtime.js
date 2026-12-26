// Carries out a plan so that you always know what happened, even after a crash.
// Everything it knows is in the journal: call run() again with the same journal and it carries on.
import { TOOLS } from './contracts.js'
import { needs, valid } from './order.js'

export class Crash extends Error {}    // the program stopped; nothing after this line ran
export class Refused extends Error {}  // the tool said no: nothing happened, and trying again won't help
export class Timeout extends Error {}  // no answer: it may or may not have happened

const sorted = x => Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])])) : x
export const same = s => s.tool + JSON.stringify(sorted(s.args ?? {}))

// What the journal says. The last word on a step wins.
export function read(journal) {
  const s = { steps: [], state: {}, approved: new Set(), denied: false, undoing: false, end: null, revisions: 0 }
  for (const e of journal) {
    if (e.t === 'plan') { s.steps = s.steps.filter(x => s.state[x.id]).concat(e.steps); s.revisions++; s.undoing = false; s.failed = null }
    else if (e.t === 'approve') { s.approved = new Set(e.what); s.denied = false }
    else if (e.t === 'deny') s.denied = true
    else if (e.t === 'undo-all') s.undoing = true
    else if (e.t === 'end') s.end = e.status
    else if (e.t === 'retry') delete s.state[e.id] // a person checked that it did not happen, so it is safe to try again
    else { s.state[e.id] = e.t; if (e.t === 'failed') s.failed = e }
  }
  return s
}
// A number above zero, or the result of an earlier step such as $s1.
const isAmount = x => /^\$\{?[a-z][\w-]*\}?$/i.test(x) || ['number', 'string'].includes(typeof x) && Number(x) > 0 && Number.isFinite(Number(x))
// Problems that must be fixed before anything runs.
export function problems(steps, tools = TOOLS) {
  const out = [], ids = new Set()
  for (const s of steps) {
    if (!tools[s.tool]) out.push(`${s.id}: there is no tool called ${s.tool}`); else for (const a of tools[s.tool].args) if (s.args?.[a] === undefined || s.args[a] === '') out.push(`${s.id}: ${s.tool} needs "${a}"`); else if (a === 'amount' && !isAmount(s.args[a])) out.push(`${s.id}: the amount must be a number above zero`)
    if (!s.id || ids.has(s.id)) out.push(`two steps are called ${s.id}`); ids.add(s.id)
    for (const n of s.needs || []) if (!steps.some(x => x.id === n)) out.push(`${s.id} waits for ${n}, which is not in the plan`)
  }
  if (!out.length) { const n = needs(steps, tools); if (!valid(n)) out.push('the plan waits for itself'); else n.forEach((l, i) => l.forEach(j => { if (j > i) out.push(`${steps[i].id} comes before ${steps[j].id}, which it needs`) })) }
  return out
}
export function report(journal, tools = TOOLS) {
  const s = read(journal), at = k => s.steps.filter(x => k.includes(s.state[x.id]))
  return { status: s.end || 'interrupted', done: at(['done']), undone: at(['undone']), madeUp: at(['undone']).filter(x => tools[x.tool].undo !== 'exact'), failed: at(['failed']), unknown: at(['unknown', 'undo-unknown']), notStarted: s.steps.filter(x => !s.state[x.id]),
    stranded: s.undoing ? at(['done', 'stays']).filter(x => tools[x.tool].undo !== 'exact' || s.state[x.id] === 'stays') : [] }
}

/* store: { list() -> entries, append(entry) }   world: { call(tool, args, key), lookup(key), undo(key) }, all async
   approve(steps) -> true or false              replan(report) -> { steps } to go on another way, or null to undo */
export async function run({ store, world, run: name = 'run', approve = async () => true, replan = async () => null, tools = TOOLS, tries = 3, maxRevisions = 4 }) {
  const log = e => store.append(e), key = id => `${name}/${id}`
  const attempt = async step => {
    const c = tools[step.tool]; let started = read(await store.list()).state[step.id] === 'start'
    for (let i = 0; i < tries; i++) {
      if (started) { // we asked before and don't know how it went
        if (c.lookup) { try { if (await world.lookup(key(step.id))) return log({ t: 'done', id: step.id }) } catch (e) { if (!(e instanceof Timeout)) throw e; continue } }
        else if (!c.key) return log({ t: 'unknown', id: step.id }) // asking twice could do it twice
      } else { await log({ t: 'start', id: step.id }); started = true }
      try { await world.call(step.tool, step.args, key(step.id)); return log({ t: 'done', id: step.id }) }
      catch (e) { if (e instanceof Refused) return log({ t: 'failed', id: step.id, why: e.message }); if (!(e instanceof Timeout)) throw e }
    }
    // Still no answer. One last look, then admit that we don't know.
    if (c.lookup) try { if (await world.lookup(key(step.id))) return log({ t: 'done', id: step.id }) } catch (e) { if (!(e instanceof Timeout)) throw e }
    return log({ t: 'unknown', id: step.id })
  }
  for (;;) {
    const j = await store.list(), s = read(j)
    if (s.end) return report(j, tools)
    if (s.steps.some(x => s.state[x.id] === 'unknown')) return { ...report(j, tools), status: 'needs a person' } // answer() continues from here
    if (s.undoing) {
      // Newest first. An undo names the effect it removes, so repeating it is harmless.
      const next = s.steps.filter(x => s.state[x.id] === 'done').at(-1)
      if (!next) { const r = report(j, tools); await log({ t: 'end', status: r.unknown.length ? 'stopped, some undos unknown' : r.stranded.length ? 'stopped, some effects stay' : 'undone' }); continue }
      if (tools[next.tool].undo === null) { await log({ t: 'stays', id: next.id }); continue }
      let ok = false, lost = false
      for (let i = 0; i < tries && !ok; i++) try { await world.undo(key(next.id)); ok = true } catch (e) { if (e instanceof Timeout) lost = true; else if (!(e instanceof Refused)) throw e }
      await log({ t: ok ? 'undone' : lost ? 'undo-unknown' : 'stays', id: next.id }) // a lost reply may mean it was undone; continue
    }
    if (s.denied) { await log({ t: 'undo-all' }); continue }
    if (s.failed) {
      const next = s.revisions < maxRevisions ? await replan(report(j, tools)) : null
      if (!next) { await log({ t: 'undo-all' }); continue }
      // New ids, so keys never clash. Anything already done with the same arguments is not done again.
      const have = new Set(s.steps.filter(x => s.state[x.id] === 'done').map(same)), tag = 'r' + s.revisions, fresh = next.steps.filter(x => !have.has(same(x))), ids = new Set(fresh.map(x => x.id))
      const steps = fresh.map(x => ({ ...x, id: tag + x.id, needs: (x.needs || []).filter(n => ids.has(n)).map(n => tag + n) }))
      await log(problems(steps, tools).length ? { t: 'undo-all' } : { t: 'plan', steps }); continue
    }
    const next = s.steps.find(x => !['done', 'undone', 'failed', 'stays'].includes(s.state[x.id]))
    if (!next) { await log({ t: 'end', status: 'finished' }); continue }
    if (tools[next.tool].undo === null && !s.approved.has(next.id + same(next))) {
      // The point of no return: one question that covers every step left that can't be undone, with its exact arguments.
      const ask = s.steps.filter(x => tools[x.tool].undo === null && !['done', 'failed'].includes(s.state[x.id]))
      await log(await approve(ask) ? { t: 'approve', what: ask.map(x => x.id + same(x)) } : { t: 'deny' }); continue
    }
    await attempt(next)
  }
}
// A person says whether an unknown step happened.
export const answer = (store, id, happened) => store.append(happened ? { t: 'done', id } : { t: 'retry', id })
