# The organisers' Stage 1 check, and how Owed passes it

## What it is

The challenge rules say that Stage One is pass or fail: is the project a conforming open agentic website? The organisers are building a script for this in their repository, `cognizant-ai-labs/agentic-web`. It is called `conformance/check_site.mjs`. It was first on a branch named `worktree-conformance-validator` and was merged into the main branch on 16 December 2026. Its README says that judges run the same script on every submission after submissions close.

Because Stage One decides who is scored at all, Owed has to pass this script, not only the older checks that Pratham ran (`build_network.mjs --check` and `check_partner.mjs`). Those older checks read only the public files. The new script also opens the page in Chrome and uses it like a visitor.

## What the script does

1. **File check.** It reads `agent-manifest.json`, `links.json` and the network file the way a browser on another website would. It checks CORS headers, https, the peer policy, the private-context rules and that no API key is written in the files.
2. **Page check.** It opens the page in headless Chrome. It looks for a field where a visitor types a model key and for a message box or a start button. It types a made-up key, starts the agent, and plays the model itself with a script. The script makes the agent call one of the page's tools. The check then asks:
   - did the page send a model request to a router the check can see (P1),
   - did a real tool run and give a result (P3),
   - does the page ask the visitor before it contacts another site (P5),
   - does the key go only to the model router (P6).
3. **One real request.** If the person running the check has set a key for the provider the page uses (for example `CONFORMANCE_OPENAI_API_KEY`), the check also sends one real request to that provider. Without a key it skips this and can still pass.

## What was wrong when the project arrived

On 16 December all three pages (the desk and both banks, exactly as received) failed one check, `P1 page.runs`. The message was: nothing the check can see runs on a model, because the default router is `browser://mock` (a script inside the browser) and the page offers no way to use a visitor's key. The three reasons were:

- The key field existed, but it was hidden until the visitor changed a select box. The check never saw it.
- The check could not tell which button starts the agent. On the desk it pressed "Start guided tour" by mistake.
- A mock default is allowed, but then the page must let a visitor's key run the same agents on a real model.

All the file checks (M1 to M5, N1 to N12, F1) already passed on the desk, and the two banks had no other failure.

## What we changed

- Each of the three pages now shows the key field as soon as the settings dialog opens. The endpoint and the model name are already filled in (OpenAI and `gpt-5.4-mini`, since OpenAI switches `gpt-4o-mini` off on 14 January 2027), so typing only an OpenAI key is enough.
- We added the optional marks the check reads: `data-agent-check="start"` on the button that starts the agent ("Check what they owe me" on the desk, "Run bank agent" on the banks), `data-agent-check="key"` on the key field and `data-agent-check="key-save"` on the save button.
- The settings dialogs have a "Reset to default" button. This also removes the old select box.
- The three sites use the organisers’ runtime at commit `5aa9057` (15 December 2026), with normalized line endings and bundled licence files. This snapshot includes a change to avoid repeating a key in a provider error. The checker and the upstream runtime can change independently.

The Stage 1 fix itself changed none of the agents, the permission cards, the private context or the calculator. Later changes from a security review and a rules check are listed in the [testing report](Testing-Report.md).

## Result

Run on this laptop on 16 December 2026 (Windows 11, Node 24, Chrome 159), with `npm run check:stage1`:

| Site | Result |
| --- | --- |
| Owed desk | PASS |
| Demo Bank One | PASS |
| Demo Bank Two | PASS |

The only warning is `S2 site.https`, which is expected because the test pages are served over http on this computer. The deployed pages will use https. The check skipped its one real model request because no key was set.

## Live result

On 16 December 2026 the three live sites (https://owed-desk.pages.dev, https://owed-bank-one.pages.dev, https://owed-bank-two.pages.dev) all passed the organisers' newest check (branch commit d5cd344), with no warnings. The one real model request was skipped because no key was set.

## How to run it again

The check needs Node 22 or newer and Chrome. Export the organisers' newest main branch next to this project:

```powershell
cd $HOME\agentic-web
git fetch --prune origin
git archive --format=zip --output=..\agentic-web-validator.zip origin/main conformance skills
Expand-Archive -Force ..\agentic-web-validator.zip ..\agentic-web-validator
```

(Do not pipe `git archive` into `tar` in Windows PowerShell 5.1. The pipe changes the bytes and breaks the files. A zip file avoids that.)

Then, from the project folder, with no other copy of `npm run dev` running. (In Windows PowerShell write `npm.cmd`, because the plain `npm` script can be blocked by the execution policy. Git Bash accepts `npm`.)

```powershell
npm.cmd run check:stage1
```

On an IPv4-only machine, use `npm run check:stage1 -- --ipv4`. Bank Two then runs on http://localhost:8083/.

To leave out the real model request even when a key is set, use `npm run check:stage1 -- --scripted-only`.

The script starts the three sites, runs the organisers' check against each one, and prints a short summary. To also make the one real request, set a key in your own terminal first. Use a key with a low spending limit and never put it in a file or paste it into a chat:

```powershell
$secure = Read-Host "OpenAI key (typing is hidden)" -AsSecureString
$env:CONFORMANCE_OPENAI_API_KEY = [System.Net.NetworkCredential]::new('', $secure).Password
npm.cmd run check:stage1
Remove-Item Env:CONFORMANCE_OPENAI_API_KEY
```

After the sites are deployed, run the organisers' script directly against the https addresses (see `Post-deploy-checklist.md`).

## Why the default stays a scripted model

The sites ship with `llm_router` set to `browser://mock`. This is free, needs no key and never runs out, which fits the rule that the project must be free and without restriction for judges. The check accepts it because a visitor's own key runs the same agents on a real model, and that is what the check tests.

We also tried the other setup, where the manifests point to a funded Worker that pays for a free model. The check then sends its one real request to the site's own router. In our trial no Worker was deployed: the manifests pointed at a made-up address, and the check could not finish. If the Worker is down, out of its free daily allowance or slow, the check cannot finish and the result is FAIL unless the person running it has an OpenAI key set. That would make the Worker a single point of failure for Stage One. So the Worker is optional and is not part of the submission.

## Before submitting

- Run the organisers' latest script again just before submitting.
