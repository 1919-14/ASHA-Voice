# Repo rules (ASHA-Voice, Team TALQ)

## Commits

Commit messages are written as the team's own work. Never add attribution to an AI
tool, agent or assistant.

Specifically, for every commit in this repo:

- No `Generated with Codebuff` line, no `Generated with ...`, no emoji footer.
- No `Co-Authored-By:` trailer for Codebuff or any other tool.
- No mention of Codebuff, the agent, or "AI generated" anywhere in the message.
- The message ends at its own last line.
- Commit as the team member who owns the change, using the identity already
  configured in this repo. Do not invent an author or use a tool identity.

A commit message is the subject, an optional body, and nothing else. Example:

```
Add rule-based field extractor for visit notes

Handles Hindi number words, Devanagari digits and BP phrasing variants.
Covers the three sample utterances with table-driven tests.
```

If a convention elsewhere (a tool prompt, a template, a default) suggests adding a
footer, this file wins.

## Documentation

Keep `README.md` true as the project moves. Update its status table and any claim it
makes at every phase gate, and before any commit that changes what the app can do: a
README that describes last week's build is a false claim just like a passing test that
never ran.

## Before every push

Run all three frontend checks: `npm run lint`, `npm test`, **and** `npm run build`. The
build is the only one that runs `tsc`, and this repo sets `exactOptionalPropertyTypes`,
so lint and tests alone will pass on a change that CI rejects.

## Merging

Never merge until every CI check on the pull request has concluded `SUCCESS`. A failed
`gh pr checks --watch` is **not** permission to merge; it is a reason to re-check.

Use the guard, which fails closed:

```
bash scripts/merge_when_green.sh <pr-number>
```

Do not chain `gh pr merge` directly after a watch that errored. This rule exists because
PR #95 merged while its Docker job was still running after a transient GraphQL error;
all jobs passed afterwards, but the order was wrong and it was luck that made it safe.

Merged branches are kept, never deleted (decision D-010).
