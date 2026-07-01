"use client"

import * as React from "react"
import { CameraVideoFreeIcons, Loading03Icon, Logout01FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useLocalParticipant } from "@livekit/components-react"
import type { VideoCaptureOptions } from "livekit-client"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"

const VIDEO_CONSTRAINTS: MediaTrackConstraints = {
	width: { ideal: 1280 },
	height: { ideal: 720 },
	facingMode: "user",
}

const LIVEKIT_VIDEO_OPTIONS: VideoCaptureOptions = {
	facingMode: "user",
	resolution: {
		width: 1280,
		height: 720,
		frameRate: 30,
	},
}

function stopMediaStream(stream: MediaStream | null) {
	stream?.getTracks().forEach(track => track.stop())
}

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
	return "Could not open your camera. Check browser permissions and try again."
}

export function MeetingCameraGate({
	className,
	enabled = true,
	verified,
	onVerifiedChange,
}: {
	className?: string
	enabled?: boolean
	verified: boolean
	onVerifiedChange: (verified: boolean) => void
}) {
	const videoRef = React.useRef<HTMLVideoElement | null>(null)
	const [stream, setStream] = React.useState<MediaStream | null>(null)
	const [isRequesting, setIsRequesting] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)

	React.useEffect(() => {
		return () => stopMediaStream(stream)
	}, [stream])

	React.useEffect(() => {
		if (!videoRef.current) return
		videoRef.current.srcObject = stream
	}, [stream])

	React.useEffect(() => {
		if (!stream) return undefined
		const tracks = stream.getVideoTracks()
		const handleEnded = () => {
			setStream(null)
			onVerifiedChange(false)
		}
		tracks.forEach(track => track.addEventListener("ended", handleEnded))
		return () => {
			tracks.forEach(track => track.removeEventListener("ended", handleEnded))
		}
	}, [onVerifiedChange, stream])

	React.useEffect(() => {
		if (enabled) return
		stopMediaStream(stream)
		setStream(null)
		setError(null)
		onVerifiedChange(false)
		// Keep this effect tied to enabled transitions only; stream cleanup is handled above.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [enabled])

	async function openCamera() {
		if (!enabled || isRequesting) return
		if (!navigator.mediaDevices?.getUserMedia) {
			setError("This browser does not support camera access.")
			onVerifiedChange(false)
			return
		}
		setIsRequesting(true)
		setError(null)
		try {
			const nextStream = await navigator.mediaDevices.getUserMedia({
				audio: false,
				video: VIDEO_CONSTRAINTS,
			})
			stopMediaStream(stream)
			setStream(nextStream)
			onVerifiedChange(true)
		} catch (e) {
			stopMediaStream(stream)
			setStream(null)
			onVerifiedChange(false)
			setError(cameraErrorMessage(e))
		} finally {
			setIsRequesting(false)
		}
	}

	return (
		<Card
			className={cn(
				enabled && verified
					? "border-emerald-500/30 bg-emerald-500/5"
					: enabled
						? "bg-background"
						: "bg-muted/30",
				className
			)}
		>
			<CardHeader className="space-y-2">
				<div className="flex items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle className="text-base">Camera check</CardTitle>
						<CardDescription>
							Open your camera before entering the live notarization session.
						</CardDescription>
					</div>
					<span
						className={cn(
							"inline-flex shrink-0 items-center rounded-full border px-2 py-1 text-xs font-medium",
							verified
								? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
								: "text-muted-foreground bg-background"
						)}
					>
						{verified ? "Complete" : "Required"}
					</span>
				</div>
			</CardHeader>
			<CardContent className="space-y-3">
				<div className="bg-muted relative aspect-video overflow-hidden rounded-lg border">
					{stream ? (
						<video
							ref={videoRef}
							autoPlay
							muted
							playsInline
							className="size-full object-cover"
							aria-label="Camera preview"
						/>
					) : (
						<div className="text-muted-foreground flex size-full flex-col items-center justify-center gap-2 text-xs">
							<HugeiconsIcon icon={CameraVideoFreeIcons} className="size-7" strokeWidth={1.8} />
							<span>
								{enabled ? "Camera preview will appear here" : "Complete prior checks first"}
							</span>
						</div>
					)}
				</div>

				{error ? <p className="text-destructive text-sm">{error}</p> : null}

				<Button
					type="button"
					variant={verified ? "secondary" : "default"}
					disabled={!enabled || isRequesting}
					onClick={() => void openCamera()}
					className="w-full gap-2"
				>
					<HugeiconsIcon
						icon={isRequesting ? Loading03Icon : CameraVideoFreeIcons}
						className={cn("size-4", isRequesting && "animate-spin")}
						strokeWidth={2}
					/>
					{isRequesting ? "Opening camera…" : verified ? "Camera is on" : "Open camera"}
				</Button>
			</CardContent>
		</Card>
	)
}

export function MeetingCameraRequiredDialog({ onLeave }: { onLeave: () => void }) {
	const { isCameraEnabled, localParticipant, lastCameraError } = useLocalParticipant()
	const [isOpening, setIsOpening] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (isCameraEnabled) setError(null)
	}, [isCameraEnabled])

	async function openCamera() {
		if (isOpening) return
		setIsOpening(true)
		setError(null)
		try {
			await localParticipant.setCameraEnabled(true, LIVEKIT_VIDEO_OPTIONS)
		} catch (e) {
			setError(cameraErrorMessage(e))
		} finally {
			setIsOpening(false)
		}
	}

	if (isCameraEnabled) return null

	return (
		<Dialog open onOpenChange={() => {}}>
			<DialogContent className="sm:max-w-md" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>Camera required</DialogTitle>
					<DialogDescription>
						You must keep your camera on to participate in this notarization session.
					</DialogDescription>
				</DialogHeader>
				<div className="bg-muted/40 rounded-lg border p-3 text-sm leading-relaxed">
					Open your camera or leave the meeting.
				</div>
				{error || lastCameraError ? (
					<p className="text-destructive text-sm">{error ?? cameraErrorMessage(lastCameraError)}</p>
				) : null}
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onLeave} className="gap-2">
						<HugeiconsIcon icon={Logout01FreeIcons} className="size-4" strokeWidth={2} />
						Leave meeting
					</Button>
					<Button
						type="button"
						disabled={isOpening}
						onClick={() => void openCamera()}
						className="gap-2"
					>
						<HugeiconsIcon
							icon={isOpening ? Loading03Icon : CameraVideoFreeIcons}
							className={cn("size-4", isOpening && "animate-spin")}
							strokeWidth={2}
						/>
						{isOpening ? "Opening camera…" : "Open camera"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
