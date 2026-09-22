# Sales Event QR Sign-Ins

## Operator Flow

Sales users manage event QR sign-ins from `/sales/events`.

1. Create an event with a clear name, optional location, start/end time, and `active` status when the QR is ready for use.
2. Open the event detail page and generate a QR. The raw public URL is shown only after generation, so copy or download the QR before leaving the page.
3. Display the QR at the booth or event check-in area. Attendees scan it and sign in through the existing QLegal sign-in page.
4. Monitor the event cards and chart for unique sign-ins, total scans, today sign-ins, last-24-hour sign-ins, and scan-to-unique conversion.

## Status And QR Rules

- `draft`: Event exists but should not be used for public attendance yet.
- `active`: QR links can resolve and authenticated users can be recorded.
- `ended`: QR generation and revocation controls are disabled in the sales UI; attendance recording should no longer be used.
- `archived`: Event is retained for reporting, but QR actions and attendance collection are disabled.
- Generating a new QR revokes the previous active QR for that event.
- Revoking a QR makes that scanned link invalid immediately.
- Expired, revoked, invalid, ended, or archived event QR links must not record attendance.

## Counting Rules

- A user is counted once per event in `uniqueSignIns`.
- Repeated scans by the same user increment `scanCount` and update the last-seen metadata without increasing the unique attendee count.
- Public QR links use opaque tokens. The database stores token hashes, not raw QR secrets.
- The public web route must not put the raw QR token in logs, toast text, analytics labels, or TanStack query keys.

## Sign-In Redirect

Unauthenticated scanners must use the existing sign-in page:

`https://stg-qlegal.quanbyit.com/login?intent=signin`

The event route is preserved in the `redirect` query parameter, for example:

`https://stg-qlegal.quanbyit.com/login?intent=signin&redirect=%2Fevent%2F<token>`

After login, the user returns to `/event/<token>` and the app records the sign-in using the authenticated session.

## Rollback Notes

- To stop new collection for one event, revoke the active QR or move the event to `ended`/`archived`.
- To stop the feature globally during an incident, remove sales access to `/sales/events` at the web routing layer and disable the `salesEvent` API routes.
- Existing sign-in rows can remain for audit/reporting. Do not delete event sign-ins unless a privacy or compliance request requires it.
