"use client"

import * as React from "react"
import { CameraVideoFreeIcons, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useLocalParticipant } from "@livekit/components-react"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { cn } from "@/core/lib/utils"

function cameraErrorMessage(error: unknown) {
	if (error instanceof DOMException) {
		if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
			return "Camera permission was blocked. Allow camera access in your browser settings, then try again."
		}
		if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
			return "No camera was found on this device. Connect a camera, then try again."
		}
		if (error.name === "NotReadableError" || error.name === "TrackStartError") {
			return "Your camera is already in use by another app or browser tab. Close it, then try again."
		}
	}
	return "Could not update your camera. Check browser permissions and try again."
}

export function MeetingCameraOffWarningGuard({
	children,
	requireCamera = false,
}: {
	children: React.ReactNode
	/** When true (REN / hybrid sessions), camera cannot be turned off. */
	requireCamera?: boolean
}) {
	const { isCameraEnabled, localParticipant } = useLocalParticipant()
	const [warningOpen, setWarningOpen] = React.useState(false)
	const [isTurningOff, setIsTurningOff] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const restoringRef = React.useRef(false)

	React.useEffect(() => {
		if (isCameraEnabled) {
			setWarningOpen(false)
			setError(null)
		}
	}, [isCameraEnabled])

	// Keep camera on for REN: recover if the track drops or is unpublished.
	React.useEffect(() => {
		if (!requireCamera || isCameraEnabled || restoringRef.current) return

		restoringRef.current = true
		let cancelled = false

		void localParticipant
			.setCameraEnabled(true)
			.catch(e => {
				if (cancelled) return
				setError(cameraErrorMessage(e))
				setWarningOpen(true)
			})
			.finally(() => {
				restoringRef.current = false
			})

		return () => {
			cancelled = true
		}
	}, [requireCamera, isCameraEnabled, localParticipant])

	function requestCameraOff(event: React.SyntheticEvent<HTMLElement>) {
		const target = event.target
		if (!(target instanceof Element)) return
		const cameraToggle = target.closest<HTMLButtonElement>('button[data-lk-source="camera"]')
		if (!cameraToggle || !isCameraEnabled) return

		event.preventDefault()
		event.stopPropagation()
		setError(null)
		setWarningOpen(true)
	}

	async function turnCameraOff() {
		if (requireCamera || isTurningOff) return
		setIsTurningOff(true)
		setError(null)
		try {
			await localParticipant.setCameraEnabled(false)
			setWarningOpen(false)
		} catch (e) {
			setError(cameraErrorMessage(e))
		} finally {
			setIsTurningOff(false)
		}
	}

	return (
		<div className="contents" onClickCapture={requestCameraOff}>
			{children}
			<AlertDialog open={warningOpen} onOpenChange={setWarningOpen}>
				<AlertDialogContent size="sm">
					<AlertDialogHeader>
						<AlertDialogTitle>
							{requireCamera ? "Camera required" : "Turn off camera?"}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{requireCamera
								? "Your camera must stay on for the duration of this remote notarization session."
								: "Keeping your camera on is strongly encouraged during a notarization session. Turn it off only when necessary."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					{error ? <p className="text-destructive text-sm">{error}</p> : null}
					{requireCamera ? (
						<AlertDialogFooter className="group-data-[size=sm]/alert-dialog-content:grid-cols-1">
							<AlertDialogAction
								type="button"
								className="w-full"
								onClick={() => setWarningOpen(false)}
							>
								Got it
							</AlertDialogAction>
						</AlertDialogFooter>
					) : (
						<AlertDialogFooter className="group-data-[size=sm]/alert-dialog-content:grid-cols-[auto_minmax(0,1fr)]">
							<AlertDialogCancel size="sm" disabled={isTurningOff} className="gap-2">
								<HugeiconsIcon
									icon={isTurningOff ? Loading03Icon : CameraVideoFreeIcons}
									className={cn("size-4", isTurningOff && "animate-spin")}
									strokeWidth={2}
								/>
								Cancel
							</AlertDialogCancel>
							<AlertDialogAction
								type="button"
								disabled={isTurningOff}
								onClick={() => void turnCameraOff()}
							>
								Turn off camera anyway
							</AlertDialogAction>
						</AlertDialogFooter>
					)}
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}
