# CON-21: consultation device verification pass

Ticket: PAL-72 (CON-21). Script: the ticket's eight steps, run on staging (`stg-qlegal-docusign`). Screenshots per step are attached to PAL-72; this file is the record.

## Devices, builds and accounts

| Run | Device | Build | Role, account |
|---|---|---|---|
| 2026-10-06, steps 1-6 and 8 | Android emulator `medium_phone`, Android 16 / API 36 | release APKs of `bfaa89672`, `25a436138`, `589bfd4f5`, `d37b9302a` (`notario-mobile`), staging config | client, CLIENT2 |
| 2026-10-06, step 2 | iPhone 16 Plus | release build of `25a436138`, local bundle id `com.quanbyit.qlegal.migz` | lawyer, ENP2 (testaccount2) |
| 2026-10-06, step 7 (largest text, VoiceOver) | emulator at `font_scale` 2.0; iPhone at the largest accessibility size | `857821dc0` | client (emulator), lawyer (iPhone) |
| 2026-10-09, step 7 (TalkBack for steps 1, 3, 5, 6) | Android emulator `medium_phone` | release APK of `94d79905c` (`mt/notario-mobile-merged-schema`), staging config | client, CLIENT2; lawyer actions (claim, quote, start, end) sent by API as ENP2 |

The config was read out of each artifact before use (staging host hits in `libapp.so`), never assumed.

## Results by step

| Step | Result | Deviations, and where they went |
|---|---|---|
| 1 Book | Consultation booked with a document; no recording question (CON-3); price is the lawyer's fee (CON-2) | 30 MB document refused at assembly by the server's 25 MB signable cap: message fixed (`bfaa89672`). Copy: CON-DEV-16 (PAL-105) |
| 2 Lawyer | Request appears; claim and quote enabled; duration correct (CON-14) | Quote could not carry a time: PAL-88 (CON-DEV-9). Quote sheet overlap and "Signer admission": PAL-80 (CON-DEV-1). Account is not commission-blocked, so CON-13's gate rests on CON13-T01..T05 |
| 3 Quote and pay | Length, time, "Lawyer's fee", itemisation adds up (CON-5, CON-6); paid | Reopened paid quote offered Pay again: PAL-81 (CON-DEV-2). "Accepted" said the client chose the time: PAL-82 (CON-DEV-3) |
| 4 Window | Joinable from confirmation | Not shown "well before" the time on 10/6, because the time was fixed when the quote was sent (step 2) |
| 5 Session | No sign, attestation or book entry (CON-9, client and lawyer under VoiceOver); documents view-only; lawyer ends with no ENB step | Client saw "connection dropped" after the end: PAL-83 (CON-DEV-4). Lawyer room at large text: PAL-86 (CON-DEV-7), PAL-103 (CON-DEV-14) |
| 6 After | Ended panel names no document or download (CON-12); row reads "Consultation complete", never "Notarized" (CON-15) | Row read "Consultation. Consultation.": PAL-87 (CON-DEV-8) |
| 7 Largest text | Completed end to end at 200% / largest | Bottom bar: PAL-84 (CON-DEV-5). Get help over content: PAL-85 (CON-DEV-6). Every screen at 200%: PAL-90 (CON-DEV-11) |
| 7 TalkBack, client, steps 1, 3, 5, 6 (10/9) | Every step completed with TalkBack alone | Unlabelled self-view, silent outcomes, step counter, fee row: PAL-104 (CON-DEV-15). Copy: PAL-105 (CON-DEV-16). Focus on Get help after a screen change, room opening not announced, lobby header after start, location prompt: PAL-106 (CON-DEV-17), open |
| 8 Cancel | Preview ("costs you nothing", "₱174.00 becomes wallet credit") matched staging (0 fee debts, `cancel_credit` +174); "I found another lawyer" offered (CON-16) | Preview failed on the review id: fixed (`d37b9302a`) |

## Not covered

- **A commission-blocked lawyer** (step 2): none of our staging accounts is one.
- **VoiceOver on the client** (iPhone, steps 1, 3, 5, 6): the client screen-reader pass was TalkBack on Android; VoiceOver was run on the lawyer's room.
- **Step 5 with the lawyer in the video** on 10/9: the lawyer started and ended the room by API and did not join, so the room was seen in its "waiting for your lawyer" state.

## Raw server English

None reached the user in any step. The one server refusal met (the 25 MB cap, step 1) is shown as "Too large to send" with a remedy (`bfaa89672`).
