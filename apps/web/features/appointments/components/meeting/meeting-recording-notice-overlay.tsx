"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

/**
 * Shown to principals/guests when the notary opens the record consent flow or is actively recording.
 * Dismisses when the notary cancels recording or stops the capture.
 */
export function MeetingRecordingNoticeOverlay({
	sessionRoomId,
	isEnp,
}: {
	sessionRoomId: string
	isEnp: boolean
}) {
	const [open, setOpen] = React.useState(false)
	const toastShownRef = React.useRef(false)

	React.useEffect(() => {
		if (isEnp) return undefined
		const off = subscribeQlegalEvent("session:recording-notice", payload => {
			if (payload.sessionRoomId !== sessionRoomId) return
			if (payload.status === "started" || payload.status === "acknowledged") {
				setOpen(true)
				if (!toastShownRef.current) {
					toastShownRef.current = true
					toast.info("This meeting session is being recorded.", {
						duration: 10_000,
					})
				}
			}
			if (payload.status === "stopped") {
				setOpen(false)
				toastShownRef.current = false
			}
		})
		return () => off()
	}, [isEnp, sessionRoomId])

	if (isEnp || !open) {
		return null
	}

	return (
		<Dialog open disablePointerDismissal>
			<DialogContent className="z-[250] max-w-sm" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle className="text-center text-sm font-semibold">
						This meeting session is being recorded
					</DialogTitle>
					<DialogDescription className="text-center text-xs leading-relaxed">
						The notary has started or is preparing to record this session. By staying in the
						meeting, you acknowledge that the session may be recorded for the notarial record.
						Look for the red &quot;Recording&quot; timer in the header while capture is active.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter className="sm:justify-center">
					<Button type="button" size="sm" className="text-xs" onClick={() => setOpen(false)}>
						OK
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
