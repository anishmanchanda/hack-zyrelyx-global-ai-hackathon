// Planners. Each has plan(task) and replan(task, report), and returns { steps, why } or null.
import { PROMPTS, parse, replanPrompt } from './prompts.js'
import { problems, same } from './runtime.js'
const why = text => { try { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)).why } catch { return undefined } }

// Any chat model that speaks the OpenAI-style API. The key stays in this object and goes only to `url`.
export function chatModel({ url, model, key, fetch: f = globalThis.fetch, seconds = 90 }) {
  const ask = async messages => {
    const res = await f(url.replace(/\/$/, '') + '/chat/completions', { method: 'POST', signal: AbortSignal.timeout(seconds * 1000), headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify({ model, messages }) })
    if (!res.ok) throw Error(`The model's server answered ${res.status}`)
    const text = (await res.json()).choices?.[0]?.message?.content; if (typeof text !== 'string') throw Error('The model sent an empty answer'); return text
  }
  // One chance to fix a plan with problems; after that the runtime refuses it.
  const checked = async (prompt, mayStop) => {
    const messages = [{ role: 'user', content: prompt }]
    for (let i = 0; i < 2; i++) {
      const text = await ask(messages); if (mayStop && /"steps"\s*:\s*\[\s*\]/.test(text)) return null
      const steps = parse(text), bad = steps ? problems(steps) : ['the answer was not a plan in JSON']; if (!bad.length) return { steps, why: why(text) }
      messages.push({ role: 'assistant', content: text }, { role: 'user', content: `That plan has problems: ${bad.join('; ')}. Send the whole corrected plan as JSON only.` }); if (i) throw Error('The plan still has problems: ' + bad.join('; '))
    }
  }
  return { plan: task => checked(PROMPTS.informed(task)), replan: (task, rep) => checked(replanPrompt(task, rep), true) }
}
// Real answers recorded earlier from Codex. Knows only the failures that were recorded; for anything else it gives up, so the runtime undoes.
export const recorded = entry => ({ plan: async () => ({ steps: entry.steps }), replan: async (task, rep) => { const f = rep.failed.at(-1); return entry.replans.find(r => same(r.failed) === same(f))?.answer ?? null } })
