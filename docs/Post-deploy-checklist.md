# Check the live sites after deploying

Written on 16 December 2026. Run these checks after `Deploy-Windows.md`, and again after every change. Use Windows PowerShell. Every check here only reads the sites. None of them changes anything.

## Before you start: type the three addresses once

Use the real addresses from Step 6 of the deployment guide. Then keep this window open for all the steps.

```powershell
$desk = "https://owed-desk.pages.dev"
$one  = "https://owed-bank-one.pages.dev"
$two  = "https://owed-bank-two.pages.dev"
```

## Step 1. The files are there and other websites may read them

All three sites include a top-level `404.html`. Check that a deliberately missing path such as `/missing-owed-check.json` returns HTTP 404 on each. For the real files, check both HTTP status and content type using the block below.

```powershell
$ua = "owed-deploy-check"
$files = @(
  @($desk, "agent-manifest.json"), @($desk, "owed_desk.network.json"), @($desk, "links.json"), @($desk, "agent-mcp.json"),
  @($desk, ".well-known/nsdeploy.json"), @($desk, ".well-known/nsdeploy-agent.json"), @($desk, "bridge/action-bridge.html"), @($desk, "runtime/index.js"),
  @($one, "agent-manifest.json"), @($one, "demo_bank_one.network.json"), @($one, "links.json"), @($one, "agent-mcp.json"),
  @($one, ".well-known/nsdeploy.json"), @($one, ".well-known/nsdeploy-agent.json"), @($one, "bridge/action-bridge.html"), @($one, "runtime/index.js"),
  @($two, "agent-manifest.json"), @($two, "demo_bank_two.network.json"), @($two, "links.json"), @($two, "agent-mcp.json"),
  @($two, ".well-known/nsdeploy.json"), @($two, ".well-known/nsdeploy-agent.json"), @($two, "bridge/action-bridge.html"), @($two, "runtime/index.js")
)
foreach ($f in $files) {
  $url = "$($f[0])/$($f[1])"
  $line = curl.exe -s -L -o NUL -A $ua -H "Origin: https://example.com" -w "%{http_code} %{content_type} cors=%header{access-control-allow-origin}" $url
  "$line   $url"
}
```

What a good result looks like:

- Every line starts with `200`.
- Lines ending in `.json` show `application/json`. If one shows `text/html`, the file is missing and you got the home page.
- The `.js` lines show a JavaScript type, such as `application/javascript`.
- The bridge lines show `text/html`.
- The public files (the manifests, network files, `links.json`, `agent-mcp.json` and both `.well-known` files) show `cors=*`. An empty `cors=` on one of these means `_headers` did not apply to it. The bridge page and the `runtime` files do not need it.

The bridge address ends in `.html`, and Cloudflare sends visitors to the same address without `.html`. `-L` follows that. To see the redirect itself:

```powershell
curl.exe -s -o NUL -A $ua -w "%{http_code} goes to %{redirect_url}" "$one/bridge/action-bridge.html"
```

## Step 2. The organisers' partner check

This needs the `agentic-web` folder next to the project folder (`$HOME\agentic-web`).

```powershell
$sk = "$HOME\agentic-web\skills\agentify-website\scripts"
```

```powershell
node "$sk\check_partner.mjs" "$one/demo_bank_one" --origin $desk
```

```powershell
node "$sk\check_partner.mjs" "$two/demo_bank_two" --origin $desk
```

```powershell
node "$sk\check_partner.mjs" "$desk/owed_desk" --origin $one
```

Each one should end with a line that starts with `OK:`.

## Step 3. The Stage 1 conformance check on the live addresses

This is the most important check. The organisers' script opens each live page in Chrome. It is on the main branch of their repository. Get a fresh copy first, because it may have changed.

```powershell
git -C "$HOME\agentic-web" fetch --prune origin
```

```powershell
$day = Get-Date -Format "yyyy-MM-dd"
git -C "$HOME\agentic-web" archive --format=zip --output="$HOME\agentic-web-validator-$day.zip" origin/main conformance skills
Expand-Archive "$HOME\agentic-web-validator-$day.zip" "$HOME\agentic-web-validator-$day"
```

Then run it once per site. It takes a minute or two each.

```powershell
$chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe"
$checker = "$HOME\agentic-web-validator-$day\conformance\check_site.mjs"
```

```powershell
node $checker "$desk/" --chrome $chrome
```

```powershell
node $checker "$one/" --chrome $chrome
```

```powershell
node $checker "$two/" --chrome $chrome
```

Each must end with `Result: PASS`. A line about skipping the real model request is normal without a key.

**Optional: the one real model request.** If you have an OpenAI key with a low spending limit, set it in this window only. The typing stays hidden. Never put the key in a file or paste it into a chat. Then run the three commands above again. Remove the variable afterwards.

```powershell
$secure = Read-Host "OpenAI key (typing is hidden)" -AsSecureString
$env:CONFORMANCE_OPENAI_API_KEY = [System.Net.NetworkCredential]::new('', $secure).Password
```

```powershell
Remove-Item Env:CONFORMANCE_OPENAI_API_KEY
```

## Step 4. If a script gets 403 or "error 1010"

Cloudflare can block some automatic tools that a browser would pass. The check already asks a second time when it gets a 403. If a site still fails only for scripts, write down the message and tell the team. Do not change the site to work around it without testing again.

## Step 5. Look at the sites yourself

Use a new private window. Then repeat the main path on a phone.

1. Open the desk. Look for the two fictional banks, a pending bill and the main check button.
2. Choose **Check what they owe me**. A card asks to allow Demo Bank One. Choose **Allow once**. A second card asks for Demo Bank Two. Choose **Allow once**.
3. The total shows **₹50,400**, with two records checked.
4. Choose **View breakdown** on each case. The rule, the deadline and the next step appear.
5. Choose **Check again**, allow Bank One and choose **Decline** for Bank Two. Only **₹400** remains. Run another check and decline both. No estimate appears.
6. Open the gear (**Agent settings**). The fields appear. Close without typing a key.
7. Open both bank pages. Each shows its fictional statement. **Run bank agent** says both records were verified.
8. Open **RBI rules** and follow two of the source links.
9. Under **My cases**, choose **Describe a delay** and type "The ATM took my money 12 days ago and gave me no cash". Choose **Review details**. The device’s reader suggests an ATM case. Answer Yes to both questions, choose "Still unresolved" and "None", then Save case. The bill shows ₹700.
10. If you have a model key: add it in **Agent settings**, run a check, then **Describe a delay** again. Both should work, and **Activity** lists the agent steps. Reload afterwards to drop the key.

## Step 6. What a failing result usually means

| What you see | Likely cause | Where to look |
| --- | --- | --- |
| Step 1 shows `text/html` for a `.json` address | The file was not uploaded | `build\<site>`, then deploy that site again |
| Empty `cors=` on a public file, or `M2 manifest.cors` or `N2 network.cors` | `_headers` was not applied | `build\<site>\_headers` |
| `S1 site.url` | No manifest at the address you gave | The address, then the deployment list |
| `P1 page.runs` | The check could not find the key field or the start button | The `data-agent-check` marks in `owed\app.js` and both bank `index.html` files. Run `npm.cmd run check:stage1` locally first |
| `P3 page.grounded` | No tool ran | The browser console on that page |
| `Nothing failed, but the check couldn't make its one real model request` | A key was set that does not work, or the site points at a Worker that is not answering | Remove the variable, or check the manifest is `browser://mock` |
| "DOWN" or "did not serve" | The address did not answer, or a bot check blocked it | Step 4, then try again later |

After a fix, stage, test (`npm.cmd test`), deploy the changed site and run the checks again.
