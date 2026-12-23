# Local setup

Use Node 24 LTS or Node 22.15+. Check with `node --version`. The Node test harness imports registerHooks and SQLite. Older Node builds may lack these APIs. No database account, build step, browser extension, API key or npm dependency is needed. SQLite warnings on some Node versions are expected.

From the project root containing `package.json` run `npm test`, then `npm run dev`. Optionally run `npm ci --offline --ignore-scripts` first to verify the zero-dependency lockfile. Opening index.html directly will not provide the origins, CORS headers or action bridges.

## Test the flow

1. Open http://127.0.0.1:8080/ in current desktop Chrome or Edge. Open http://localhost:8081/ and http://[::1]:8083/ separately to inspect the fictional statements. **Run bank agent** verifies each site's two selected records. The statements remain available without an agent call.
2. On Owed, choose **Check what they owe me**. The first permission covers PAY-1001 only. The second covers LOAN-3001 only. Approval lasts for a single check. Open Activity for a timeline.
3. Open **View breakdown** for either estimate. Review the delay, formula, paid amount, RBI source, editable complaint and Ombudsman timing. For a prepared draft, use **Change scenario**, check the private draft option and run the check. The prototype never sends a complaint.
4. Try **Change scenario**. Delete a reference to skip that read. PAY-9999 shows a missing record. Only the references on the fictional statements produce matches. The calculator counts Indian calendar dates and uses integer rupees.
5. Try **My cases**. Add dates by hand or describe a delay. By default, the in-tab classifier suggests a case and date. With a model enabled, your description goes to the selected provider. Review its suggestions and answer eligibility questions. Keep real contact details, IDs and financial information out. Reload to clear.
6. Use the **How to use** menu to start, jump, skip, go back or replay the guided tour. Arrow keys and Escape work. The tour uses examples and restores your prior view.
7. Choose the gear (**Agent settings**) to see the own-model option. Without a key the demo follows a scripted model. With a key for a browser-compatible, OpenAI-style provider, the same agents run on a real model. A model request sends the key to your provider. A reload or **Reset to default** removes the key from the page.

## Troubleshooting

- If a port is busy, stop the old project server using its terminal. The hostnames and ports form a single configuration.
- On a machine without IPv6, run `npm run dev -- --ipv4`. Bank Two then uses http://localhost:8083/. The banks have separate origins because their ports differ. While the IPv4 dev server runs, use `npm run check:spec -- --partners --ipv4`. Stop it before `npm run check:stage1 -- --ipv4`.
- A blocked frame or unavailable partner will show a skipped case. Check each bank URL and reload after restarting the server. Only allow framing for these trusted demo sites. Never disable browser security.
- The local server is loopback-only. A phone's localhost refers to the phone. Test mobile layouts in desktop responsive mode or on team-owned HTTPS deployments.
- To inspect a plain version use `python3 -m http.server 8090 --bind 127.0.0.1 --directory plain/owed` and open http://127.0.0.1:8090/. Change the folder to plain/bank-one or plain/bank-two as desired. This is optional.

## Optional tools

To run the organisers' Stage 1 conformance check against the three local sites, stop `npm run dev` and run `npm run check:stage1`. It needs Chrome and the organisers' checker, see [Stage 1 notes](Stage1-Notes.md).

With the challenge repository checked out next to the project folder, run `npm run check:spec`. Start the three local sites in another terminal before running `npm run check:spec -- --partners`. For a different checkout set `AGENTIC_WEB_DIR` to its absolute path.

The browser suite needs Python 3 and Playwright. In an isolated Python environment, run `python -m pip install playwright`, `python -m playwright install chromium` and then `python scripts/browser_test.py` while the three default local sites run. Set CHROMIUM_BIN to use a local Chromium binary. The suite refreshes the screenshots folder with fictional examples.

Personal provider settings are optional. The endpoint must be a separate, trusted HTTPS service accepting browser chat-completion requests with streamed tool calls. Your key goes to that provider and could incur charges. Use a restricted key and a provider spending cap. Keep it out of code and recordings. Reload to clear it. An optional free-model Worker is described in [the Worker guide](../proxy/README.md). It is not part of the submission.
