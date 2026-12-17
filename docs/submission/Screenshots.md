# Screenshots to capture for Devpost

Eight pictures: seven on a desktop at 1280 by 720 pixels and one on a phone at 390 by 844 pixels. Upload them in the order below.

Ready-made pictures are in the folder `screenshots\devpost`. They were taken on 17 December 2026 from a local copy of the same code, except picture 2. Picture 2 shows the bank's web address, so it was retaken from the live desk after the upload and shows https://owed-bank-one.pages.dev. To retake any of them, use the steps below on the live addresses: https://owed-desk.pages.dev, https://owed-bank-one.pages.dev and https://owed-bank-two.pages.dev.

The other pictures in the `screenshots` folder were made by the browser test on local addresses. Use the ones in `screenshots\devpost` for Devpost.

## How to take every picture

1. Use current desktop Chrome or Edge with a new profile, no bookmarks bar, no extensions and no other tabs.
2. Press F12, then Ctrl, Shift and M to open the device toolbar. Choose "Responsive" and type 1280 by 720. For the phone picture, type 390 by 844 instead.
3. Reload the page before each picture so no earlier result is on screen. The desk keeps nothing between reloads.
4. Save each picture with the three-dot menu of the device toolbar and "Capture screenshot". Save as PNG with the file names below.
5. Pictures 3 and 4 need more room. For those two, type a larger size of the same shape, 1600 by 900 for picture 3 and 1920 by 1080 for picture 4. Scale the saved picture down to 1280 by 720 afterwards. This looks the same as zooming the browser out.
6. Never type a key, a real name or any real banking detail. Everything on screen must be the fictional sample data.

| Number | File name | What it shows |
| --- | --- | --- |
| 1 | 01-owed-total-50400.png | The bill to "YOUR BANK" after the sample check, with the ₹50,400 total and the stamp |
| 2 | 02-permission-card-bank-one.png | The permission card for Demo Bank One |
| 3 | 03-breakdown-property-documents.png | The breakdown with the RBI source and the next step |
| 4 | 04-all-four-cases.png | All four kinds of delay in one view |
| 5 | 05-demo-bank-one-statement.png | Demo Bank One on its own address |
| 6 | 06-agent-settings-empty-key.png | The settings box with the key field empty |
| 7 | 07-phone-390x844.png | The desk on a phone-sized screen |
| 8 | 08-my-cases-atm-bill.png | My cases: the bill and letter for an ATM that gave no cash (₹700) |

## 1. 01-owed-total-50400.png

Open https://owed-desk.pages.dev/ in a fresh tab and follow these steps.

1. Click "Check what they owe me".
2. On the card "Allow Demo Bank One?", click "Allow once".
3. On the card "Allow Demo Bank Two?", click "Allow once".
4. Wait until the red "OWED" stamp lands on the bill.
5. Scroll until both bank cards and the whole bill, from "BILL TO" to the stamp, are in the picture.
6. Capture.

The caption reads as follows.

> The bill to your bank: 400 rupees for a failed shop payment and 50,000 rupees for late loan papers, 50,400 rupees in all, each record shown only with permission.

## 2. 02-permission-card-bank-one.png

Open https://owed-desk.pages.dev/ in a fresh tab and follow these steps.

1. Click "Check what they owe me".
2. When the card "Allow Demo Bank One?" is on screen, capture it. Do not click "Allow once" or "Decline" yet. The card shows the bank's own web address and the reference "PAY-1001".

The caption reads as follows.

> Owed asks before it contacts a bank, and the card names the bank's own web address and the one reference it will receive.

## 3. 03-breakdown-property-documents.png

Open https://owed-desk.pages.dev/ and do the steps of picture 1 first. Then follow these steps with the device size set to 1600 by 900.

1. Click "View breakdown" on the "Property documents" card.
2. Check that the whole box is in view. You should see "Estimated outstanding ₹50,000", the line "Responsibility: Bank (sample assumption)", the heading "Next step" and the link "View RBI rule".
3. Do not click "View RBI rule".
4. Capture, then scale the picture down to 1280 by 720.

The caption reads as follows.

> A breakdown shows the deadline, the late days, the daily rate, the RBI rule and the next step, and it says that the sample assumes the bank caused the delay.

## 4. 04-all-four-cases.png

Open https://owed-desk.pages.dev/ in a fresh tab, set the device size to 1920 by 1080 and follow these steps.

1. Click "Change scenario".
2. In the "Scenario" menu, choose "All four cases".
3. Tick "Prepare a private draft for each eligible result".
4. Click "Check records".
5. On "Allow Demo Bank One?", which now lists "UPI payment" and "Credit card closure", click "Allow once".
6. On "Allow Demo Bank Two?", which now lists "Property documents" and "Credit report correction", click "Allow once".
7. Wait until the banner says "4 of 4 records checked".
8. Scroll until the bill with its four lines, the total and the stamp is in view.
9. Capture, then scale the picture down to 1280 by 720. The card closure amount follows the calendar, so it will not be the same on every day. That is expected.

The caption reads as follows.

> All four kinds of delay in one view, a UPI payment, loan papers, a credit card closure and a credit report correction, with the card amount shown as an estimate.

## 5. 05-demo-bank-one-statement.png

Open https://owed-bank-one.pages.dev/ on its own in a fresh tab. It is a separate website, not a page of the desk. Then follow these steps.

1. Scroll down about 170 pixels, until the two record cards, "UPI payment" and "Credit card closure", and the "Bank agent" box are all in view.
2. Click "Run bank agent".
3. Wait for the green line "Verified both records against the statement. PAY-1001 and CARD-2001 match."
4. Capture.

The caption reads as follows.

> Demo Bank One on its own web address. It is a fictional bank, and its own agent checks its own records.

## 6. 06-agent-settings-empty-key.png

Open https://owed-desk.pages.dev/ in a fresh tab and follow these steps.

1. Click the gear icon at the top right of the desk (hover text "Agent settings").
2. Leave the "API key" field empty. It shows the grey words "Session only".
3. Capture the whole box.

The two fields above the key already hold an example web address and a model name from a third-party provider. They are plain text defaults in our code. [TBD: decide whether to keep them or to blur them, in the same way as for the video.]

The caption reads as follows.

> By default the agents follow a script and need no key. A visitor can paste their own key here to use a real model, and the key field is empty.

## 7. 07-phone-390x844.png

Open https://owed-desk.pages.dev/ on a real phone, or in desktop Chrome with the device toolbar set to 390 by 844. Then follow these steps.

1. Reload the page.
2. Click "Check what they owe me", then click "Allow once" on each of the two cards.
3. Wait until the red "OWED" stamp lands on the bill.
4. Scroll until the bill's two lines, the total and the stamp are in view.
5. Capture. On a real phone, use the phone's own screenshot button instead.

The caption reads as follows.

> The same desk on a phone-sized screen, with the same two permissions and the same 50,400 rupee total.

## Spare ideas

If you want more pictures, two more screens are worth a shot. The "RBI rules" page, opened from the top bar, lists every rule with its deadline, daily rate and source link. The "Complaint draft" box, opened with "Review draft" after a check that had the draft option ticked, shows a letter marked as a fictional example that is never sent.
