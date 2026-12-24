# Owed: text to paste into the Devpost form

Replace {{VIDEO_URL}} with the recording before pasting.

## Project name

Owed

## Tagline options (60 characters or fewer)

1. See what your bank may owe you when it is late (46 characters)
2. Add up the RBI compensation a late bank may owe (47 characters)
3. Three sites work out what a late bank may owe you (49 characters)

## Short description

Owed is an open agentic website that estimates the compensation a bank in India may owe you under Reserve Bank of India rules when it is late. Two demo bank websites share fictional records only after you say yes, your own dates work too, and plain JavaScript counts the days and the rupees.

## About the project

### Inspiration

Reserve Bank of India (RBI) rules can require compensation for each day beyond a deadline when a case qualifies. This covers failed UPI, IMPS and ATM transactions, credit cards that are not closed, slow credit report corrections and late loan property papers. Each case has its own deadline and daily amount, so a customer has to find the rule, count the days and chase each company separately.

Take a qualifying domestic ATM withdrawal that debits your account and gives no cash. The bank has five days to put the money back. An unresolved delay of twelve days gives an estimate of 700 rupees, 100 for each day after the fifth, before deducting any compensation already received.

We wanted one place that does the counting and shows the source. In the demo each bank holds its own records. Owed requests a record only with the visitor’s permission.

### What it does

Owed draws up a bill for bank delays. A visitor clicks "Check what they owe me" on the desk. The bill lists the results and flips over to show draft letters for outstanding estimates. Demo letters are fictional examples. The sample has two fictional cases. One is a failed shop payment of 1,200 rupees from nine days ago. The other is a home loan repaid 40 days ago whose papers have not come back.

Owed shows a card asking permission to contact Demo Bank One, then another for Demo Bank Two. Each bank is a separate website on its own address. Its agent reads its own record and hands it back as private context. That means information passes between the sites without the AI model ever seeing it.

Plain JavaScript works out the amounts. The payment was four days past its five-day limit, so four days at 100 rupees gives 400 rupees. The loan papers were ten days past their 30-day limit, so ten days at 5,000 rupees gives 50,000 rupees. The total is 50,400 rupees. "View breakdown" shows the deadline, the daily rate, the RBI source and the next step. The loan example assumes the bank caused the delay, and the page says so.

"Change scenario" loads other examples, and a guided tour explains each screen. "My cases" takes a visitor's own dates, including ATM and IMPS failures, and draws their own bill with a draft for each outstanding estimate. With their own model, "Describe a delay" hands their words to a story-reader agent that suggests the cases, and the visitor checks every field before anything is saved. A check can be stopped at any time, and the Activity page lists each agent step. The desk prepares drafts for review. Nothing is filed or sent automatically. The amounts are estimates from RBI rules, meant as guidance and not legal advice.

### How we built it

Owed is three static websites in plain HTML, CSS and JavaScript, with no framework and no npm packages, each on its own web address.

All three use the organisers' open source browser runtime (Apache 2.0), which runs the agents inside the visitor's tab. Each site publishes a manifest and an agent network file, built from a HOCON source with the organisers' build tool. The desk's front agent loads the selection, asks each bank after its card is allowed, then calculates. A fourth agent, the story reader, turns a visitor's description into suggested cases through a site tool whose input the page checks. Each bank's bridge page answers read-only calls from the Owed desk and from no other address.

During a bank check the model receives instructions, tool descriptions, a fixed request and short status receipts. Bank records travel separately as private context. The desk counts a returned record only after checking its fields, types and dates.

The calculator is one file, owed/rules.js. It uses calendar dates in India and whole rupees, and says "needs review" when a fact is missing.

Out of the box the agents follow a built-in script in the browser, so there is no account and no key to set up. The permission cards, bank requests, record reads and calculations all run in the browser. A visitor can choose a compatible model in settings. The desk offers one permitted step at a time. The story reader can use that model to suggest case types and dates for the visitor to review. Our automated tests include a separate table of dated examples.

### How Owed follows the open agentic web specification

The desk and the two demo banks implement the following parts of the organisers’ minimum viable specification.

- **A common description of the agents (section 2).** Each site's agents are described in a JSON network file, built from a human-readable HOCON source with the organisers' build tool. The file lists the agents, their instructions and the tools they can call, and it names the private fields that may travel between sites.
- **Browser execution and site composition (section 3).** The agents run inside the visitor's tab on the organisers' open source runtime, with no server code. Each site publishes the specification's public files (`agent-manifest.json`, its network file and `links.json`) over HTTPS with CORS, plus the optional discovery files `agent-mcp.json` and `.well-known/nsdeploy`. The desk lists the two banks by their network addresses and loads a bank's agent only after the visitor allows it. Each bank's bridge page answers read-only calls from the Owed desk's address only.
- **Pluggable inference (section 4).** The visitor chooses the model. Out of the box a built-in script needs no key, and with their own key a real model runs the same agents. The tab holds the key in memory and sends it to the selected provider for model calls. That provider may charge for requests.
- **Security and privacy (section 5).** A record travels between sites as private context and stays out of the model's prompt. The desk counts a returned record only after checking its fields, types and dates.
- **Checked (section 6).** On 23 December 2026 all three live sites passed the organisers' Stage 1 conformance check.

### Security

The desk asks before it contacts each bank. Bank records never go into the model's prompt, so text hidden in a record cannot give the model instructions. Each record is checked before it counts, and each bank answers only the Owed desk. Your key stays in the tab and goes only to the provider you choose.

### Community contribution

Owed and its two demo banks are listed in the organisers' directory of agentic websites, so other builders can find them. Our code, including the delay calculator and its dated tests, is public on GitHub under the MIT licence, so anyone can reuse it.

### Challenges we ran into

Keeping private details out of the model's prompt was the hardest part. The runtime gives every tool in a round the same snapshot of private context, so loading, bank reads and calculating had to happen in separate rounds.

A real model does not always behave like the script: it can answer in words or add arguments of its own. So on the desk the page makes each fixed step itself when a model strays, and says plainly when a provider refuses a key or a request.

The rules have many small details, so we put them in code. Card closure counts working days and leaves out the three national holidays. Loan papers earn compensation only when the bank caused the delay, so the sample loan states that assumption on screen and other loans show "Needs review" until the visitor confirms who caused it.

### Accomplishments we are proud of

All three sites pass the organisers' Stage 1 conformance check. Three websites on three addresses work together in one browser tab, on the scripted model or on a visitor's real one. If a visitor declines one bank, the other result still counts, and a browser test checks that Demo Bank Two gets no request until its card is allowed. Every rupee comes from code, and tests check the last allowed day and the first late day for UPI payments and loan papers.

### What we learned

We learned how an agent network can pass information between sites without the model reading it. We learned how much detail sits inside one RBI rule. For example, the loan papers rule covers releases due from 1 December 2023, and the credit report rule covers complaints filed from 26 April 2024. We learned to test with fixed dates too, because today keeps moving.

### What's next for Owed

Next, we would like to cover card, Aadhaar Pay and wallet failures, add lenders other than commercial banks and turn the calculator and its test table into a small library of their own.

## Built with

Tags to type into the "Built with" box:

javascript, html5, css3, svg, json, hocon, node.js, python, playwright, chromium, cloudflare-pages

The sites themselves use plain JavaScript modules, HTML, CSS and SVG, with the organisers' open source browser runtime. Agent networks are written in HOCON (a plain configuration format) and built into JSON. Node.js runs our local server and automated tests, and Python with Playwright drives Chromium for the browser test.

## Try it out

| What | Address |
| --- | --- |
| Owed desk (start here) | https://owed-desk.pages.dev |
| Demo Bank One (fictional) | https://owed-bank-one.pages.dev |
| Demo Bank Two (fictional) | https://owed-bank-two.pages.dev |
| Demo video on YouTube | {{VIDEO_URL}} |
| Source code | https://github.com/Anhad23mahajan/owed |
| Agent network file of the desk | https://owed-desk.pages.dev/owed_desk.network.json |
| Agent manifest of the desk | https://owed-desk.pages.dev/agent-manifest.json |

## How to test it in two minutes

You do not need an account or a key. Use current desktop Chrome or Edge. The sample dates move with today's date in India, so the sample total is the same every day.

1. Open https://owed-desk.pages.dev.
2. Click "Check what they owe me".
3. A card called "Allow Demo Bank One?" appears. It shows that bank's own web address and the one reference it will receive. Click "Allow once".
4. A second card called "Allow Demo Bank Two?" appears. Click "Allow once" again. To see a refusal instead, click "Decline" on either card. The other bank's result still counts.
5. With both permissions granted, the bill shows an estimated ₹50,400. That is ₹400 for the "UPI merchant payment" card and ₹50,000 for the "Property documents" card.
6. Click "View breakdown" on "Property documents". Read the deadline, the late days, the daily rate and the "Next step". "View RBI rule" opens the RBI document in a new tab.

Allow about two minutes for steps 1 to 6. The steps below are optional.

7. Close the box, click "Change scenario", choose "All four cases", tick "Prepare a private draft for each eligible result" and click "Check records". Allow both banks. Open a breakdown and click "Review draft" to see a letter that is marked as a fictional example. It is never sent. The card closure line follows the calendar, so its amount changes from day to day.
8. Open https://owed-bank-one.pages.dev in another tab. It is a separate website. Click "Run bank agent" to let that bank's own agent check its own two records.
9. Back on the Owed desk, open "Agent settings" to try your own model. Under "Use your own model (optional)", enter an HTTPS base URL, a model name and your own key, then click "Save key and use my model". Use a restricted key with a spending limit. The tab holds the key in memory until you reload or reset the model. Your chosen provider receives the key for model requests. Use fictional details only.
10. With your own model on, click "My cases", then "Describe a delay", type something like "The ATM took my money 12 days ago and gave me no cash" and click "Read my story". Check the suggested ATM case and date. For this fictional qualifying domestic withdrawal, answer "Yes" to both questions, choose "Still unresolved" and "None", then click "Save case". Your bill shows 700 rupees, with a letter on the back. Without a model, the same box uses a small reader on your device.
11. For a guided tour, click "How to use" and then "Start guided tour".

## Good to know

- The demo banks, customer and records are fictional. Use the default mode to try the demo without a key.
- Owed works straight away with its built-in script and no key. With your own key a real model runs the same agents. On 23 December 2026 we ran a bank check and "Describe a delay" with one real model on the live desk, and both worked.
- We checked the rules against RBI documents between 12 and 17 December 2026, and each breakdown links to its RBI source.
- On 23 December 2026 all three live sites passed the organisers' Stage 1 check. Our automated browser checks use Chromium, including phone-sized windows, and we have also tried it by hand on a real phone and in Edge, where it worked.
- Manual case entries stay in the tab. With a model enabled, your chosen provider receives the description submitted through "Describe a delay" after Owed attempts to mask common identifiers. Check the preview and leave private details out. A bank page can see your IP address when it loads.

## Third-party material

Owed uses the organisers' open source browser runtime from the Open Agentic Web repository (Apache License 2.0) and the Inter and Newsreader fonts by their respective project authors (SIL Open Font License 1.1). It links to public RBI documents and describes their rules in our own words.

## Notes for the person submitting (not for pasting)

- Anhad enters the submission as the Representative. The submission period ends on Monday 11 January 2027 at 9:30 pm India time. After that nothing can be changed.
- The project is new and was written during the submission period, so no "significantly updated" statement is needed.
- The three sites must stay free and working until judging ends. The team plan says that is 19 January 2027, 6:30 am India time. Check this on the live rules page.
- Never paste a real API key into the form, the video or a screenshot.

## Placeholders and open items

| Placeholder | What to put there |
| --- | --- |
| {{VIDEO_URL}} | Public YouTube address of the demo video |

The repository is public at https://github.com/Anhad23mahajan/owed.

## What was entered in the Devpost draft (17 December 2026)

- Project name: Owed. Elevator pitch (Devpost allows 200 characters, not 60): "See what your bank may owe you when it is late. Owed adds up RBI delay compensation, asking each demo bank site for its record only when you say yes."
- Project details: the story (the About sections above, including "How Owed follows the open agentic web specification" and, from 24 December, "Security" and "Community contribution", then "How to test it in two minutes", "Good to know" and "Third-party material"), the 11 Built with tags, six Try it out links (the desk, both banks, the desk's network file and manifest, and the public repository), the eight pictures in order with captions, and picture 1 as the thumbnail. The video link is empty, and Devpost requires it.
- Additional info: public site https://owed-desk.pages.dev, picture 1 as the required screenshot, Demo Bank One as the additional service with both banks described, and the Cognizant, Mozilla or AWS employee box left unchecked.
- Not entered: the video link, the Terms box and the Submit button.
