# Owed: the problem and the rules

## The problem

When a bank in India is late, Reserve Bank of India (RBI) rules often make it pay the customer for every day of delay. This covers a payment or cash withdrawal that left your account and never arrived, a credit card it does not close, a credit report complaint it does not resolve, and home loan property papers it does not return. The customer has to know the rule, count the days and chase each company separately.

## What Owed does

Owed is an open agentic website that adds up what you may be owed for these delays and shows your next step.

1. On the demo, two made-up bank websites each hold records. After you agree, Owed asks each bank's agent for its record.
2. Plain code applies the dated RBI rule and adds up the amount. The AI never does the sums.
3. With your own dates, under My cases, Owed works out each case in your browser. With your own model, an agent reads your description and suggests the cases for you to check.
4. It shows the next step: complain to the company first, then go to the RBI Ombudsman if needed, with the opening and last dates. It drafts the complaint.

Each bank learns only about its own case.

## Why it needs the open agentic web

Each company holds its own records, so Owed asks each one directly and no central company has to collect everything.

## The rules (checked against RBI text, 12 to 17 December 2026)

| Situation | Deadline | Compensation | Source |
| --- | --- | --- | --- |
| UPI sent to a person, not credited | Reversal or credit by the next day (T+1) | ₹100 a day after that | [Circular of 20 September 2019, annex 4(a)](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=11693) |
| UPI paid to a shop, payment not confirmed at the shop | Reversal within T+5 days | ₹100 a day after that | Same circular, annex 4(b) |
| ATM debited the account but gave no cash | Reversal within T+5 days | ₹100 a day after that, to the account holder | Same circular, annex 1(a) |
| IMPS sent, not credited | Reversal or credit by the next day (T+1) | ₹100 a day after that | Same circular, annex 3(a) |
| Credit card closure not completed | 7 working days, with all dues paid | ₹500 a calendar day, only if nothing is outstanding | [Credit Cards Directions 2025, para 19](https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13155) (updated 1 October 2026) |
| Credit report complaint not resolved | 30 calendar days from first filing | ₹100 a calendar day | [Credit Information Reporting Directions 2025, para 35](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13154) (updated 1 July 2026) |
| Property papers not returned after a personal loan (includes home loans) is fully repaid | 30 days; 60 if papers are lost or damaged | ₹5,000 a day when the delay is the bank's fault. Applies to returns due from 1 December 2023 | [Responsible Business Conduct Directions 2025, paras 354 to 360](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13140) (updated 1 October 2026) |

The payment rules (the 2019 circular) apply to domestic transactions from 15 October 2019.

**Ombudsman** ([Integrated Ombudsman Scheme 2026, clause 10(1)(e) to (g)](https://rbidocs.rbi.org.in/rdocs/content/pdfs/SCHEME16012026_A.pdf), in force from 1 July 2026): complain to the company first and keep proof. You may approach the Ombudsman if there is no reply within 30 days (or a longer time set by RBI, NPCI or card network rules), or you are not satisfied. File within 90 days of that time running out or of the company's last message, whichever is later.

The three 2025 Directions above are for commercial banks. Other lenders have their own.

## What is not covered yet

The same 2019 circular also sets deadlines for card payments at shops and online, card-to-card transfers, Aadhaar Pay, NACH and wallet transactions. Owed does not work those out yet.

## Limits

- The banks and their records are made up. No real bank publishes an agent website yet.
- Amounts are estimates under each rule, not legal advice. Check the current text before relying on a number.
