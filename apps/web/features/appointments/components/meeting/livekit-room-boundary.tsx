"use client"

import * as React from "react"
import { ConnectionStateToast, LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react"

import "@livekit/components-styles"

/**
 * Names rethrown by livekit-client 2.18.9 capture (`createLocalTracks` /
 * `createLocalScreenTracks` / `setTrackEnabled`) and listed by
 * `MediaDeviceFailure.getFailure`, plus `OverconstrainedError` from getUserMedia.
 * `room.connect()` rejects with `ConnectionError`, so these names are not signal failures.
 * `AbortError` and `SecurityError` are omitted: getUserMedia can throw them, and a
 * connection attempt can too. Those stay joined only when `MediaDevicesError` just fired.
 */
const MEDIA_CAPTURE_ERROR_NAMES = new Set([
	"NotAllowedError",
	"PermissionDeniedError",
	"NotFoundError",
	"DevicesNotFoundError",
	"NotReadableError",
	"TrackStartError",
	"OverconstrainedError",
	"DeviceUnsupportedError",
	"TrackInvalidError",
])

const MEDIA_CAPTURE_ERRORS_NEEDING_PROVENANCE = new Set(["AbortError", "SecurityError"])

function shouldRetainJoinedRoom(error: Error, mediaCaptureProvenance: boolean): boolean {
	if (MEDIA_CAPTURE_ERROR_NAMES.has(error.name)) return true
	return mediaCaptureProvenance && MEDIA_CAPTURE_ERRORS_NEEDING_PROVENANCE.has(error.name)
}

export function LiveKitRoomBoundary({
	children,
	className,
	onConnected,
	onDisconnected,
	onError,
	serverUrl,
	token,
	/** When false, join without publishing camera (user can enable from the control bar). */
	video = true,
	connect = true,
}: {
	children: React.ReactNode
	className?: string
	onConnected?: () => void
	onDisconnected?: () => void
	onError?: (error: Error) => void
	serverUrl: string
	token: string
	video?: boolean
	connect?: boolean
}) {
	const mediaCaptureProvenanceRef = React.useRef(false)
	const mediaCaptureTokenRef = React.useRef(0)
	const mediaCaptureTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

	React.useEffect(() => {
		return () => {
			if (mediaCaptureTimerRef.current !== null) {
				clearTimeout(mediaCaptureTimerRef.current)
			}
		}
	}, [])

	const noteMediaCaptureFailure = React.useCallback(() => {
		mediaCaptureProvenanceRef.current = true
		const token = ++mediaCaptureTokenRef.current
		if (mediaCaptureTimerRef.current !== null) {
			clearTimeout(mediaCaptureTimerRef.current)
		}
		// Promise rejection reaches onError as a microtask. Drop unused provenance on the
		// following macrotask so a later connection AbortError/SecurityError still clears.
		mediaCaptureTimerRef.current = setTimeout(() => {
			if (mediaCaptureTokenRef.current === token) {
				mediaCaptureProvenanceRef.current = false
			}
			mediaCaptureTimerRef.current = null
		}, 0)
	}, [])

	const handleError = React.useCallback(
		(error: Error) => {
			const mediaCaptureProvenance = mediaCaptureProvenanceRef.current
			mediaCaptureProvenanceRef.current = false
			if (shouldRetainJoinedRoom(error, mediaCaptureProvenance)) return
			onError?.(error)
		},
		[onError]
	)

	return (
		<LiveKitRoom
			serverUrl={serverUrl}
			token={token}
			connect={connect}
			audio
			video={video}
			onConnected={onConnected}
			onDisconnected={onDisconnected}
			onMediaDeviceFailure={noteMediaCaptureFailure}
			onError={handleError}
			className={className}
		>
			<ConnectionStateToast />
			<RoomAudioRenderer />
			{children}
		</LiveKitRoom>
	)
}
