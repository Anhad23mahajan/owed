# How Owed works

There are three independent websites. A fourth service optionally pays for model requests. The browser loads the agent networks and runs the tools. All bank data is synthetic and deliberately public in the bank fixtures. Private context keeps references and records outside model prompts. It does not turn the demo into authenticated banking.

## One review

1. On the desk, **Check what they owe me** selects two fictional references. **Change scenario** can select a different subset. The local form checks each prefix and four-digit number. A case created under My cases never enters this review.
2. The `owed_guide` agent calls `load_cases`. A one-turn ID identifies the in-memory selection. The tool moves references to private context (`sly_data`). The model gets a fixed request and a list of helpers.
3. The desk enables `ask_bank_one` and `ask_bank_two` in separate rounds, only when needed. Each helper has one permitted partner and a separate list of private fields. Owed asks for permission before fetching a partner network. Denying either bank leaves the other available.
4. The browser fetches the approved partner's public manifest and network definition. The bank's bridge serves the permitted read actions from its own origin. Each action has empty public arguments and reads one private reference. Only the desk origin may call the shared actions. Each bank can also verify its own statement locally.
5. The desk checks the returned private record's field count, types and dates. Only a valid record accepted by the runtime is counted. Public receipts contain a short status. An incomplete review uses only already accepted reads. A denial, unknown reference, invalid date or unavailable site cannot create a balance.
6. `calculate_owed` passes the accepted evidence to the local calculator. Owed counts calendar days after the deadline, stops on resolution or the displayed date in India, and subtracts compensation already received, with a minimum of zero. Principal and refunds are excluded. The model cannot supply a number for the estimate.
7. The breakdown shows the local reason and next step. Nothing a model says is shown on the page. The optional `draft_complaint` action prepares letters locally when requested. Later drafts can also be generated directly from a breakdown, without new bank calls. Visitors can edit and copy them. No submission or other external write occurs.
8. A check can be stopped. The visitor keeps any results already confirmed before cancellation. Owed stops asking for more permissions. Going back in the browser while a permission card is open also stops the check.

A real model can answer in words or call the wrong tool. Each round offers one legal step, and the page makes that call itself if the model does not.

## Reading a story

With the visitor's own model, **Describe a delay** under My cases goes to the `story_reader` agent. The page makes the front agent's hand-over call itself, so one model call is made. The model receives the submitted text after Owed masks some common identifiers. Masking can miss private details, so use fictional examples. The model can only call `suggest_cases` with case types and dates. The page drops anything else, and the visitor checks every field before saving. No bank is contacted. Without a model, a small classifier on the device suggests the cases.

## Network contract

| Site | Network | Front agent | Model-facing operation |
| --- | --- | --- | --- |
| Desk | owed_desk | owed_guide (with story_reader) | load_cases, calculate_owed, draft_complaint, suggest_cases |
| Bank One | demo_bank_one | bank_one_assistant | get_payment_status, get_card_status |
| Bank Two | demo_bank_two | bank_two_assistant | get_loan_papers_status, get_credit_complaint_status |

| Reference | Private result | Fields in addition to compensation_paid_inr |
| --- | --- | --- |
| payment_ref | payment_record | kind, amount_inr, debited_on, reversed_on |
| card_ref | card_record | closure_requested_on, dues_cleared_on, closed_on, outstanding_inr |
| loan_ref | loan_record | repaid_on, papers_returned_on, papers_lost_or_damaged |
| report_ref | report_record | filed_on, resolved_on |

Public discovery files are agent-manifest.json, the named .network.json, agent-mcp.json, links.json and the two .well-known files. The action bridge is at bridge/action-bridge.html. The original runtime is vendored with its licence. Edit .hocon sources and use the official build_network.mjs tool to regenerate network files. Check changes with --check. Optional CRUSE generative UI is off. The sites render their own controls.

## Fixture assumptions and results

| Reference | Example | Estimate today |
| --- | --- | --- |
| PAY-1001 | ₹1,200 failed shop payment nine days ago, five allowed days | ₹400 |
| PAY-1002 | Same debit reversed two days ago | ₹200 |
| PAY-1003 | Same open delay with ₹100 compensation already received | ₹300 |
| PAY-1004 | ₹600 sent to the customer by another person two days ago and not yet credited (receiver's side) | ₹100 |
| LOAN-3001 | Full repayment 40 days ago, original papers pending, bank responsibility assumed | ₹50,000 |
| LOAN-3002 | Lost originals, 60 days allowed, 40 elapsed | ₹0 so far |
| LOAN-3003 | Original papers pending, responsibility unknown | Excluded pending confirmation |
| CR-4001 | Eligible correction complaint pending for 45 days | ₹1,500 |
| CARD-2001 | Dues cleared and closure requested 30 days ago | Varies with the calendar |

My cases also works out ATM withdrawals that gave no cash (five days, ₹100 a day, annex row 1(a)) and IMPS transfers not credited (one day, ₹100 a day, annex row 3(a)). The demo banks hold neither.

The loan contract does not state fault. Only LOAN-3001 carries the explicit illustrative assumption. The desk asks for responsibility on other overdue loans. For cards, seven working days exclude Sundays, second and fourth Saturdays and the three national holidays (26 January, 15 August and 2 October). Other bank holidays are unmodelled. The subsequent late days are calendar days. The credit report amount is shared between responsible institutions. Count it once.

## Modes and risks

- Each settings dialog (the desk and both banks) shows a key field as soon as it opens. The endpoint and model are pre-filled for OpenAI. A visitor's own key runs the same networks on a real model. The pages carry `data-agent-check` marks so the organisers' Stage 1 check can find the start button, the key field and the save button.
- The Worker is optional and is not part of the submission, because the organisers' Stage 1 check sends one real request to a site's own router. See [Stage 1 notes](Stage1-Notes.md).

- The key field is a masked text box where the browser supports it, so browsers do not offer to save the key as a password.
- The desk and bank pages send `X-Frame-Options: DENY`; the bridge pages stay frameable so the desk can call the bank actions.
- The shipped manifests use browser://mock. This scripts the model decisions. The actual network permissions, partner requests, actions, private contexts, receipts and calculation still execute.
- Publisher-funded staging points the browser at one Cloudflare Worker. The Worker allows three known origins and a single Workers AI model. A SQLite Durable Object reserves quota. CORS constrains browsers, and quotas cap use by clients that can imitate an Origin header. Model call allowances can run out.
- A personal key override goes directly to the configured trusted provider. Never use the Worker or a bank as that endpoint. Provider charges and retention policies can apply. Test with fictional data only.
- Do not store identifiers, secret values or raw provider errors in logs, recordings, screenshots or URLs. Public fixture IDs on the statement and demo screen are illustrative. A real banking integration would require separate authentication, authorization, legal review and operational controls.
