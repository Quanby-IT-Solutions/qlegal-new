"use client"

import * as React from "react"
import { ComputerScreenShareIcon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useLocalParticipant } from "@livekit/components-react"
import { toast } from "sonner"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { cn } from "@/core/lib/utils"

function isUserCancel(error: unknown) {
	return (
		error instanceof DOMException &&
		(error.name === "AbortError" ||
			error.name === "NotAllowedError" ||
			error.name === "PermissionDeniedError")
	)
}

/** LiveKit screen-share gate for remote notarization when requireScreenShare is true. */
function useMeetingScreenShareGate() {
	const { isScreenShareEnabled, localParticipant } = useLocalParticipant()
	const [isStarting, setIsStarting] = React.useState(false)
	const [screenShareStarted, setScreenShareStarted] = React.useState(false)
	const startingRef = React.useRef(false)
	const screenShareActive = isScreenShareEnabled || screenShareStarted

	React.useEffect(() => {
		if (isScreenShareEnabled) {
			setScreenShareStarted(true)
			return
		}

		if (!screenShareStarted) return
		const timeout = window.setTimeout(() => setScreenShareStarted(false), 2_000)
		return () => window.clearTimeout(timeout)
	}, [isScreenShareEnabled, screenShareStarted])

	const startScreenShare = React.useCallback(async (): Promise<boolean> => {
		if (screenShareActive) return true
		if (startingRef.current) return false
		startingRef.current = true
		setIsStarting(true)
		try {
			await localParticipant.setScreenShareEnabled(true)
			setScreenShareStarted(true)
			return true
		} catch (e) {
			if (!isUserCancel(e)) {
				toast.error("Could not start screen sharing. Check browser permissions and try again.")
			}
			return false
		} finally {
			startingRef.current = false
			setIsStarting(false)
		}
	}, [localParticipant, screenShareActive])

	return {
		isScreenShareEnabled: screenShareActive,
		isStarting,
		startScreenShare,
	}
}

/** Blocks meeting controls until screen sharing starts when requireScreenShare is true (env-gated). */
export function MeetingScreenShareRequiredGuard({
	children,
	requireScreenShare = false,
}: {
	children: React.ReactNode
	requireScreenShare?: boolean
}) {
	const { isScreenShareEnabled, isStarting, startScreenShare } = useMeetingScreenShareGate()
	const [stopWarningOpen, setStopWarningOpen] = React.useState(false)

	const needsShare = requireScreenShare && !isScreenShareEnabled

	function requestScreenShareOff(event: React.SyntheticEvent<HTMLElement>) {
		if (!requireScreenShare) return
		const target = event.target
		if (!(target instanceof Element)) return
		const shareToggle = target.closest<HTMLButtonElement>('button[data-lk-source="screen_share"]')
		if (!shareToggle || !isScreenShareEnabled) return

		event.preventDefault()
		event.stopPropagation()
		setStopWarningOpen(true)
	}

	return (
		<div className="contents" onClickCapture={requestScreenShareOff}>
			{children}
			<AlertDialog open={needsShare} onOpenChange={() => undefined}>
				<AlertDialogContent size="sm">
					<AlertDialogHeader>
						<AlertDialogTitle>Share a tab to continue</AlertDialogTitle>
						<AlertDialogDescription>
							Pick this meeting tab (or the signing tab) in the browser dialog so the session can
							record plotting and signing.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter className="group-data-[size=sm]/alert-dialog-content:grid-cols-1">
						<AlertDialogAction
							type="button"
							disabled={isStarting}
							onClick={event => {
								event.preventDefault()
								void startScreenShare()
							}}
							className="gap-2"
						>
							<HugeiconsIcon
								icon={isStarting ? Loading03Icon : ComputerScreenShareIcon}
								className={cn("size-4", isStarting && "animate-spin")}
								strokeWidth={2}
							/>
							{isStarting ? "Waiting…" : "Share tab"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
			<AlertDialog open={stopWarningOpen} onOpenChange={setStopWarningOpen}>
				<AlertDialogContent size="sm">
					<AlertDialogHeader>
						<AlertDialogTitle>Keep sharing</AlertDialogTitle>
						<AlertDialogDescription>
							Screen share must stay on so signing stays in the recording.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogAction type="button" onClick={() => setStopWarningOpen(false)}>
							Got it
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}
