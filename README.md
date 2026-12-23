# Owed

Owed adds up what Indian banks may owe you for being late under Reserve Bank of India (RBI) rules, and shows your next step: failed UPI, IMPS and ATM transactions, late property documents, card closure and credit report fixes. It is our entry for the Open Agentic Web Challenge. The sample banks and records are fictional. The amounts are educational estimates.

Three small websites work together in your browser:

- **Owed** (`owed/`) is the desk. It asks your permission before it talks to a bank.
- **Demo Bank One** (`bank-one/`) holds fictional UPI payment and credit card records.
- **Demo Bank Two** (`bank-two/`) holds fictional loan papers and credit report records.

Each bank has its own agent. After you allow a bank, the desk requests the records listed on its permission card. The record comes back as private context that never goes into an AI model's prompt. Plain JavaScript (`owed/rules.js`) does the sums using the RBI rules, and the page shows the rule, the deadline and your next step.

**Live:** https://owed-desk.pages.dev (the two banks: https://owed-bank-one.pages.dev and https://owed-bank-two.pages.dev).

By default the agents follow a scripted model inside the browser, so the demo is free and needs no key. To run the same agents on a real model, open **Agent settings** and paste a key for an OpenAI-compatible provider. The page holds the key in memory until reload or reset and sends it to your chosen provider for model requests. With a model enabled, **Describe a delay** also sends your description to that provider. Use fictional details only.

**My cases** works on your own dates, without contacting a bank, and draws up your bill with a draft letter for each case with an outstanding estimate. Demo letters are fictional examples. Owed never files a complaint.

## Try it on your computer

You need Node.js 22.15 or newer. Nothing else is installed.

```sh
npm test
npm run dev
```

Open http://127.0.0.1:8080/ and choose **Check what they owe me**. [START-HERE.md](START-HERE.md) explains every step.

## What is in each folder

| Folder | What is in it | Looks after it |
| --- | --- | --- |
| `owed/` | The desk: the page, the agent network, the calculator, the guided tour | Anhad |
| `bank-one/`, `bank-two/` | The two fictional banks, each with its own agent | Pratham |
| `proxy/` | An optional Cloudflare Worker for a free hosted model, not part of the submission | Pratham |
| `plain/` | The three sites before the agents were added | both |
| `scripts/`, `tests/` | The local server, the organisers' checks and the tests | both |
| `screenshots/` | Pictures of the running sites | both |
| `docs/` | The rules and their sources, setup and deployment guides, the submission text | both |

The rules and their sources are in [docs/problem-statement.md](docs/problem-statement.md).

## Checks

- `npm test` runs the Node test suite. The [local setup guide](docs/Local-Setup.md) covers browser and optional integration checks.
- `npm run check:spec` runs the organisers' network checks. It needs the `agentic-web` repository next to this folder.
- `npm run check:stage1` runs the organisers' Stage 1 conformance check against the three local sites. See [docs/Stage1-Notes.md](docs/Stage1-Notes.md).

To clone the challenge repository next to this one (run this from inside the project folder):

```sh
cd ..
git clone https://github.com/cognizant-ai-labs/agentic-web.git
cd -
```

## Putting it online

[docs/Deploy-Windows.md](docs/Deploy-Windows.md) deploys the three sites, and [docs/Post-deploy-checklist.md](docs/Post-deploy-checklist.md) checks them. Pushing code does not update the live sites.

## House rules

- Pull before you push. Never force-push.
- Agree before changing the other person's folder.
- Never commit API keys or secrets.
- No AI co-author lines in commits.

## Licences

Our code is under the [MIT License](LICENSE). The browser runtime in each site's `runtime/` folder comes from [Cognizant's agentic-web repository](https://github.com/cognizant-ai-labs/agentic-web) and keeps its own licence, included at `owed/runtime/LICENSE` for the desk and `agentic-web-LICENSE` in each bank folder. The Inter and Newsreader fonts are under the SIL Open Font License 1.1. The font licences are bundled with their respective sites.
