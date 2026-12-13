# Owed (working title): problem statement

Checked 12 to 13 December 2026.

## The problem

When a bank in India is late, Reserve Bank of India (RBI) rules often make it pay the customer for every day of delay. This covers a payment that left your account and never arrived, a credit card it does not close, a credit report complaint it does not resolve, and home loan property papers it does not return. The customer has to know the rule, count the days and chase each company separately.

## What we will build

Owed is an open agentic website that adds up what you are owed for these delays and shows your next step.

1. You say what happened, with dates.
2. After you agree, Owed asks each bank's agent website what its records show.
3. Plain code applies the dated RBI rule and adds up the amount. The AI only understands your question and explains the answer.
4. It shows the next step: complain to the company first, then go to the RBI Ombudsman if needed, with the opening and last dates. It drafts the complaint.

Private details stay in your browser. Each bank learns only about its own case.

## Why it needs the open agentic web

Each company holds its own records. Owed asks each one directly and no central company has to collect everything. NPCI's MyUPI helps with UPI complaints only.

## The rules (read in current RBI text)

| Situation | Deadline | Compensation | Source |
|---|---|---|---|
| UPI sent to a person, not credited | Reversal by the next day (T+1) | ₹100 a day after that | [Circular of 20 September 2019, annex 4(a)](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=11693) |
| UPI paid to a shop, payment not confirmed at the shop | Reversal within T+5 days | ₹100 a day after that | Same circular, annex 4(b) |
| Credit card closure not completed | 7 working days, with all dues paid | ₹500 a calendar day, only if nothing is outstanding | [Credit Cards Directions 2025, para 19](https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13155) (updated 1 October 2026) |
| Credit report complaint not resolved | 30 calendar days from first filing | ₹100 a calendar day | [Credit Information Reporting Directions 2025, para 35](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13154) (updated 1 July 2026) |
| Property papers not returned after a personal loan (includes home loans) is fully repaid | 30 days; 60 if papers are lost or damaged | ₹5,000 a day when the delay is the bank's fault. Applies to returns due from 1 December 2023 | [Responsible Business Conduct Directions 2025, paras 354 to 360](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13140) (updated 1 October 2026) |

**Ombudsman** ([Integrated Ombudsman Scheme 2026, clause 10(1)(e) to (g)](https://rbidocs.rbi.org.in/rdocs/content/pdfs/SCHEME16012026_A.pdf), in force from 1 July 2026): complain to the company first and keep proof. You may approach the Ombudsman if there is no reply within 30 days (or a longer time set by RBI, NPCI or card network rules), or you are not satisfied. File within 90 days of that time running out or of the company's last message, whichever is later.

The three 2025 Directions above are for commercial banks. Other lenders have their own.

## Two-minute demo

"I paid a shop by UPI 9 days ago and the shop got nothing. I also paid off my home loan 40 days ago and my papers have not come back."

1. Consent card, then made-up Demo Bank One answers: payment not reversed.
2. Consent card, then made-up Demo Bank Two answers: papers not released.
3. Code shows ₹400 for the payment (4 days past the 5-day limit) and ₹50,000 for the papers (10 days past the 30-day limit, if the delay is the bank's fault). Total ₹50,400. This is the memorable moment.
4. "Go to the Ombudsman" is locked: complain to the bank first. The complaint is drafted.
5. Show that private details stayed in the browser, and that refusing a partner gives a clear message.

## Plan

| By | Goal |
|---|---|
| 19 December | Two sites on two web addresses (Owed and Demo Bank One), one main agent each. Failed-payment and property-paper rules working, with a table of test dates. Repo partner check passes. |
| 26 December | Second bank site. Credit report rule. Card closure rule, shown as an estimate because working days depend on holidays. |
| 2 January | Design, Ombudsman steps, complaint draft, free AI for judges through a small server with limits. |
| 7 January | Testing, the official checker if it is out, video in your own voices, screenshots, description. |
| 9 January | Submit. |

## Risks and honest limits

- A judge may say UPI apps already do this. Only one of the four kinds of case is UPI; the value is adding up delay money across kinds of cases.
- The banks are made up. No real bank publishes an agent site, so say so openly.
- Wrong money advice can hurt. Show each rule, its date and "last checked", say "due under this rule if...", and do not call it legal advice.
- We found no figure for how many people miss these payments, so do not claim one.
- Not tested yet: the starter code, the consent steps and any free AI model.

## Copies checked

- No agentic site for these delays on the official list, in [Rayo's index](https://akshit9162.github.io/rayo/data/index.json) (308 networks, built 11 December) or in the open pull requests.
- On GitHub, [project-recourse](https://github.com/risaryan9/project-recourse) and a few small projects handle failed payments. None found for card closure, property papers or credit reports. Search again before writing code.

