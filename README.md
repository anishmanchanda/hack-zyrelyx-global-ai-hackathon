# Point of No Return

**When an AI agent breaks halfway, know exactly what it did.**

An agent refunds a customer, then loses the connection. Did the refund go through? If it tries again, the customer may be paid twice. If it doesn't, they may not be paid at all. Most agent loops guess.

Point of No Return runs between an agent and its tools. It writes down every step before and after it happens. If something breaks, it checks instead of guessing, undoes what it can, tells the model what is still in place, and lets it find another way. It asks a person once, just before the first step that can't be undone. When nobody can know what happened, it says so.

![A plan with the line before the first step that can't be undone](docs/top.jpg)

Demo: https://anishmanchanda.github.io/hack-zyrelyx-global-ai-hackathon/ · Video: https://youtu.be/pmfCOJgj2PE · [How it is built](ARCHITECTURE.md)

## Try it

You need Python 3 to serve the page, and Node 20 or newer for the tests. There is nothing to install.

```bash
PORT=8000 sh run.sh   # then open http://127.0.0.1:8000
sh test.sh
```

The page needs no key. Pick a task, choose where it should break, and press Run. The model's answers were recorded from a real model. The runtime, the services and the failures run live in your browser.

**Use your own model.** Enter the address of any server with an OpenAI-style chat API that accepts requests from web pages. Your key stays in the tab. With the Codex CLI installed, `node tools/codex-server.mjs` starts a local one at `http://127.0.0.1:8788/v1`. This helper only works with the page opened from your own computer, not the live site.

## Does it work?

We took 20 real plans from a model and broke every point of a normal run of each one: a refused call, a lost request, a lost reply, or a crash before or after every write. Failures during an undo were only tried in the random two-failure runs. Four ways of running the same plans:

| One failure at every point | Broken runs | Did something twice | Reported wrongly | Asked a person |
|---|---|---|---|---|
| Retry, no keys | 658 | 282 (43%) | 0 | never |
| Checkpoints, retries and idempotency keys | 658 | 69 (10%) | 0 | never |
| The same, but only one try when a tool takes no key | 658 | 46 (7%) | 23 (3%) | never |
| **Point of No Return** | 966 | **0** | **0** | 102 (11%) |

Ours has more runs because it writes to its journal more often, so there are more places to break it.

With two random failures in the same run (4,000 runs), ours still did nothing twice and reported nothing wrongly. It asked a person in 14%.

**Where the difference comes from.** If every tool accepted an idempotency key, the second row would do as well as ours. Many don't: a plain email server will happily send the same message twice. After our first experiment we made plain email accept no key and no status check, and bulk email accept no key. That is where ours differs most. For those, ours looks up the status if it can, and otherwise asks. That is the cost: 102 of its 966 broken runs stop and wait for a person.

It also asks for fewer approvals. Asking before each step that can't be undone would mean 33 questions over the 20 plans. Asking once per plan means 20.

`node bench/crash.mjs` reproduces this in a few seconds. The rivals are in [bench/rivals.mjs](bench/rivals.mjs). We wrote them, so they stand for common patterns, not for any product.

## Our first idea didn't work

We started out to reorder an agent's plan so that steps that can't be undone come last. Before building it, we set a rule: if simply telling the model to be careful came within 5% of our exact best order, we would drop the idea. Average expected cost left behind over 20 tasks:

| Plan | Cost left behind |
|---|---|
| Plain | $19.34 |
| Plain, steps that can't be undone moved last | $15.70 |
| Plain, in our exact best order | $14.42 |
| Model told to be careful | $13.34 |
| **Model given each tool's costs, failure chances and undo rules** | **$7.25** |

So we dropped it. When the model saw the tools' contracts, its own order was already the best possible for its plan in all 20 tasks. That is why the runtime now puts the contracts in the prompt. This is one model, one answer per task, with tasks and costs we made up. `node bench/kill.mjs` reproduces the scores from the saved answers.

## Limits

- **The services are a sandbox.** Nothing here has run against a real bank, email or shipping service.
- **The cheapest order isn't always sensible.** In one real plan the model paid a contractor before signing the contract, because our costs made that order cheapest. Costs don't replace common sense, which is one reason a person approves the plan.
- **It trusts the contracts.** If a tool's contract says it can be undone and it can't, the runtime will be wrong.
- **A status check can come too early.** If a slow request arrives after it, a tool with no duplicate key can still act twice. The sandbox does not test this.
- **Undo must name what it undoes,** so that repeating it is harmless.
- **A person can answer wrongly** when asked whether something happened.
- **It runs one step at a time,** with one runner per journal. The browser demo keeps its journal in memory, so closing the tab loses it. A real deployment needs a durable store.

## Earlier work

Undoing steps in reverse is the saga pattern (Garcia-Molina & Salem, 1987). Workflow engines such as Temporal and [Restate](https://docs.restate.dev/ai/patterns/rollback) offer durable steps, retries and compensation. ["When Tool Calls Succeed but Workflows Fail"](https://arxiv.org/abs/2609.15397) describes what goes wrong between agents and tools. We combine these ideas for agents: contracts in the prompt, replanning from the journal, one approval tied to exact arguments, and an honest "nobody knows". Everything is small enough to break in a browser.

Claude and OpenAI Codex wrote the code. See [DISCLOSURES.md](DISCLOSURES.md). MIT licence.
