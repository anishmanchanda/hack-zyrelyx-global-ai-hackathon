# Submission text

## Project name
Point of No Return

## Tagline
When an AI agent breaks halfway, know exactly what it did.

## Links
- Live demo: [[DEMO]]
- Code: [[REPO]]
- Walkthrough video: [[VIDEO]]
- Team members: add every member on Devpost before the deadline

## Track
Machine Learning/AI

## Built with
JavaScript, HTML, CSS, Node.js test runner, OpenAI Codex CLI, Claude

## Inspiration
An agent refunds a customer, then loses the connection. Did the refund go through? If it tries again, it may pay twice. If it stops, it may not have paid at all. Most agent loops guess.

## What it does
Point of No Return runs between an agent and its tools.
- **Plans with facts.** The model sees each tool's contract: what it changes, whether it can be undone and what is left behind if it can't.
- **Writes everything down.** Every step goes in a journal before and after it runs, so a crashed run can carry on.
- **Checks instead of guessing.** After a lost reply it looks up what happened. If nobody can know, it asks a person.
- **Asks once.** One approval, just before the first step that can't be undone, showing the exact arguments.
- **Finds another way.** When a step fails, the model hears what is still in place and replans, or gives up and everything that can be undone is undone.

## How we built it
Plain JavaScript with no packages. The journal is the only state: the runtime reads it, works out where things stand and decides the next step. That makes recovery the same as normal running. The model connection works with any OpenAI-style chat API that accepts requests from web pages. In the no-key demo, the model's answers are recorded and everything else runs live in the browser. 
## Architecture and setup
1. **Model.** Gets the task and every tool's contract, and returns a plan as JSON. It can be any OpenAI-style chat model.
2. **Check.** Refuses unknown tools, missing details and impossible orders before anything runs.
3. **Runtime loop.** Reads the journal, works out where things stand, decides one next step, writes it down, does it, and writes down the result.
4. **Tools.** Each one needs three functions: call, look up and undo.
5. **Person.** Approves steps that can't be undone, and answers when nobody can know what happened.

**Edge cases.** After a crash or a lost reply it looks up what happened. If the tool has no lookup, it repeats the step only if the tool takes a duplicate-prevention key, and otherwise asks. If a tool refuses, the model replans, and finished work is never repeated. A broken plan gets one correction and then stops.

**Run it.** You need Python 3 to serve the page, and Node 20 or newer for the tests. Nothing to install.
- `PORT=8000 sh run.sh`, then open http://127.0.0.1:8000
- `sh test.sh` runs the tests
- `node bench/crash.mjs` repeats the failure test

ARCHITECTURE.md has the full design.

**AI tools:** Claude (Anthropic) and OpenAI Codex wrote the code, prompts, tests and text. Codex is also the model whose plans we recorded. **Libraries:** none.

## Does it work?
We took 20 real plans from a model and broke every possible point of each one.

| One failure at every point | Broken runs | Did something twice | Reported wrongly | Asked a person |
|---|---|---|---|---|
| Retry, no keys | 658 | 282 (43%) | 0 | never |
| Checkpoints, retries and idempotency keys | 658 | 69 (10%) | 0 | never |
| The same, but only one try when a tool takes no key | 658 | 46 (7%) | 23 (3%) | never |
| **Point of No Return** | 966 | **0** | **0** | 102 (11%) |

Ours has more runs because it writes to its journal more often, so there are more places to break it.

With two random failures per run, over 4,000 runs, ours still did nothing twice and reported nothing wrongly.

The services are a sandbox, and we wrote the rival methods to stand for common patterns, not any product. If every tool accepted an idempotency key, the second row would do as well as ours. Many don't.

## Challenges we ran into
**Our first idea failed, and we dropped it.** We wanted to reorder an agent's plan to put risky steps last. We set a rule for giving up before testing it. Then we found that a model given the tools' contracts already chose the best order for its own plan in all 20 tasks. Its plans left behind an expected $7.25 on average, against $14.42 for our reordering of its plain plans. So we put the contracts in the prompt and built the part the model can't do: knowing what really happened.

## What we learned
Models can plan well when they get the facts. They can't know whether a lost message was delivered. That needs a journal, a way to check, and sometimes a person.

## What's next
Adapters for real payment, email and ticket services, a durable shared journal with one runner per run, and a trial with a team that runs agents today.

## Images
- docs/top.jpg: a plan with its point of no return
- docs/ask.jpg: the runtime asks when nobody can know
- docs/everywhere.jpg: every failure, four methods
- docs/mobile.jpg: on a phone

## Video script (about 3 minutes)
Film it on the local page, because shot 8 needs the local model server. Start it first with `node tools/codex-server.mjs`.

1. **0:00** Show the kettle task. Say: "This AI agent has to refund a customer, log a return and send an email. What happens if it breaks halfway?"
2. **0:12** Point at the red line. Say: "These steps can be undone or made up for. After this line, one can't. That's the point of no return."
3. **0:24** On **refund_payment**, choose **Program crashes just after**. Press **Run**. Say: "The refund goes out, then the program crashes."
4. **0:38** Press **Restart from the journal**. Say: "It reads the journal, checks with the payment service, and sees the refund already happened. It doesn't pay twice."
5. **0:52** Press **Go ahead**. Say: "It asks once, with the exact details, before anything that can't be undone."
6. **1:00** Tick **Raw** above the journal. Say: "This journal is the only state. Every step is written down before and after it runs."
7. **1:10** Untick **Raw**. Press **Reset**. On **send_email**, choose **Reply gets lost after it happened** and run it. Say: "This email service can't tell us if the message went out. So it doesn't guess. It asks."
8. **1:26** Answer **Yes, it happened**. Choose **Use my own model**, enter `http://127.0.0.1:8788/v1`, model `codex`, and a new task. Press **Make plan**. Say: "This is a live model planning a new task."
9. **1:42** Set the refund to **Tool refuses** and run it. Say: "The refund fails. The model hears what's already done, and finds another way."
10. **1:58** Scroll to **Break it everywhere** and press **Test this plan**. Say: "Now we break every point. Black squares did something twice. Ours has none. It asks a person instead."
11. **2:14** Scroll to **Architecture**. Say: "The model only proposes. A check refuses broken plans. The runtime reads the journal, works out where things stand, and decides one next step. Restarting after a crash is the same code as carrying on."
12. **2:32** Show the loop in `src/runtime.js`, then the `send_email` line in `src/contracts.js`. Say: "Each tool has a contract: can it be undone, can we look it up, is it safe to repeat? Email says no to all three, so the runtime stops and asks."
13. **2:48** Scroll to **Our first idea didn't work**. Say: "We first tried reordering plans. The model did it better by itself, so we built the part a model can't do."
14. **2:58** Say: "Point of No Return. Know exactly what your agent did."
