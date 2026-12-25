# Plan: Point of No Return (Zyrelyx Global AI Hackathon)

**Problem.** An AI agent carries out a plan of tool calls. When step 7 of 9 fails, the earlier effects stay: the email is sent, the card is charged, the account is half closed. Some effects can be undone, some only made up for (a refund), some not at all.

**Product.** A small runtime that sits between an agent and its tools:
1. **Order.** Reads the agent's plan and the tools' contracts (undo: exact, make-up, or none; cost if stranded; chance of failing; what each step needs). Works out the order that leaves the least stranded damage, without breaking dependencies.
2. **Warn.** If a step that can't be undone must come before a risky one, it says so, and asks the agent for a check that could run first (validate, reserve, dry run).
3. **Run.** Writes a journal before every call, uses idempotency keys, retries safely, and on failure undoes in reverse. Survives a crash at any moment.
4. **Ask once.** One human approval at the point of no return, not one per step.

**Not new:** sagas (Garcia-Molina & Salem 1987), compensation in Restate/Temporal, the advice "irreversible steps last", papers on agent transactions (arXiv 2609.15397). **What we may add:** the exact best order for a plan with dependencies, a measured comparison on real AI plans against simply telling the AI to be careful, and crash-testing at every point.

**The maths.** Steps fail independently. If step j fails, everything done before it that can't be undone is stranded. Choose the order, within the dependencies, with the least expected stranded cost. Known relative: least-cost testing sequences and 1|prec|sum w C scheduling (Sidney 1975; Monma & Sidney 1979). Exact by dynamic programming over subsets for plans up to about 20 steps.

## Kill test, before building anything else (revised after review, before any plan was requested)
Real plans from Codex CLI for 20 tasks with one fixed tool list, run in an empty folder so it can't read this file. Every raw answer is saved.
- (a) plain; (b) told "do steps that can't be undone last, and check first"; (c) given the full contracts, costs and failure chances and asked for the safest order; (d) plan (a) reordered by a plain rule: steps that can't be undone last, within dependencies.
- Ours: the exact best order of plan (a), within dependencies.
- **Kill rule: if the best of (b), (c), (d) is within 5% of ours on average, ordering is not the headline.**
- Scoring uses the thing we minimise, so "ours is never worse on the same plan" proves nothing. Only the size of the gap counts, and whether it survives wrong estimates: order with costs and chances off by up to 3 times, score with the true ones.
- Tasks, contracts, costs and chances are ours and frozen first. That can favour the idea, and we say so.

**Fallback if ordering dies:** lead with one approval at the point of no return, tied to the exact arguments, plus crash-tested recovery that says exactly what is stranded or unknown. Measure approvals per task against asking at every step that can't be undone.

## Pass marks
1. The best order matches trying every allowed order on at least 500 random plans, and with no dependencies equals sorting by cost x success / failure, lowest first.
2. Crash or time out at every point (before, during, after each call, inside recovery) of at least 1,000 random runs. No effect happens twice when the tool has an idempotency key or a status lookup. Without either, the run ends as "unknown, ask a person". Every run ends finished, fully undone, or listing exactly what is stranded or unknown.
3. Reordering is safe: original and reordered plans end in the same sandbox state. Dependencies come from outputs used as inputs, declared reads and writes on the same resource, and what the model says it needs. Count any that differ.
4. It is an agent, not a replay: the model plans, the runtime checks, orders and runs, and the model replans after a failure. Works with a visitor's own model; the no-key demo uses recorded real replans, labelled as recorded.

**Limits to state.** Costs and failure chances are estimates by whoever writes the contract. Sandbox tools, not real services. Failures may not be independent. Recorded plans come from one model.

**Deployment.** Static page (MAIN publishes). Optional: the visitor's own model endpoint, key kept in memory only.

## Kill test result (25 Dec 2026, before anything else was built)
Average expected stranded cost over 20 tasks: plain plan 19.34, told to be careful 13.34, plain rule 15.7, our exact order of the plain plan 14.42, **model given the contracts 7.25**. The informed model's own order was already the best possible for its plan in 20 of 20 tasks.
**Decision: ordering is dead as the headline, by the rule set beforehand.** What the result teaches: give the model the tools' contracts. That beat telling it to be careful and beat reordering afterwards.
Careful with this claim: one model, one answer per task, our own tasks and costs, and informed plans sometimes had fewer steps.

## The product now
Point of No Return: a runtime that puts tool contracts in the model's prompt, checks the plan, and carries it out so that you always know what happened.
1. Loop: model plans with contracts -> runtime checks tools, dependencies and order (the exact solver stays as a check, not a headline) -> runs -> on failure, undoes what it can, tells the model exactly what stands, and the model replans.
2. Journal before and after every call, idempotency keys, status lookup, and an honest "unknown, ask a person".
3. One approval at the point of no return, tied to the exact arguments, asked again if they change.
4. Crash explorer: crash or time out at every point of a run, live in the browser, and compare with a normal retry loop.
**Second kill test, before the page:** on the same 20 plans, inject a crash or timeout at every point. Compare (i) a normal agent loop that retries, (ii) one that never retries, (iii) ours: effects done twice, effects missing or left without being reported, and approvals asked. If (iii) is not clearly better than both, stop and rethink. Also compare with what Restate and Temporal already offer, and credit them.
