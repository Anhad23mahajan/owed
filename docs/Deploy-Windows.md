# Put Owed on Cloudflare Pages: Windows guide

Written on 16 December 2026. For a student on Windows 11 using Windows PowerShell 5.1.

This guide puts three websites on the internet with Cloudflare Pages: the Owed desk, Demo Bank One and Demo Bank Two. You copy and paste each command. Nothing is public until you reach a step marked **This publishes the site**. When the three sites are up, run the checks in `docs\Post-deploy-checklist.md`.

Time needed: about 45 minutes the first time.

## Rules for this guide

- You do every click and every login yourself, in your own browser window.
- Never paste a password, a token or a key into a chat. Wrangler (the Cloudflare tool used below) logs you in through the browser. You never type a token into PowerShell in this guide.
- Run one command at a time. Wait until it stops. Read what it printed.
- Text in square brackets that looks like an address, such as [https://developers.cloudflare.com/pages/get-started/direct-upload/], is the page that says it. The words [UNCONFIRMED, test after deploying] mean the Cloudflare pages do not say, so a test after deploying decides.
- If two people share the work, each person logs in to their own Cloudflare account and runs only the steps for their own sites. Everyone must use the same three names in `proxy\config.mjs`.

## Do we need the Worker?

> **No. Do not deploy the Worker for the submission.**
>
> The three sites already run without it. Each manifest says `llm_router` is `browser://mock`. That is a scripted model that runs inside the visitor's browser. It costs nothing and has no daily limit. The sites are built so that the organisers' Stage 1 check passes with it, and the checklist tests that on the real addresses.
>
> A funded Worker adds one more thing that can break. The organisers' check sends one real request to the site's own model router. If that router does not answer, or answers with 402, 408, 429 or a 5xx error, the check counts the site as down, and a site that is still down on the second try fails (see "DOWN" and "The real request" in the check's `README.md` and `how_it_works.md`). The Worker also shares 120 calls a day between all three sites and depends on the free daily allowance of Workers AI (see `proxy\README.md`).
>
> If someone still wants the Worker, follow `proxy\README.md` and keep it apart from this guide. For the submission never run `node proxy/stage.mjs` without `--offline`. Without it, staging needs `OWED_PROXY_URL` and writes the Worker address and `mock: false` into the manifests.

## The three sites

| Folder after staging | Pages project name | Address you expect |
| --- | --- | --- |
| `build\owed` | `owed-desk` | `https://owed-desk.pages.dev` |
| `build\bank-one` | `owed-bank-one` | `https://owed-bank-one.pages.dev` |
| `build\bank-two` | `owed-bank-two` | `https://owed-bank-two.pages.dev` |

On 16 December 2026 a DNS lookup showed these three names unregistered. Cloudflare confirms a name only when you create the project (Step 5). The commands assume the project folder is `$HOME\owed` (the team repository). If yours is somewhere else, use that path.

## Words used in this guide

| Word | What it means |
| --- | --- |
| Cloudflare Pages | Cloudflare's service for hosting websites made of plain files. A site gets a free address that ends in `.pages.dev`. Requests for plain files cost nothing on the free plan and on paid plans [https://developers.cloudflare.com/pages/functions/pricing/]. |
| Wrangler | Cloudflare's command line tool. It logs in to your account and uploads folders. You start it with `npx.cmd wrangler@4`. |
| npx.cmd | A small program that comes with Node. It downloads and runs a tool such as Wrangler. We type `.cmd` on purpose (see Step 1). |
| Project | One site on Pages. The project name is used in commands. The address is the project name plus `.pages.dev`, if that name is free. |
| Staging | Running `node proxy/stage.mjs`. It copies the files that belong on the web into the `build` folder and writes the three addresses into them. It does not publish, and it does not read any login [first line of `proxy\stage.mjs`]. |
| Production deployment | The version people get at `<project>.pages.dev`. |
| Preview deployment | A version uploaded under any other branch name. It gets its own addresses, and those addresses are public by default [https://developers.cloudflare.com/pages/configuration/preview-deployments/]. Do not upload other branch names unless you mean to publish a preview. |
| Direct Upload | A Pages project that you fill by uploading a folder yourself. There is no link to GitHub. A Git push does not update it. |

## Step 1. Check your tools

Open **Windows PowerShell** (press the Windows key, type PowerShell, choose the blue "Windows PowerShell"). Move into the project folder. If you keep the project somewhere else, type that path instead.

```powershell
Set-Location "$HOME\owed"
```

Check Node. The project needs version 22.15 or newer. This laptop had v24.19.0 on 16 December 2026.

```powershell
node --version
```

Check npm.

```powershell
npm.cmd --version
```

The checklist also uses `curl.exe` and `git`. Check that they exist. Each should print a version.

```powershell
curl.exe --version
```

```powershell
git --version
```

Check that Chrome is where the checklist expects it. It should print `True`.

```powershell
Test-Path "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

**Why the commands say `npx.cmd` and `npm.cmd`.** In PowerShell, typing `npx` runs a script file called `npx.ps1`. On this laptop `Get-Command npx` shows `C:\Program Files\nodejs\npx.ps1`. Windows can refuse to run script files. When no rule is set anywhere, the rule on a Windows client is Restricted, and Restricted does not allow scripts [https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies]. `npx.cmd` is the older command-file version and that rule does not stop it. On this laptop the rule for your user account is RemoteSigned, so plain `npx` may also work here. Use `.cmd` anyway so the same commands work on any Windows laptop.

PowerShell 5.1 does not understand `&&` or `||`. Run commands one after the other, as this guide does.

## Step 2. Get a free Cloudflare account

Skip this step if you already have a Cloudflare account.

1. In your browser, open `https://dash.cloudflare.com/sign-up` [https://developers.cloudflare.com/fundamentals/account/create-account/].
2. Type your email address and a password. Use a password you use nowhere else. Type it only on that page.
3. Click **Create Account**. If a page asks you to prove you are human, do that yourself.
4. Cloudflare sends an email to check your address. Open it and click the link [https://developers.cloudflare.com/fundamentals/account/create-account/].
5. You do not need a domain name for this guide. The address `<name>.pages.dev` comes with the project [https://developers.cloudflare.com/pages/get-started/direct-upload/]. If any page asks you to add a payment card or to pay, stop and ask the team before you go on. The sign-up page text I read does not say whether a card is asked [UNCONFIRMED, test after deploying].

New accounts have a limit. Cloudflare limits the number of new Pages projects you can create in your first 48 hours of using the service [https://developers.cloudflare.com/pages/platform/limits/]. The number is not given. If Step 5 refuses to create a project, wait a few hours and try again. An account can hold 100 Pages projects [https://developers.cloudflare.com/pages/platform/limits/]. We need three.

## Step 3. Log in with Wrangler

This starts Wrangler. The first time, npx may ask whether it may install `wrangler@4`. Type `y` and press Enter. The question appears whenever a tool is not installed yet [https://docs.npmjs.com/cli/v11/commands/npx]. The download can take a minute.

```powershell
npx.cmd wrangler@4 login
```

Wrangler opens your browser on a Cloudflare page and asks you to allow Wrangler to use your account [https://developers.cloudflare.com/workers/wrangler/commands/general/]. Log in there and click the button that allows it. Then go back to PowerShell. It should say the login worked.

If no browser window opens, run this instead. It prints a link. Copy the link into your browser yourself [https://developers.cloudflare.com/workers/wrangler/commands/general/].

```powershell
npx.cmd wrangler@4 login --browser=false
```

If the browser says it finished but PowerShell never does, the small local listener may be blocked. Wrangler listens on `localhost` port 8976 by default. A second way to log in avoids that listener [https://developers.cloudflare.com/workers/wrangler/commands/general/]:

```powershell
npx.cmd wrangler@4 login --device
```

Now check who you are logged in as.

```powershell
npx.cmd wrangler@4 whoami
```

Read the account name. It must be the account you want to use. The output also shows your email address, so do not paste it into a chat or a public place.

**Where the login is kept.** Wrangler keeps the login on this laptop only. By default it is a plain text file in your Windows user folder. The documents name `~/.config/.wrangler/config/default.toml` as the usual path, and say that `wrangler whoami` shows where credentials are stored [https://developers.cloudflare.com/workers/wrangler/commands/general/]. The exact Windows folder is not given in the documents [UNCONFIRMED, test after deploying]. Run `whoami` to see it. The login is never put in `build\` or in the project, so it is never uploaded. Log out when you finish (Step 13).

## Step 4. Build the three site folders (staging)

This step publishes nothing. It only writes files into a new `build` folder on your laptop.

First clear a setting that would switch on the Worker. Staging with `--offline` refuses to run if `OWED_PROXY_URL` is set (`Unset OWED_PROXY_URL before using --offline.`). This line does nothing if it is not set.

```powershell
if ($env:OWED_PROXY_URL) { Remove-Item Env:OWED_PROXY_URL }
```

Now stage all three sites. `--offline` keeps the scripted model. `--desk` includes the Owed desk. Without `--desk` only the two banks are built.

```powershell
node proxy/stage.mjs --offline --desk
```

It should print these lines. On a test copy on 16 December 2026 it did, and the arrow may look odd in your window. That does not matter.

```text
Offline mode. No funded model is active.
Ready for Pages at build/owed  ->  https://owed-desk.pages.dev
Ready for Pages at build/bank-one  ->  https://owed-bank-one.pages.dev
Ready for Pages at build/bank-two  ->  https://owed-bank-two.pages.dev
No sites have been deployed.
```

If it says `A different build/ already exists. Move it aside before staging.`, another folder called `build` is in the way. Rename it, then run staging again. Do not delete it.

```powershell
Rename-Item build build-old
```

Count the files in each staged folder. On 17 December 2026 the counts were 69, 63 and 63. The largest file was 1.5 MB. The limits are 20,000 files and 25 MiB per file on the free plan [https://developers.cloudflare.com/pages/platform/limits/].

```powershell
foreach ($s in 'owed','bank-one','bank-two') { '{0,-9} {1} files' -f $s, @(Get-ChildItem "build\$s" -Recurse -Force -File).Count }
```

Check that the special files are there. Every line must start with `True`.

```powershell
foreach ($s in 'owed','bank-one','bank-two') { foreach ($f in '_headers','.well-known\nsdeploy.json','.well-known\nsdeploy-agent.json','bridge\action-bridge.html') { '{0}  build\{1}\{2}' -f (Test-Path "build\$s\$f"), $s, $f } }
```

## Step 5. Create the three empty Pages projects

This step publishes nothing. Cloudflare's own page says that after this command "you have created an empty project" [https://developers.cloudflare.com/pages/get-started/direct-upload/]. It does reserve the name.

`--production-branch main` tells Cloudflare that uploads under the branch name `main` are the production site [https://developers.cloudflare.com/workers/wrangler/commands/pages/]. Always type it. If you leave it out, Wrangler asks, and its suggested answer is the current Git branch or `production`, not always `main` [https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/wrangler/src/pages/projects.ts] (this is Wrangler's code, not the documents).

```powershell
npx.cmd wrangler@4 pages project create owed-desk --production-branch main
```

```powershell
npx.cmd wrangler@4 pages project create owed-bank-one --production-branch main
```

```powershell
npx.cmd wrangler@4 pages project create owed-bank-two --production-branch main
```

Each one prints a line like this. Read the address in it carefully. It is the real address (the wording comes from Wrangler's code):

```text
Successfully created the 'owed-desk' project. It will be available at https://owed-desk.pages.dev/ once you create your first deployment.
```

If Wrangler says a project already exists in your account, you made it earlier. Do not create it again. Go on to the next command.

## Step 6. Check the three real addresses (stop here if they differ)

```powershell
npx.cmd wrangler@4 pages project list
```

The table has the columns Project Name, Project Domains, Git Provider and Last Modified (Wrangler's code). Git Provider should say No.

Compare the Project Domains column with the table near the top of this guide. If a project name was already taken, Cloudflare still creates your project but gives the address "your project name plus a few random characters" [https://developers.cloudflare.com/pages/get-started/direct-upload/]. For example `owed-desk-k3x.pages.dev`.

- All three addresses are exactly as planned: go on to Step 7.
- Any address has extra characters: do **Step 9 before Step 7**. Every site contains all three addresses, so the staged folders must be rebuilt first.

## Step 7. Deploy the three sites

**This publishes the site.** Each command uploads one staged folder to the project named after it. Anyone on the internet can open the result. Check each folder name and project name before you press Enter. Do not deploy the whole `build` folder in one go.

What the flags mean:

- `--project-name` is the project that receives the files [https://developers.cloudflare.com/workers/wrangler/commands/pages/].
- `--branch main` makes this a production deployment, because it matches the production branch set in Step 5. Cloudflare's page on making a production deployment with Wrangler passes the production branch name in `--branch` [https://developers.cloudflare.com/pages/functions/wrangler-configuration/]. The project setting is described as the "Production branch of the project. Used to identify production deployments." [https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/create/]. A different branch name makes a preview, which is also public [https://developers.cloudflare.com/pages/get-started/direct-upload/].
- Always type `--branch main`. If you leave it out, Wrangler asks Git which branch the folder you run it in is on and uses that [https://developers.cloudflare.com/pages/functions/wrangler-configuration/].
- `--commit-dirty=true` stops a warning about unsaved Git changes. `--commit-message` adds a label that you can read in the Cloudflare list of deployments [https://developers.cloudflare.com/workers/wrangler/commands/pages/]. Use plain English letters in the message.

The desk:

```powershell
npx.cmd wrangler@4 pages deploy build\owed --project-name owed-desk --branch main --commit-dirty=true --commit-message "Owed desk first deploy"
```

Bank One:

```powershell
npx.cmd wrangler@4 pages deploy build\bank-one --project-name owed-bank-one --branch main --commit-dirty=true --commit-message "Owed bank one first deploy"
```

Bank Two:

```powershell
npx.cmd wrangler@4 pages deploy build\bank-two --project-name owed-bank-two --branch main --commit-dirty=true --commit-message "Owed bank two first deploy"
```

Each upload prints a line that starts with `Success! Uploaded` and a number of files. It may add `(N already uploaded)`. The two numbers added together should be 65 for the desk and 61 for each bank. Wrangler does not count `_headers` as an uploaded file, so that is one less than the folder counts in Step 4 [https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/wrangler/src/pages/validate.ts]. At the end it prints a line that starts with `Deployment complete! Take a peek over at` and a long address with random letters in front. That long address is for this one upload. The short address `<project>.pages.dev` is the site.

If Wrangler asks `The project you specified does not exist ... Would you like to create it?`, you mistyped the project name. Answer `n`, then fix the name.

If Wrangler warns `We detected a configuration file at ... missing the "pages_build_output_dir" field`, you are inside the `proxy` folder. Go back to the project folder (Step 1) and run the command again.

## Step 8. Confirm that each site is production and that the files arrived

List the deployments of the desk. Look at the Environment column. It must say Production and the Branch column must say `main` (the table also shows Id, Source, Deployment, Status and Build) [https://developers.cloudflare.com/workers/wrangler/commands/pages/].

```powershell
npx.cmd wrangler@4 pages deployment list --project-name owed-desk
```

```powershell
npx.cmd wrangler@4 pages deployment list --project-name owed-bank-one
```

```powershell
npx.cmd wrangler@4 pages deployment list --project-name owed-bank-two
```

If it says Preview, the short address will not show your site yet. The project's production branch is not `main`, or the branch flag was wrong. Deploy again with the production branch name the project really has. Cloudflare gives no screen to change the production branch of a Direct Upload project, only an API call [https://developers.cloudflare.com/pages/get-started/direct-upload/]. The simplest fix is to delete that empty project (Step 12) and do Step 5 again.

Next, ask for one file from each site. A good answer starts with `HTTP` and a number 200, and shows a JSON file.

```powershell
curl.exe -s -i -A "owed-deploy-check" https://owed-desk.pages.dev/agent-manifest.json
```

Open each of the three addresses in your browser. You should see the desk, Demo Bank One and Demo Bank Two.

**Two things the documents do not settle.**

1. Dot folders such as `.well-known`. Wrangler's code skips only `_worker.js`, `_redirects`, `_headers`, `_routes.json`, `functions`, `.DS_Store`, `node_modules`, `.git` and `.wrangler`. A folder whose name starts with a dot is not on that list, so it is uploaded [https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/wrangler/src/pages/validate.ts]. That is code, not documentation. The Cloudflare documents say nothing about dot folders, and nothing about whether `_headers` rules apply to paths under `/.well-known/` [UNCONFIRMED, test after deploying]. Step 1 of the checklist tests both.
2. The address `/bridge/action-bridge.html`. Cloudflare redirects `.html` pages to the same address without `.html` (for example `/contact.html` goes to `/contact`) [https://developers.cloudflare.com/pages/configuration/serving-pages/]. The documents do not give the status code of that redirect [UNCONFIRMED, test after deploying]. The other sites load the bridge page in a hidden frame, and a frame follows a redirect without any CORS rule. The organisers' own partner check follows the redirect and prints only a warning. The checklist tests this too.

One more fact that changes how you test: these sites have no `404.html`. For a path that does not exist, Cloudflare then serves the home page `index.html` with a normal 200 answer instead of an error [https://developers.cloudflare.com/pages/configuration/serving-pages/]. So an answer of 200 alone does not prove that a file exists. The checklist also checks the kind of file that came back.

Now run the checks in `docs\Post-deploy-checklist.md`.

## Step 9. If a project name was already taken

Cloudflare did not refuse the name. It added random characters to the address [https://developers.cloudflare.com/pages/get-started/direct-upload/]. You cannot change that address later, only make a new project [https://developers.cloudflare.com/pages/platform/known-issues/]. The easiest fix is to use the address Cloudflare gave you.

1. Write down the three real addresses from Step 6, with `https://` in front and no slash at the end.
2. Open the file `proxy\config.mjs`.

```powershell
notepad proxy\config.mjs
```

3. Change lines 3, 4 and 5, and nothing else. Line 3 is the desk, line 4 is Bank One and line 5 is Bank Two. Keep this order. Here is the file before the change:

```js
export const ORIGINS = [
  "https://owed-desk.pages.dev",
  "https://owed-bank-one.pages.dev",
  "https://owed-bank-two.pages.dev",
];
```

Staging accepts only three different addresses that start with `https://`, end with `.pages.dev`, have no slash at the end and use lowercase letters, digits and hyphens. Otherwise it stops with `Use three distinct HTTPS Pages origins in proxy/config.mjs, without paths.`

Do not edit the files in `owed`, `bank-one` or `bank-two`. They keep the planned names on purpose. Staging writes your real names into `build` only.

4. Save the file and close Notepad. Then stage again (Step 4, the `node proxy/stage.mjs --offline --desk` command). The three `Ready for Pages` lines must now show your real addresses.

5. Run the tests.

```powershell
npm.cmd test
```

With the planned names every test passes (137 tests on 17 December 2026). If you changed the **desk** address, expect exactly **three** failures and the rest passing (134). If only a bank address changed, all tests pass. The three are:

- Publisher-funded simulated streams execute the full private flow
- The standard two-record sample fits a single Worker minute budget
- A funded-model quota refusal does not fall back to invented records

They test the optional Worker. The Worker checks the website address against the list in `proxy\config.mjs`, and `tests\agents.test.mjs` (lines 20 to 22) still sends the planned desk name. They do not test the three sites. Any other failure is a real problem. Stop and ask the team.

6. Deploy **all three** sites again (Step 7). Each site holds all three addresses, so a site whose name did not change still needs the new files.

7. Use your real addresses everywhere in the checklist (it has one place to type them).

## Step 10. Update a site later

A Git push does not update these sites. You stage and deploy again. Do the commands in this order.

First keep a copy of what is live now. Change the date in the name. Use a new name each time and keep the old copies.

```powershell
Copy-Item build "$HOME\owed-backup-2026-12-17" -Recurse
```

Make your change in the source folders (`owed`, `bank-one` or `bank-two`), not in `build`. Then stage again.

```powershell
node proxy/stage.mjs --offline --desk
```

Run the tests.

```powershell
npm.cmd test
```

**This publishes the site.** Deploy only the site you changed, with the same command as in Step 7. A change in a shared file, such as anything under `runtime`, needs all three. Then run the checklist again.

## Step 11. Undo a bad deployment

Choose the first way that suits you.

**A. Deploy the copy you kept.** This works every time. **This publishes the site.** Use the backup folder from Step 10 and the right project name. This example restores the desk.

```powershell
npx.cmd wrangler@4 pages deploy "$HOME\owed-backup-2026-12-17\owed" --project-name owed-desk --branch main --commit-dirty=true --commit-message "Restore earlier desk"
```

**B. Roll back in the Cloudflare dashboard.** In the dashboard open Workers & Pages, choose the project, open Deployments, click the three-dot menu on an earlier production deployment and choose Rollback to this deployment, then confirm. Only production deployments that were built and not deleted can be used. Preview deployments cannot [https://developers.cloudflare.com/pages/configuration/rollbacks/]. Deployments older than 30 days are deleted, except the 100 newest and the current production one [https://developers.cloudflare.com/pages/configuration/rollbacks/]. That page does not mention Direct Upload projects [UNCONFIRMED, test after deploying]. If the menu is missing, use way A.

## Step 12. Stop or delete (only on purpose)

Do **not** delete or stop anything before the judging period ends. The project must keep working, free, until then. The team plan says 19 January 2027, 6:30 am India time (`docs\submission\_source\devpost-requirements.md`). `docs\Cloudflare-Deployment.md` says 18 January 2027. Use the later date and read the live rules page.

Deleting a project removes its three addresses for good. The name becomes free, and someone else could take it. Wrangler asks you to confirm and warns that the action cannot be undone (Wrangler's code). Do not add `--yes`. Deletion may fail if a project has more than 100 deployments [https://developers.cloudflare.com/pages/platform/known-issues/]. Ours will have far fewer.

```powershell
npx.cmd wrangler@4 pages project delete owed-bank-two
```

Use the right project name in the command, one project at a time.

## Step 13. Log out when you are finished

This removes the login from this laptop. It "will invalidate your current OAuth token and delete the stored credentials" [https://developers.cloudflare.com/workers/wrangler/commands/general/].

```powershell
npx.cmd wrangler@4 logout
```

## What is public and what stays on your laptop

- Everything inside `build\owed`, `build\bank-one` and `build\bank-two` becomes public. Never put a key, a password or private data in those folders. Staging copies only the files that belong on the web and leaves out tests, notes, PDFs and the Worker (`proxy\stage.mjs`).
- Your Cloudflare login stays in a file in your Windows user folder (Step 3). It is not in the project.
- A key for the organisers' check (see the checklist) lives only in one PowerShell window and is never saved in a file.

## Problems and fixes

| What you see | Why | What to do |
| --- | --- | --- |
| `npx : File ...npx.ps1 cannot be loaded because running scripts is disabled on this system` | PowerShell blocked the script version of npx | Type `npx.cmd` [https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies] |
| Wrangler says `fetch failed`, or a warning about a corporate proxy or VPN | Your network inspects secure traffic, and Wrangler does not trust its certificate | Get your organisation's certificate file (.pem), then run `$env:NODE_EXTRA_CA_CERTS="C:\path\to\company-ca.pem"` in the same window before Wrangler. Never set `NODE_TLS_REJECT_UNAUTHORIZED=0` [https://developers.cloudflare.com/workers/wrangler/install-and-update/] |
| `Your auth token has expired and could not be refreshed` | The login ran out | Log in again (Step 3) [https://developers.cloudflare.com/workers/wrangler/install-and-update/] |
| `Set OWED_PROXY_URL to your HTTPS Worker URL ending in .workers.dev/v1, or explicitly use --offline.` | You left out `--offline` | Add `--offline` |
| `Unset OWED_PROXY_URL before using --offline.` | The variable is set | Run the `if ($env:OWED_PROXY_URL)` line in Step 4 |
| `A different build/ already exists. Move it aside before staging.` | Another `build` folder is in the way | `Rename-Item build build-old` |
| `pages project create` refuses, on a new account | First 48 hours limit | Wait and try again [https://developers.cloudflare.com/pages/platform/limits/] |
| The address has extra letters | The name was taken | Step 9 |
| Deployment list says Preview | The branch is not the project's production branch | Step 8 |
| The upload count is 2 lower than 65, 61, 61 | The `.well-known` folder was not uploaded | Check `build\<site>\.well-known`, then deploy again and run checklist Step 1 |
| `Error: Pages only supports files up to 25 MiB` | A file is too big | Not expected here. The largest file is 1.5 MB [https://developers.cloudflare.com/pages/platform/limits/] |
| Everything works in the browser but a script run from PowerShell gets `403` and the page says error 1010 | Cloudflare's Browser Integrity Check blocks some default tool names. You cannot turn it off for a Pages project | Send a descriptive User-Agent. See checklist Step 4 [https://developers.cloudflare.com/pages/platform/known-issues/] |

## If you also read the older guide

`docs\Cloudflare-Deployment.md` and `proxy\README.md` were written for Git Bash and for the Worker plan. Do not copy these parts into PowerShell for this plan.

| In the older guide | Why it does not fit |
| --- | --- |
| `npx wrangler@4 ...` | In PowerShell use `npx.cmd wrangler@4 ...` |
| `unset OWED_PROXY_URL`, `export OWED_PROXY_URL=...`, `SK=...` and `"$SK/..."` | Git Bash only. PowerShell has its own lines in this guide and in the checklist |
| `node proxy/stage.mjs --offline` (section 2) | Builds the two banks only. This plan also needs `--desk` |
| `node proxy/stage.mjs` without `--offline` (section 4) | Needs `OWED_PROXY_URL` and writes the funded setting. Not for this plan |
| `node proxy/smoke.mjs`, `secret put`, `wrangler deploy` inside `proxy\` | Worker only. Skip |
| Only two `pages project create` lines (the banks) | The desk needs one too. Step 5 has all three |

## Pages used by this guide

- Direct Upload: [https://developers.cloudflare.com/pages/get-started/direct-upload/]
- Wrangler Pages commands and flags: [https://developers.cloudflare.com/workers/wrangler/commands/pages/]
- Wrangler login, logout and whoami: [https://developers.cloudflare.com/workers/wrangler/commands/general/]
- Wrangler install and certificate errors: [https://developers.cloudflare.com/workers/wrangler/install-and-update/]
- Production deployment with `--branch`: [https://developers.cloudflare.com/pages/functions/wrangler-configuration/]
- Project fields (name rule and production branch): [https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/create/]
- Limits: [https://developers.cloudflare.com/pages/platform/limits/]
- Serving pages (redirects and the home page fallback): [https://developers.cloudflare.com/pages/configuration/serving-pages/]
- Preview deployments: [https://developers.cloudflare.com/pages/configuration/preview-deployments/]
- Rollbacks: [https://developers.cloudflare.com/pages/configuration/rollbacks/]
- Known issues (Browser Integrity Check, fixed addresses, deleting): [https://developers.cloudflare.com/pages/platform/known-issues/]
- Pricing of plain file requests: [https://developers.cloudflare.com/pages/functions/pricing/]
- Creating an account: [https://developers.cloudflare.com/fundamentals/account/create-account/]
- Wrangler's own code (what it ignores, what it prints): [https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/wrangler/src/pages/validate.ts], [https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/wrangler/src/pages/deploy.ts], [https://raw.githubusercontent.com/cloudflare/workers-sdk/main/packages/wrangler/src/pages/projects.ts]
- PowerShell script rule: [https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies]
- npx prompt: [https://docs.npmjs.com/cli/v11/commands/npx]
