# Owed's free AI Worker

> **Note, 16 December 2026.** This Worker is optional and is not part of the submission. The sites pass the organisers' Stage 1 check with their built-in scripted model, and a Worker would add a single point of failure for that check. See [docs/Stage1-Notes.md](../docs/Stage1-Notes.md). Deploy it only if the team decides it wants a free hosted model.

The site's agent runtime posts to `/v1/chat/completions` without a key. The Worker checks the origin and request, reserves one call in a shared SQLite Durable Object, then sends the messages and function definitions to [Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/) with its own token. Successful event streams pass through unchanged. The browser runs the tools. The Worker never opens a bank page or runs a tool.

The only model is [`@cf/openai/gpt-oss-20b`](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/). There is no automatic switch to a paid service. A visitor who chooses a personal key in the agent settings uses the separate BYOK provider in the site manifest. The Worker rejects visitor authorization headers.

## Run the offline checks

From the repository root with Node 24 or Node 22.15+, run

```sh
node --test "proxy/tests/*.test.mjs"
```

These tests need no installation or credentials. They exercise real SQLite queries, CORS preflight, rejected inputs, error handling, the token cap and two streamed turns against a simulated provider. They cannot establish live model availability or account limits.

## Prepare a free deployment

1. Use a **Workers Free** account. Check the [current pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) before enabling the route. Free accounts stop at 10,000 neurons per day. Workers Paid accounts can incur overages. The Worker cannot inspect your billing plan. Its call counts alone do not guarantee a zero bill.
2. Confirm you control all three HTTPS origins in `proxy/config.mjs`. Replace any unavailable Pages names with your assigned ones before deploying and staging. Keep the order desk, Bank One, Bank Two. Never allow a domain someone else owns.
3. From Cloudflare's [Workers AI API setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/), create a dedicated token with Workers AI Read and Edit restricted to that one Free account. Set an expiry after judging. Keep the 32-character account ID and token private. The token differs from Wrangler's deployment login.
4. In a trusted terminal, run the commands below from the repository root. Select your Free account and check the target before deploying. The initial Worker will refuse chat requests until the secrets are set. Enter the account ID and AI token only at Wrangler's secret prompts. The last command pipes a new random HMAC secret directly to Wrangler.

```sh
cd proxy
npx wrangler@4 login
npx wrangler@4 whoami
npx wrangler@4 deploy --dry-run
npx wrangler@4 deploy
npx wrangler@4 secret put AI_ACCOUNT_ID
npx wrangler@4 secret put AI_TOKEN
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))" | npx wrangler@4 secret put IP_HASH_KEY
cd ..
```

`wrangler.toml` creates the SQLite Durable Object in migration `v1`. Keep its name and binding stable on subsequent deploys. Secrets persist across code deploys. Avoid rotating the HMAC secret during a demo day because that resets visitor identifiers. To stop inference immediately, revoke the AI token in Cloudflare and remove the Worker secret.

## Verify before switching on the sites

Use the actual lowercase workers.dev hostname printed by Wrangler, with `/v1` appended and no trailing slash. The following Bash or Git Bash commands run from the repository root.

```sh
export OWED_PROXY_URL=https://owed-proxy.your-subdomain.workers.dev/v1
node proxy/smoke.mjs "$OWED_PROXY_URL"
```

The smoke check uses **two real model calls**. It sends a CORS preflight, expects a streamed function call, returns a random fictional receipt code as the tool result, and checks that the second stream includes that value. It requires no personal key or bank data. A pass prints `PASS  CORS, streamed tool call and streamed answer using the tool result.` A failure means the live flow still needs investigation. Check the plan, tokens, origin, usage and model's tool support before staging.

```sh
node proxy/stage.mjs
# Include the desk only from the full project with Anhad's files.
node proxy/stage.mjs --desk
```

For an earlier deployment without funded inference, use `node proxy/stage.mjs --offline` with `OWED_PROXY_URL` unset. This keeps the explicit browser mock and prepares both banks.

With funded inference, the first command prepares both bank folders in `build/`. The second also prepares the desk. Choose the appropriate command. Staging sets `publisher_funded: true` and `mock: false` in the generated top-level manifests. Deploy each generated site separately using the project's Pages instructions. Never upload `proxy/` as a Pages directory. Test a browser without a saved key, confirm the funded setting, and time a full sample check against the challenge's 90-second active time limit.

## Optional local integration with real inference

The regular local demo and automated tests work without this step. For a local Worker, create a private `proxy/.dev.vars` file with `AI_ACCOUNT_ID`, `AI_TOKEN`, `IP_HASH_KEY` (at least 32 random characters) and `ALLOW_LOCAL=1`, one assignment per line. Keep the file out of Git, ZIPs, screen recordings and chats. Use a separate local token where possible. Local Worker requests still consume the account's real AI allowance. The local counter is separate from the deployed counter.

```sh
# Terminal one, from the repository root
cd proxy
npx wrangler@4 dev --local --ip 127.0.0.1 --port 8787
```

```sh
# Terminal two, from the full repository root
node proxy/smoke.mjs http://127.0.0.1:8787/v1
OWED_PROXY_URL=http://127.0.0.1:8787/v1 node scripts/dev.mjs
```

The local origin list applies only when the explicit flag is set and the Worker itself is on `http://127.0.0.1:8787`. Never upload `.dev.vars` or set `ALLOW_LOCAL` as a production binding.

## Limits and privacy

| Scope | Limit |
| --- | --- |
| One request | 64 KiB JSON, 128 messages, 32 function tools, one completion |
| Model | 768 output tokens, low reasoning effort, 30-second timeout |
| One IP | 24 calls per UTC minute, 48 per UTC day |
| All three sites | 120 calls per UTC day |

One sample run may need about a dozen model calls. The provider's account-wide allowance may run out first. Check usage during judging. Calls reserve capacity before inference, including failed attempts. The counters reset at 00:00 UTC (05:30 IST). A shared network can hit one visitor limit. The Worker returns a short plain-text 429 on quota exhaustion and fails closed if its counter or secrets are unavailable.

The Worker uses only Cloudflare's connecting IP to derive a daily HMAC identifier. The object stores counters and those identifiers. It removes old rows at the next reservation after rollover. This code does not log prompts, tokens or raw IPs. Hosting and model providers have their own processing policies. CORS blocks unrelated web pages but scripts can forge an Origin header. Use only fictional data. A visitor's typed text goes to the selected model provider, so never paste real references or keys into chat.
