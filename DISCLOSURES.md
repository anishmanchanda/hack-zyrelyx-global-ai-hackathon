# Disclosures

**AI assistance.** Claude (Anthropic) and OpenAI Codex wrote the code, prompts, tests and text. Claude chose the idea, set the pass marks, and wrote the contracts, runtime, sandbox, tests and experiments. Codex built the page from Claude's written specification.

**Models in the product.** The recorded plans and replans came from the Codex CLI with its default model on 25 December 2026. Every raw answer is in `results/plans` and `results/replans`. Visitors can use their own model.

**What is recorded and what is live.** In the demo without a key, only the model's answers are recorded. The runtime, services and failures run live.

**Earlier work.** No earlier code. Everything was written for this hackathon, starting on 25 December 2026. See "Earlier work" in the README for ideas we build on.

**Our own test setup.** We made up the 20 tasks, the tools, their costs and failure chances, and the rival ways of running plans. The tasks and costs were fixed before the model saw them. After the first experiment we changed two tools: plain email now takes no key and has no status lookup, and bulk email has a lookup but no key. This makes the crash test harder for every method that relies on keys, and it is where ours differs most.

**Libraries.** None. Tests use Node's built-in test runner.

**Not tested.** No real service, company or user has used this.

**Licence.** MIT, see `LICENSE`.
