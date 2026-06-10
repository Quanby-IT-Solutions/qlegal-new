# F01 — Recording notice modal overlay (parity with appointments)

## Problem

Commission hearing meeting shows a weak, in-stage floating banner
(`commission-hearing-recording-notice.tsx`) for recording. The appointments room shows a proper
**modal dialog** with the RA 10173 (Data Privacy Act) privacy notice and **"Join anyway" /
"Leave meeting"** buttons. User wants the hearing notice to look exactly like the appointments one.

## Reference (copy the look/behaviour from)

`apps/web/features/appointments/components/meeting/meeting-recording-notice-overlay.tsx`
— modal with title "This meeting is being recorded", privacy/data-sharing block citing
**Republic Act No. 10173, the Data Privacy Act of 2012** + Supreme Court / Electronic Notarization
Data Sharing Guidelines, footer buttons **Join anyway** (closes) and **Leave meeting**
(closes + `onLeave()`).

Wiring reference: `appointment-meeting-content.tsx:915` renders `<MeetingRecordingNoticeOverlay ... onLeave={onLeave} />`.

## Key difference vs appointments

Appointments triggers the modal from a per-participant socket event
(`session:recording-notice`). Commission hearings record **automatically** (server egress on
`openSession`). So drive the modal from hearing state instead of a manual recording action:

- Show when the hearing is actively recording on entry: `status === "in_session"`
  (equivalently `hearing.recordingActive`).
- Re-show if `commission-hearing:recording` fires and flips recording to active while seated
  (admin opened the session after the user was already on the page).
- Show once per "recording active" episode (use a ref so refetches don't reopen it after the
  user dismissed it).

## Files

- **Create:** `apps/web/features/commission-hearing/components/commission-hearing-recording-notice-overlay.tsx`
- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-meeting-content.tsx`
- **Delete:** `apps/web/features/commission-hearing/components/commission-hearing-recording-notice.tsx`
  (the in-stage banner it replaces) and its import/usage at `commission-hearing-meeting-content.tsx:214`.

## Implementation

### 1. New overlay component

Mirror the appointments overlay markup/copy verbatim for the dialog body + the RA 10173 block +
the two buttons. Props/trigger adapted for hearings:

```tsx
"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"

export function CommissionHearingRecordingNoticeOverlay({
	isRecording,
	onLeave,
}: {
	isRecording: boolean
	onLeave: () => void
}) {
	const [open, setOpen] = React.useState(false)
	const shownRef = React.useRef(false)

	React.useEffect(() => {
		if (isRecording && !shownRef.current) {
			shownRef.current = true
			setOpen(true)
		}
		if (!isRecording) shownRef.current = false // reset for next recording episode
	}, [isRecording])

	if (!open) return null

	return (
		<Dialog open disablePointerDismissal>
			<DialogContent className="z-[250] max-w-sm" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle className="text-center text-sm font-semibold">
						This hearing is being recorded
					</DialogTitle>
					<DialogDescription className="text-center text-xs leading-relaxed">
						Server-side recording is active for the commission hearing record. By staying in the
						meeting, you acknowledge that audio, video, and screen sharing may be captured. Look for
						the red &quot;Recording&quot; badge in the header while capture is active.
					</DialogDescription>
				</DialogHeader>
				<div className="bg-muted/45 border-border/80 space-y-1 rounded-md border px-3 py-2.5">
					<p className="text-foreground text-xs font-medium">Privacy and data sharing notice</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						All parties&apos; personal information will be collected and processed in accordance with
						Republic Act No. 10173, the Data Privacy Act of 2012, and shared with the Supreme Court in
						accordance with the Electronic Notarization Data Sharing Guidelines.
					</p>
				</div>
				<DialogFooter className="flex-col gap-2 sm:flex-col">
					<Button type="button" size="sm" className="w-full text-xs" onClick={() => setOpen(false)}>
						Join anyway
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="w-full text-xs"
						onClick={() => {
							setOpen(false)
							onLeave()
						}}
					>
						Leave meeting
					</Button>
				</DialogFooter>
			</Dialog.Content /* keep as DialogContent */>
		</Dialog>
	)
}
```

> Note: use `</DialogContent>` to close — the pseudo-close above is just a reminder. Match the
> appointments file's exact tag usage.

### 2. Wire into meeting content

In `commission-hearing-meeting-content.tsx`:

- Remove `import { CommissionHearingRecordingNotice }` and its `<CommissionHearingRecordingNotice ... />`
  usage inside the video stage div (line ~214).
- Add the overlay near the end of the returned tree (sibling of the invite dialog), driven by hearing state:

```tsx
import { CommissionHearingRecordingNoticeOverlay } from "./commission-hearing-recording-notice-overlay"

const isRecording = Boolean(hearing?.recordingActive) || hearing?.status === "in_session"

// ...at the bottom of the JSX, alongside the invite dialog:
<CommissionHearingRecordingNoticeOverlay isRecording={isRecording} onLeave={leaveMeeting} />
```

The existing header "Recording" `Badge` (line ~166-168) stays — appointments also keeps a header badge.

## Acceptance criteria

- [ ] Entering an `in_session` hearing meeting shows a modal dialog (not the old floating banner)
      with the RA 10173 privacy/data-sharing text and **Join anyway** + **Leave meeting** buttons.
- [ ] "Join anyway" closes the modal and stays in the room; does not reopen on background refetches.
- [ ] "Leave meeting" closes the modal and routes out via the existing `leaveMeeting()`.
- [ ] Old `commission-hearing-recording-notice.tsx` deleted; no dangling imports.
- [ ] Header "Recording" badge still visible during recording.
- [ ] `pnpm lint && pnpm typecheck` clean.
