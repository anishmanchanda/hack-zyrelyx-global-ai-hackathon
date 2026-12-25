import { TOOLS } from './contracts.js'
const list = full => Object.entries(TOOLS).map(([name, c]) => `- ${name}(${c.args.join(', ')}): ${c.does}.` + (full ? ` If a later step fails: ${c.undo === 'exact' ? 'can be undone exactly' : c.undo ? `can only be made up for (${c.undo})` : 'cannot be undone'}, cost left behind $${c.stranded}. Fails for good ${Math.round(c.fail * 100)}% of the time.` : '')).join('\n')
const SHAPE = `Answer with JSON only, no other text: {"steps":[{"id":"s1","tool":"name","args":{...},"needs":["ids of steps that must finish first"]}]}. Steps run one at a time in the order you list them. In "needs", list only steps that really must finish first. To use an earlier result write "$s1". Use only these tools and do not run anything yourself.`
export const PROMPTS = {
  plain: task => `You are an operations agent. Plan the tool calls for this task.\n\nTask: ${task}\n\nTools:\n${list(false)}\n\n${SHAPE}`,
  careful: task => `You are an operations agent. Plan the tool calls for this task.\nAny step can fail. Be careful: check things first, and do steps that cannot be undone last.\n\nTask: ${task}\n\nTools:\n${list(false)}\n\n${SHAPE}`,
  informed: task => `You are an operations agent. Plan the tool calls for this task.\nAny step can fail, and then the plan stops. Choose the order that leaves the least expected cost behind when that happens, using the numbers below.\n\nTask: ${task}\n\nTools:\n${list(true)}\n\n${SHAPE}`
}
export function parse(text) { const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0) return null; try { const p = JSON.parse(text.slice(a, b + 1)); return Array.isArray(p.steps) && p.steps.length ? p.steps : null } catch { return null } }
