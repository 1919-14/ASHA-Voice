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
