# Cloudflare Free deployment

> **Note, 16 December 2026.** For the submission use [Deploy-Windows.md](Deploy-Windows.md). This older guide was written for the Worker plan, uses Git Bash, and covers only the two banks in its early steps. The Worker is optional and is not part of the submission: the organisers' Stage 1 check sends one real request to a site's own model router, so a Worker that is down or out of its free allowance can make a site fail. See [Stage1-Notes.md](Stage1-Notes.md).

The two bank sites and the Worker are Pratham’s deployment scope. Anhad deploys the Owed desk. This package has no production credentials. The addresses below are planned domains until confirmed in the Cloudflare dashboard. Never enable a third-party domain as an approved peer. Use a **Workers Free** account. Do not enable a paid Workers plan or attach paid inference as a fallback.

## 1. Check the account and project names

Run these commands from the team clone or the extracted project. Wrangler 4.173.1 was used for the local dry run. Confirm which account is selected before creating anything.

```sh
npx wrangler@4 login
npx wrangler@4 whoami
npx wrangler@4 pages project list
```

Create each missing project only once. Anhad must confirm the desk domain separately.

```sh
npx wrangler@4 pages project create owed-bank-one --production-branch main
npx wrangler@4 pages project create owed-bank-two --production-branch main
```

Check the actual Pages URLs. If any name is taken, use a project name controlled by the team, tell Anhad and edit ORIGINS in proxy/config.mjs before building or deploying. Keep the order desk, bank one, bank two. The staging script rewrites the desk and bank links, callers and public files together. Replace example project names in these commands as needed.

## 2. Optional early bank check without a model

This publishes the working bank statements and scripted browser actions only. It does not establish free AI. From Git Bash, clear any old router URL, stage the two banks, then deploy the generated public folders individually.

```sh
unset OWED_PROXY_URL
node proxy/stage.mjs --offline
npx wrangler@4 pages deploy build/bank-one --project-name owed-bank-one --branch main
npx wrangler@4 pages deploy build/bank-two --project-name owed-bank-two --branch main
```

## 3. Configure the Worker and verify a real tool call

Follow [proxy/README.md](../proxy/README.md) for the Workers Free billing check, restricted token, Wrangler secret prompts, migration, and dry run. The Worker needs AI_ACCOUNT_ID, AI_TOKEN and IP_HASH_KEY as encrypted secrets. Use the actual workers.dev hostname printed by Wrangler. For example, from the project root in Git Bash run the following after provisioning. Replace your-subdomain first.

```sh
export OWED_PROXY_URL=https://owed-proxy.your-subdomain.workers.dev/v1
node proxy/smoke.mjs "$OWED_PROXY_URL"
```

Stop if the streamed tool and second-turn answer fail. The smoke test uses two real model requests. Workers AI is limited by its free daily allowance as well as local quotas. A complete review can use about a dozen requests, so 120 shared calls per UTC day is a small demo budget. Monitor usage and preserve enough capacity for judging.

## 4. Stage the funded manifests and deploy both banks

```sh
node proxy/stage.mjs
npx wrangler@4 pages deploy build/bank-one --project-name owed-bank-one --branch main
npx wrangler@4 pages deploy build/bank-two --project-name owed-bank-two --branch main
```

Share the Worker **URL only** and verified bank URLs with Anhad. Anhad can set the same OWED_PROXY_URL in the full integrated package and run `node proxy/stage.mjs --desk` to prepare build/owed for review. The command only stages static files. Deployment of the desk is Anhad's decision. Keep private project files, tests, PDFs, Worker source and secrets off Pages. Never deploy the entire ZIP.

## 5. Check from the final origins

Run from a checkout alongside agentic-web. Adjust any changed origins. Make sure the two banks and the desk return HTTP 200 for the manifest, named network JSON, links and bridge, with CORS on the public files. Production checks must use HTTPS.

```sh
SK=../agentic-web/skills/agentify-website/scripts
node "$SK/check_partner.mjs" https://owed-bank-one.pages.dev/demo_bank_one --origin https://owed-desk.pages.dev
node "$SK/check_partner.mjs" https://owed-bank-two.pages.dev/demo_bank_two --origin https://owed-desk.pages.dev
node "$SK/check_partner.mjs" https://owed-desk.pages.dev/owed_desk --origin https://owed-bank-one.pages.dev
```

Use a clean browser session. Load the sample without a personal key, approve separately, and confirm ₹50,400 within the 90-second active budget. Try one denial and both denials. Confirm private fields are absent from model prompts and each bridge sees only its own references. Test a restricted personal key separately with a trusted provider. No bank or Worker should get that personal key. Keep it out of recordings. Check real Chrome, Edge and a phone. Run the organizer's latest compliance checker when available.

The current team plan keeps the three sites free and available through 19 January 2027 at 6:30 am India time. The optional Worker is outside the submission. Confirm the judging window against the official rules. A Git push alone does not update these manually deployed sites. If a deployment fails, restore the previous known-good Pages deployment and Worker version from Cloudflare, then repeat the checks.
