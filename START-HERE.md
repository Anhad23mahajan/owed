# Owed · start here

Owed estimates compensation for Indian banking delays. The sample uses fictional records at two independent sites. The desk does the arithmetic in this browser and shows the RBI source, deadline, deductions and next step.

## Run in a minute

1. Open the project folder. Install [Node.js](https://nodejs.org/) 24 LTS or 22.15 and later.
2. Open a terminal inside the project folder. Run these commands. The project has no npm dependencies.

```sh
node --version
npm test
npm run dev
```

3. Leave that terminal running. Open **[Owed at 127.0.0.1:8080](http://127.0.0.1:8080/)**. Do not substitute localhost for 127.0.0.1 here. These sites rely on distinct hosts.
4. Choose **Check what they owe me** and then **Allow once** for each fictional bank. Expect **₹50,400**. This includes ₹400 for a UPI delay and ₹50,000 for late loan papers. To test refusal, choose **Check again**, allow Bank One and decline Bank Two. Only ₹400 remains. Repeat and decline both to see no estimate.
5. Use **How to use → Start guided tour** for nine callouts. **Change scenario → All four cases** adds card closure and credit reporting. Select a receipt line to check the dates and rate. **View sample letters** flips the receipt. The optional draft checkbox adds a separate editable draft to each eligible case. **My cases** works on your own dates, including ATM and IMPS failures, and draws your bill. Nothing is filed.
6. Stop the three servers with Ctrl+C.

| Site | Exact local address | Owner |
| --- | --- | --- |
| Owed desk | http://127.0.0.1:8080/ | Anhad |
| Demo Bank One | http://localhost:8081/ | Pratham |
| Demo Bank Two | http://[::1]:8083/ | Pratham |

The default browser runtime follows a scripted tool sequence, so the demo is free and needs no key. With your own model, **Describe a delay** is read by the story-reader agent. Each bank check still uses its own site and a real read action. To run the same agents on a real model, open **Agent settings** (the gear) and paste a key for a browser-compatible, OpenAI-style provider. The page holds the key in memory until reload or reset and sends it to your chosen provider for model requests. With a model enabled, **Describe a delay** also sends your description to that provider. Use fictional details only. The Worker in `proxy/` is optional and is not part of the submission.

## The organisers' Stage 1 check

Stage One of the challenge is pass or fail. To run the organisers' conformance check against the three local sites, stop `npm run dev`, then run `npm run check:stage1`. It needs Chrome and the organisers' checker (see [Stage 1 notes](docs/Stage1-Notes.md)). On 16, 17 and 23 December 2026 all three sites passed it, the last two times with the organisers' latest checker (commit `295c757`).

## Working together

- The code is at https://github.com/Anhad23mahajan/owed. Anhad and Pratham both work in it.
- Pushing code does not update the live sites. Follow [Deploy on Windows](docs/Deploy-Windows.md), then the [post-deploy checklist](docs/Post-deploy-checklist.md). The older [Worker guide](docs/Cloudflare-Deployment.md) is only for the optional Worker.

## Verification

[Testing report](docs/Testing-Report.md) · [Run locally](docs/Local-Setup.md) · [Architecture and fields](docs/Architecture.md) · [Test cases](docs/Test-cases.csv)

The three sites are live at https://owed-desk.pages.dev, https://owed-bank-one.pages.dev and https://owed-bank-two.pages.dev. They passed the organisers' Stage 1 check there on 23 December 2026 (checker commit `295c757`), and a bank check and Describe a delay with a real model (Gemini 3.5 Flash-Lite) worked on the live desk that day. No secrets are bundled.

The submission text, video script and screenshot list are in [docs/submission](docs/submission/Devpost-text.md).

LOAN-3001 explicitly assumes bank responsibility. Other loan records need evidence of responsibility before counting a late claim. Card estimates may change with other bank holidays, such as state holidays. This is an educational demo. Use fictional details only.
