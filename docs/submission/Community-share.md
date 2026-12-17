# What the team can share with the community

The challenge rules say that extra tools or services built while making the project, and shared with the community, may be described and linked in the submission, and that they can count under Potential Impact. Below are five things that already exist in the repository and could be shared. Nothing here has been published. The team repository is private today, and no pull request has been opened.

For each item the text says what exists now, why it may help, what would have to be done before sharing it, and what we should be careful not to claim. The effort levels (small or medium) are our own guesses.

Whatever is shared needs a public home. That means a public repository at {{REPO_URL}} [TBD: make the repository, or a fresh copy of it, public]. Our own code is under the MIT License (`LICENSE`). The organisers' runtime is under its own Apache 2.0 licence, and the project README says to keep the bundled licences. So link to the organisers' repository for the runtime, or copy it only together with its licence file.

If time is short, do items 1 and 2 only. They need no change to our code.

## 1. The delay-compensation calculator and its tests

Today, `owed/rules.js` is one file of about 240 lines with no dependencies. It has two functions. `calculate` works out the compensation for a UPI payment to a shop, a UPI transfer to a person, an ATM that gave no cash, an IMPS transfer, loan property papers, a credit card closure and a credit report correction. `escalation` checks the timing for an RBI Ombudsman complaint. Both use calendar dates in India and whole rupees. `calculate` returns a status (eligible, on-time, paid, ineligible or uncertain), the due date, the late days, the daily rate, the RBI link, a reason and a next step. When a fact is missing it returns "uncertain" instead of guessing. The tests in `tests/rules.test.mjs` cover it, with `tests/date-cases.mjs` as a helper.

It may help anyone building a helper for bank complaints in India, who would otherwise have to rewrite the same date arithmetic and the same dated rules.

To share it, copy `owed/rules.js`, `tests/rules.test.mjs` and `tests/date-cases.mjs` into a small repository. The tests import the calculator from `../owed/rules.js`, so adjust that path. Add a short README with the seven rules, their start dates and their RBI links, and say that the rules were last checked on 12 to 17 December 2026.

We should not claim more than this. The output is an estimate for guidance and not legal advice. The card rule skips the three national holidays but no other bank holidays. The calculator covers four kinds of failed payment from the RBI circular of 2019 and the three RBI directions for commercial banks. It does not cover card, Aadhaar Pay, NACH or wallet failures, or the rules for other lenders. Rules change, so someone must recheck them.

The effort is small.

## 2. The dated test table

Today, `docs/Test-cases.csv` has 27 cases. Each has a start date, a fixed "through" date of 20 December 2026, the expected status, the expected outstanding amount, the due date and the late days. It includes the day a deadline falls and the day after, and the Ombudsman filing dates. The script `tests/date-cases.mjs` checks every row against the calculator and fails if the file and the calculator disagree.

It may help someone writing their own calculator for these rules, in any language, because they can check it against 27 hand-calculated answers without installing anything.

To share it, add a README that explains each column and says that every case uses the fixed date 20 December 2026. Keep the check script next to it.

We should not claim that the table proves anything beyond our own reading of the rules. It does not show that our reading matches what RBI or a bank would decide.

The effort is small.

## 3. The way the three sites are tested together

A browser treats two pages as separate sites only if their web addresses differ, so we run the three sites on three different local hosts: 127.0.0.1:8080, localhost:8081 and [::1]:8083. `scripts/dev.mjs` serves them on loopback only and applies the same headers as the hosting. `tests/servers.test.mjs` checks the public files, the headers and the frameable bridge pages without opening any port. `scripts/browser_test.py` drives Chromium through the whole flow. It checks that no request leaves the desk's address before the first permission card, and that Demo Bank Two receives nothing until its card is allowed. `scripts/stage1.mjs` runs the organisers' conformance check against the three local sites.

It may help because every multi-site agentic project has the same problem of testing real cross-origin behaviour on one laptop.

To share it, turn the address list in `proxy/config.mjs` and the site list in `proxy/stage.mjs` into a small config file, remove the parts that belong to our own deployment, and add a README that explains how to add a fourth site.

We should say that this is a working setup for our project, not a general testing tool, until the config file exists. The browser test is optional and needs Python and Playwright.

The effort is medium.

## 4. A starter for a "records desk" site

The two bank sites share the same code. `site-actions.js`, `agent.js`, `bank-ui.js`, `site.js` and the two bridge scripts and pages are identical in `bank-one/` and `bank-two/`. They differ in their records, page text, pictures, agent network files, settings files and tests. A records desk keeps a few fictional records that resolve from the same India calendar day as the page. It exposes one read action per record type that reads a private reference and writes a private record, and it returns only a short receipt to the model. Its bridge shares those actions with one named caller and no one else.

It is a worked example of a site that holds data and shares one record with one named partner, after a consent card.

To share it, strip the bank wording into a neutral template, keep one record type as the example, and add a README that explains the four files to edit. Do not include a copy of the runtime without its licence.

We should say that the records are fictional and there is no login. A real service that holds real records would need authentication, authorisation and legal review.

The effort is medium.

## 5. A short guide to keeping records out of the prompt

`docs/Architecture.md` explains the flow, and the code comments in `owed/agents.js` and `owed/case-protocol.js` explain the safeguards. The model gets a fixed request and the names of its helpers. The desk offers one legal step per round, because the runtime gives every tool in a round the same snapshot of private context. It counts a returned record only after checking its fields, types and dates, and it fails closed on anything unexpected. A refusal from one bank leaves the other bank's result in place.

Other builders can copy the pattern and its tests instead of finding it out again.

To share it, turn the "One review" section of `docs/Architecture.md` into a two-page guide in plain language, with the tests that prove each safeguard.

We should say that it describes what we did and tested. It is not a security proof. It was tested with a scripted model, a simulated provider and one run with a real model, not with every real model.

The effort is small.

## A stretch idea that is not built

The desk does not share any action with other sites today, and its bridge manifest lists none. A later version could share the calculator as a read-only action that other sites call. That would need new code and new tests, so do not describe it as existing.

## A paragraph for the Devpost form, once the items exist

We also built some parts for others to reuse. The delay-compensation calculator and its 27-case test table are at {{REPO_URL}} [TBD], together with a short guide to the three-site test setup. The calculator covers seven RBI delay rules and the table five of them (not ATM or IMPS), as we read them on 12 to 17 December 2026. They are estimates and not legal advice, and the card rule does not model state or other local bank holidays.

## Draft entries for the organisers' community directory

The directory is the table in `docs/agentic_websites.md` of the organisers' repository. Each site is one row, with the columns URL, Name, Description, DevPost Team and Agent URL, and new rows go at the end. Other multi-site projects list each of their sites as a row, so three rows follow. The Owed desk shares no actions with other sites, so its row does not say "callable by peers". The two bank bridges share their read-only actions with the Owed desk only, and their rows say so.

The sites are live and passed the organisers' Stage 1 check on 16 December 2026, so these rows can be added when the team decides. Do not open the pull request before that. The Devpost team name is not known yet [TBD].

```
|https://owed-desk.pages.dev/|Owed|Estimates what a bank in India may owe you when it is late, under Reserve Bank of India rules: a failed UPI, IMPS or ATM transaction, a credit card not closed, a credit report correction or loan property papers returned late. After a consent card for each, it asks two made-up bank sites on their own origins for one record each, and each record comes back as private context. Plain code, not the model, counts the days and rupees, shows the RBI source and the next step, and drafts a letter that is never sent. Runs on a scripted model with no key, or on your own key, which also lets an agent read your own description of a delay. Fictional demo data, not legal advice.| [TBD: Devpost team name] |[Link](https://owed-desk.pages.dev/owed_desk.network.json)|
|https://owed-bank-one.pages.dev/|Demo Bank One (Owed)|A made-up bank's statement for a failed UPI payment and a credit card closure, with its own agent that can only read those two records. Each record goes back to the Owed desk as private context after a consent card. Its bridge shares two read-only actions with the Owed desk only. Fictional demo data.| [TBD: Devpost team name] |[Link](https://owed-bank-one.pages.dev/demo_bank_one.network.json)|
|https://owed-bank-two.pages.dev/|Demo Bank Two (Owed)|A made-up bank's statement for loan property papers and a credit report correction, with its own agent that can only read those two records. Each record goes back to the Owed desk as private context after a consent card. Its bridge shares two read-only actions with the Owed desk only. Fictional demo data.| [TBD: Devpost team name] |[Link](https://owed-bank-two.pages.dev/demo_bank_two.network.json)|
```
