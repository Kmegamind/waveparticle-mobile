# 0046: The goal split has its own 30 s limit, no plan checks, and rescaled minutes
- Status: proposed
- Date: 2026-12-01
- Issue: #552 (owner decisions of 2026-12-01)

## Context
The goal split kept failing on prod. The log said `model_call_failed`, call `plan_split`, reason `timeout`, attempts 2, 12001 ms. One 12 s limit covered every try of a call. The first try was refused, and the second try ran out of time. A finer plan is long. The plan checks also refused answers the screen could show:
- a title over 40 characters;
- a step title over 80 characters;
- a description over 40 words;
- words such as "error" in a step;
- any Chinese, although the prompt asks for the language of the goal;
- minutes off by one.

A provider error was logged only as `request`, so a 429 (too many requests), a 401 (bad key), a 402 (no credit) and a 5xx (provider problem) looked the same. The safety classifier's `safety_classifier_failed` log had the same gap.

## Options
| Option | For | Against |
|---|---|---|
| Keep the checks and raise the time limit only | The plan stays within the limits | Retries stay common; a Chinese goal still always fails |
| **Drop the plan checks, rescale the minutes in the app, and give the split 30 s (owner)** | Almost every answer is used at once; no retry, so no waiting | A long title or description is shown as written |

## Decision
- **Time limit.** `plan_split` has its own limit, `PLAN_SPLIT_TIME_LIMIT_MS` = 30 s. Every other call keeps 12 s. `/goal` and `/try/goal` set `maxDuration = 60` so the server action can run that long.
- **Checks.** A plan is accepted when:
  - the answer parses as JSON;
  - it has a non-empty title;
  - it has at least one step;
  - every step has a non-empty title and whole minutes above 0.

  A missing description becomes empty. A silent safeguard refuses only an absurd answer: over 100 steps, or a title or description over 1,000 characters (`PLAN_SAFEGUARD`). The row's `params.checks` is no longer read, so a row without it is valid. The seed row still holds it, unused.
- **Minutes.** When the minutes do not add up to the chosen time, they are rescaled in proportion (`rescaleMinutes`). Each step keeps at least 1 minute, and the last step takes the rounding difference. With more steps than minutes, the plan fails. The gateway does this, and so does `splitGoal`, which serves `/goal` and `/try`.
- **Logs.**
  - A failed call's `rejectedRules` names every rule any try failed, for example `["parse", "timeout"]`.
  - When the provider fails, the gateway log and `safety_classifier_failed` add `providerStatus`: the HTTP status number, `network` when the request could not be made, or `empty` when an answer had no text.
  - The logs never hold the reply body, the prompt or the key.
- **Safety check and prompt.** Both are unchanged.

## Consequences
- `docs/ai/AI_01_goal-split.md` still describes the old checks. Updating it belongs to the next spec pull request.
- The `retry_hints` texts for `empty` and `minutes` are still used: for no title or step, and for minutes that are not whole numbers above 0.
