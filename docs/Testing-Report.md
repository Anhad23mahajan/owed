# Verification record · 14–17 December 2026

This is a historical record. Counts below are for the builds tested on the stated dates. To check the current revision, run `npm test` and the browser checks in [Local setup](Local-Setup.md).

## Automated checks on 14 December

All **111 tests** passed across 10 files under Node 24.22.3. Run `npm test` from the full project. Some Node wrappers show the 10 files as top-level tests. Run a file directly, for example `node tests/agents.test.mjs`, to see every assertion group.

| Area | Tests | Highlights |
| --- | ---: | --- |
| Desk integration | 30 | Both private contexts, per-action filtering, rejection, malformed records, outage, timeout, rate limit, simulated SSE, key routing, draft and status |
| Evidence adapter | 3 | Exact contract, reference-scoped loan assumption, late reversal and partial compensation |
| Local intake | 8 | Ambiguous and relative dates, eligibility left to the visitor, card and report recognition |
| Rules | 25 | Payment types, calendar boundaries, card working days, report, loan papers, deductions and Ombudsman dates |
| Server and staging | 5 | Host separation, public headers, alternate owned origins, safe URL checks, bank-only staging |
| Guided tour | 3 | Menu, positions, short landscape screens |
| Both banks | 26 | Independent actions, fixtures, origin and model checks, India date rollover |
| Worker | 11 | SQLite quotas, CORS, input caps, request handling, error redaction and simulated two-turn streaming |

The original 27-row version of [the dated cases](Test-cases.csv) includes the build plan's 20 December 2026 examples. The demo instead uses the actual date in India. On the fixed date the 1 December card example is due on 9 December and yields ₹5,500. A 1 December complaint without reply can be escalated from 1 January through 31 March 2027 under the stated assumptions. An unsatisfactory 10 December reply opens the window on 10 December.

## Runtime and browser

- The three official example home pages and their manifests served successfully on the plan's loopback origins. No model was invoked on the examples.
- Cognizant's `build_network.mjs --check` passed on all three site sources at upstream commit `bbd9712293abd9cb47142a9da3a5a60f4d977c56`. Optional CRUSE rendering is disabled. Native HTML renders all controls. The three bundled runtime code trees match the official checkout.
- `check_partner.mjs` passed against the running local desk and both bank origins.
- Headless Chromium exercised separate permissions and browser frames, ₹50,400 for both approvals, ₹400 and ₹50,000 for individual approvals, both refusals, unconfirmed responsibility, the four-case scenario, a missing reference, draft generation, complaint dates, local add/edit/delete and all nine tutorial steps. Both banks verified their own records. The mobile checks used browser viewports, including widths of 320 and 390 CSS pixels. These are simulated mobile layouts.
- The scripted backend and simulated streamed provider exercised the challenge engine. The two-record sample used 13 simulated streamed requests and all four records used 15. A real model can use a different number of calls or fail to select the required tool. Verify end-to-end timing separately.
- Wrangler 4.173.1 packaged the Worker and recognized the SQLite Durable Object binding in a dry run. Offline tests used an in-memory quota binding or real local SQLite queries and a simulated upstream model. No live chargeable inference was used.
- The separate Git export has 153 files across five folders. Its standalone tests and bank-only staging passed. The export bundle was verified locally.

## Addendum · 16 December 2026: the organisers' Stage 1 check

The organisers' page check (`conformance/check_site.mjs`, on a branch of their repository) was run on all three sites on Windows 11 with Node 24 and Chrome. As received, the desk and both banks failed `P1 page.runs`, because the page offered no visible key field and no start button the check could find. The settings dialogs now show the key field straight away, the start buttons and key controls carry `data-agent-check` marks, and the runtime copies were updated to the organisers' latest (15 December). All three sites then passed. The one real model request was skipped because no key was set. See [Stage 1 notes](Stage1-Notes.md). Later that day a security review led to a content security policy on the desk, a check that refuses a bank manifest naming its network file or code bundle on another host, fairer counting of IPv6 visitors in the optional Worker and a stricter model summary. The test count rose to 112, all passing. After the last changes the browser test (`scripts/browser_test.py`, with Chrome) passed all seven groups with no console errors and retook the screenshots. It needs `python -X utf8` on Windows so the rupee sign can be printed.

## Addendum · 17 December 2026: fixes after two flaw hunts

Two independent flaw hunts led to fixes: a way to end a check, clearer errors, a story-reader agent for Describe a delay, ATM and IMPS cases, a bill for My cases, framing and cache headers and many smaller items. All tests pass, `check:spec` passes, the browser test passes all seven groups, and the organisers' Stage 1 check (their main branch, commit `295c757`) passes on all three local sites with only the https warning. A bank check with a real model (Gemini 3.5 Flash-Lite) worked on the local copy before the latest changes. After the upload, a bank check and Describe a delay with a real model (Gemini 3.5 Flash-Lite) worked on the live desk.

## Next steps

Done on 16 December: the team repository, the three Cloudflare Pages deployments and the Stage 1 check on the live addresses. An independent check against the RBI texts also led to two fixes: national holidays are no longer counted as card working days, and the earliest Ombudsman filing date after a late reply was corrected.

Done on 17 December, after the upload: every file on the three live sites matched the build byte for byte and the headers matched. The organisers' partner check and Stage 1 check (commit `295c757`) passed on all three live addresses, and a scripted browser run of the main paths against the live desk passed. The team ran a bank check and Describe a delay with a real model on the live desk, and tried the live sites by hand on a real phone and in Microsoft Edge. All of it worked.

Done on 23 December, after the redesign was uploaded: every file on the three live sites matched the build byte for byte and the headers matched. The organisers' partner check and Stage 1 check (commit `295c757`) passed on all three live addresses, and scripted browser runs against the live sites passed. The team ran a bank check and Describe a delay with a real model on the live desk, and tried the live sites by hand on a real phone and in Microsoft Edge. All of it worked.

1. Record the demo video, then run the organisers' latest Stage 1 check again just before submitting, because it is still changing.
2. Keep the three sites free and working until judging ends (19 January 2027).
