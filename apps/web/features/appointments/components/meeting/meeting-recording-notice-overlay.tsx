"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

/**
 * Shown to principals/guests when the notary confirms session recording.
 * Dismisses when the notary finishes starting the recorder or stops recording.
 */
export function MeetingRecordingNoticeOverlay({
	sessionRoomId,
	isEnp,
}: {
	sessionRoomId: string
	isEnp: boolean
}) {
	const [open, setOpen] = React.useState(false)

	React.useEffect(() => {
		if (isEnp) return undefined
		const off = subscribeQlegalEvent("session:recording-notice", payload => {
			if (payload.sessionRoomId !== sessionRoomId) return
			if (payload.status === "started") {
				setOpen(true)
			}
			if (payload.status === "acknowledged" || payload.status === "stopped") {
				setOpen(false)
			}
		})
		return () => off()
	}, [isEnp, sessionRoomId])

	if (isEnp || !open) {
		return null
	}

	return (
		<Dialog open onOpenChange={() => undefined}>
			<DialogContent
				className="z-[250] max-w-sm"
				onPointerDownOutside={e => e.preventDefault()}
				onEscapeKeyDown={e => e.preventDefault()}
			>
				<DialogHeader>
					<DialogTitle className="text-center text-sm font-semibold">
						The Session is being recorded
					</DialogTitle>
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
