# Owed

Owed adds up what banks owe you for being late, and shows your next step. It is our entry for the Open Agentic Web Challenge. The banks in it are made up.

- Full plan and who does what: [docs/plan.pdf](docs/plan.pdf)
- The rules and their sources: [docs/problem-statement.md](docs/problem-statement.md)

| Folder | What goes in it | Owner |
|---|---|---|
| `plain/` | The plain websites, before the agent version | each owner |
| `owed/` | The Owed desk | Anhad |
| `bank-one/` | Demo Bank One | Pratham |
| `bank-two/` | Demo Bank Two | Pratham |
| `proxy/` | The free-AI helper (Cloudflare Worker) | Pratham |
| `docs/` | Plan and notes | both |

`owed/`, `bank-one/` and `bank-two/` do not exist yet. The challenge's skill creates them, and it needs them not to exist beforehand.

Clone the challenge repo next to this one:

```
git clone https://github.com/cognizant-ai-labs/agentic-web.git
```

## House rules

- Pull before you push. Push only your own folders. Never force-push.
- Never commit API keys or secrets.
- Pushing does not update the live sites. Use the deploy commands in the plan.
- No AI co-author lines in commits.
