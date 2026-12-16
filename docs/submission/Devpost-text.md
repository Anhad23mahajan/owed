# Owed: text to paste into the Devpost form

Everything marked {{LIKE_THIS}}, [TBD: ...] or [VERIFY AFTER DEPLOY] needs a live address, a recording or a check on the live sites before you paste it. The full list is at the end of this file.

## Project name

Owed

## Tagline options (60 characters or fewer)

1. See what your bank may owe you when it is late (46 characters)
2. Add up the RBI compensation a late bank may owe (47 characters)
3. Three sites work out what a late bank may owe you (49 characters)

## Short description

Owed is an open agentic website that estimates the compensation a bank in India may owe you under Reserve Bank of India rules when it is late, using fictional records. Two demo bank websites share their records only after you say yes, and plain code, not the AI, counts the days and the rupees.

## About the project

### Inspiration

When a bank in India is late, the Reserve Bank of India (RBI) often requires it to pay the customer for each day of delay. This covers failed UPI payments, credit cards that are not closed, slow credit report corrections and late loan property papers. Each case has its own deadline and daily amount, so a customer has to find the rule, count the days and chase each company separately.

We wanted one place that does the counting and shows the source. Every company holds its own records, so Owed asks each bank directly, and only when the visitor agrees.

### What it does

A visitor clicks "Load sample case" on the Owed desk. The sample has two fictional cases. One is a failed shop payment of 1,200 rupees from nine days ago. The other is a home loan repaid 40 days ago whose papers have not come back.

Owed shows a card asking permission to contact Demo Bank One, then another for Demo Bank Two. Each bank is a separate website on its own address. Its agent reads its own record and hands it back as private context. That means information passes between the sites without the AI model ever seeing it.

Plain JavaScript code, not the AI, then works out the amounts. The payment was four days past its five-day limit, so four days at 100 rupees gives 400 rupees. The loan papers were ten days past their 30-day limit, so ten days at 5,000 rupees gives 50,000 rupees. The total is 50,400 rupees. "View breakdown" shows the deadline, the daily rate, the RBI source and the next step. The loan example assumes the bank caused the delay, and the page says so.

"Change scenario" loads other examples, "My cases" takes a visitor's own dates, and a guided tour explains each screen. The desk can draft a letter, but it never sends anything. The amounts are estimates, not legal advice.

### How we built it

Owed is three static websites in plain HTML, CSS and JavaScript, with no framework and no npm packages, each on its own web address.

All three use the organisers' open source browser runtime (Apache 2.0), which runs the agents inside the visitor's tab. Each site publishes a manifest and an agent network file, built from a HOCON source with the organisers' build tool. The desk's agent loads the selection, asks each bank after its card is allowed, then calculates. Each bank's bridge page answers read-only calls from the Owed desk and from no other address.

The model receives only a fixed request, the names of its helpers and short status receipts. The desk counts a returned record only after checking its fields, types and dates.

The calculator is one file, owed/rules.js. It uses calendar dates in India and whole rupees, and says "needs review" when a fact is missing.

By default the agents run on a scripted model in the browser. The permission cards, bank requests, record reads and calculation all run for real, and only the model's choice of the next tool is scripted. A visitor can paste an OpenAI-compatible key in the settings to use a real model. We wrote more than 100 automated tests, including 27 dated cases.

### Challenges we ran into

Keeping private details out of the model's prompt was the hardest part. The runtime gives every tool in a round the same snapshot of private context, so loading, bank reads and calculating had to happen in separate rounds.

The rules have catches too. Card closure counts working days and state holidays vary, so that amount is only an estimate. Loan papers earn compensation only if the bank caused the delay, but a bank's record does not say who did. Only the sample loan assumes it, and other loans show "Needs review" until the visitor confirms.

### Accomplishments we are proud of

Three websites on three addresses work together in one browser tab. If a visitor declines one bank, the other result still counts, and a browser test checks that Demo Bank Two gets no request until its card is allowed. Every rupee comes from code, and tests check the last allowed day and the first late day for UPI payments and loan papers.

### What we learned

We learned how an agent network can pass information between sites without the model reading it. We learned how much detail sits inside one RBI rule. For example, the loan papers rule covers releases due from 1 December 2023, and the credit report rule covers complaints filed from 26 April 2024. We learned to test with fixed dates too, because today keeps moving.

### What's next for Owed

First, we will run the organisers' conformance check on the live addresses [VERIFY AFTER DEPLOY], try the own-key option with a real provider and test on real phones. Then we would like to add lenders other than commercial banks and share the calculator and its test table. A real bank connection would need login, authorisation and legal review.

## Built with

Tags to type into the "Built with" box:

javascript, html5, css3, svg, json, hocon, node.js, python, playwright, chromium, cloudflare-pages [VERIFY AFTER DEPLOY]

The sites themselves use plain JavaScript modules, HTML, CSS and SVG, with the organisers' open source browser runtime. Agent networks are written in HOCON (a plain configuration format) and built into JSON. Node.js runs our local server and automated tests, and Python with Playwright drives Chromium for the browser test. Remove "cloudflare-pages" if you host somewhere else.

## Try it out

| What | Address |
| --- | --- |
| Owed desk (start here) | {{DESK_URL}} |
| Demo Bank One (fictional) | {{BANK_ONE_URL}} |
| Demo Bank Two (fictional) | {{BANK_TWO_URL}} |
| Demo video on YouTube | {{VIDEO_URL}} |
| Source code | {{REPO_URL}} [TBD: the team repository is private now. Decide whether to publish a public one.] |
| Agent network file of the desk | {{DESK_URL}}/owed_desk.network.json |
| Agent manifest of the desk | {{DESK_URL}}/agent-manifest.json |

## How to test it in two minutes

You do not need an account or a key. Use current desktop Chrome or Edge. The sample dates move with today's date in India, so the sample total is the same every day.

1. Open {{DESK_URL}}.
2. Click "Load sample case" in the blue banner.
3. A card called "Allow Demo Bank One?" appears. It shows that bank's own web address and the one reference it will receive. Click "Allow once".
4. A second card called "Allow Demo Bank Two?" appears. Click "Allow once" again. To see a refusal instead, click "Decline" on either card. The other bank's result still counts.
5. After a few seconds the banner shows ₹50,400. That is ₹400 for the "UPI merchant payment" card and ₹50,000 for the "Property documents" card.
6. Click "View breakdown" on "Property documents". Read the deadline, the late days, the daily rate and the "Next step". "View RBI rule" opens the RBI document in a new tab.

Steps 1 to 6 take about two minutes. The steps below are optional.

7. Close the box, click "Change scenario", choose "All four cases", tick "Prepare a private draft for each eligible result" and click "Check records". Allow both banks. Open a breakdown and click "Review draft" to see a letter that is marked as a fictional example. It is never sent. The card closure line follows the calendar, so its amount changes from day to day.
8. Open {{BANK_ONE_URL}} in another tab. It is a separate website. Click "Run bank agent" to let that bank's own agent check its own two records.
9. To try your own model, click the gear icon at the top right ("Agent settings"). Under "Use your own model (optional)", enter an HTTPS base URL, a model name and your own key, then click "Save key and use my model". Use a restricted key with a spending limit. The key stays in the tab until you reload, and it goes only to the provider you chose. [TBD: run this step once with a real key before submitting, because so far we have tested it only with a simulated provider.]
10. For a guided tour, click "How to use" and then "Start guided tour".

## Honest limits

- All banks, customers, reference numbers and records are fictional. We know of no real bank that offers an agent website like this, so we built two demo banks.
- By default the agents run on a scripted model, not a live AI model. A real model is used only if a visitor pastes their own key. We have so far tested that path only with a simulated provider [TBD: test with a real key].
- The amounts are estimates for guidance and not legal advice. Nothing is filed or sent to anyone. The desk only drafts a letter for the visitor to read and edit.
- The card closure example is a rough estimate. It skips the three national holidays, but not other bank holidays such as state holidays.
- The loan sample assumes the bank caused the delay, because a bank's record does not say who caused it.
- We last checked the rules against RBI documents on 12 to 14 December 2026. Rules change, so check the current text before relying on a number.
- Our automated browser checks use Chromium, including phone-sized windows. [TBD: checks on a real phone and in Edge.]
- Loading a bank's agent can show your IP address to that bank's host, as any website request does.
- The three addresses above are planned and not live yet [TBD]. We have not run the organisers' conformance check on the live sites [VERIFY AFTER DEPLOY].

## Third-party material

Owed uses the organisers' open source browser runtime from the Open Agentic Web repository (Apache License 2.0) and the Inter font by The Inter Project Authors (SIL Open Font License 1.1). It links to public RBI documents and describes their rules in our own words. Nothing else from outside is used.

## Notes for the person submitting (not for pasting)

- Anhad enters the submission as the Representative. The submission period ends on Monday 11 January 2027 at 9:30 pm India time. After that nothing can be changed.
- The project is new and was written during the submission period, so no "significantly updated" statement is needed.
- The three sites must stay free and working until judging ends. The team plan says that is 19 January 2027, 6:30 am India time. Check this on the live rules page.
- Never paste a real API key into the form, the video or a screenshot.

## Placeholders and open items

| Placeholder | What to put there |
| --- | --- |
| {{DESK_URL}} | Live address of the Owed desk (planned: https://owed-desk.pages.dev) |
| {{BANK_ONE_URL}} | Live address of Demo Bank One (planned: https://owed-bank-one.pages.dev) |
| {{BANK_TWO_URL}} | Live address of Demo Bank Two (planned: https://owed-bank-two.pages.dev) |
| {{VIDEO_URL}} | Public YouTube address of the demo video |
| {{REPO_URL}} | Public repository, if the team decides to publish one |

| Marker | What is still open |
| --- | --- |
| [VERIFY AFTER DEPLOY] | The organisers' conformance check on the live sites. The "cloudflare-pages" tag, if you host there. |
| [TBD: test with a real key] | One real-model run through "Agent settings". |
| [TBD: checks on a real phone and in Edge] | Manual checks on real devices. |
| [TBD: the team repository is private now...] | Decide whether to publish a public repository. |
| [TBD] after "planned and not live yet" | Replace the planned addresses with the real ones once the sites are deployed. |
