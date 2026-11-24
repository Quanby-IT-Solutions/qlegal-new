"use client"

import * as React from "react"
import { ConnectionStateToast, LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react"

import "@livekit/components-styles"

/**
 * Names that livekit-client 2.18.9 only surfaces from getUserMedia
 * (`MediaDeviceFailure.getFailure` and the getUserMedia shim). `room.connect()`
 * rejects with `ConnectionError`, not these names.
 */
const MEDIA_CAPTURE_ERROR_NAMES = new Set([
	"PermissionDeniedError",
	"NotFoundError",
	"DevicesNotFoundError",
	"NotReadableError",
	"TrackStartError",
	"OverconstrainedError",
])

/**
 * Same strings are also thrown outside capture, with no `MediaDevicesError`:
 * `NotAllowedError` from `element.play()`, `TrackInvalidError` from `addTrack`
 * (duplicate client id) and `publishTrack` (unsupported kind), and
 * `DeviceUnsupportedError` from end-to-end encryption setup. Retain them only
 * when `setTrackEnabled` just emitted `MediaDevicesError`.
 */
const MEDIA_CAPTURE_ERRORS_NEEDING_PROVENANCE = new Set([
	"NotAllowedError",
	"AbortError",
	"SecurityError",
	"TrackInvalidError",
	"DeviceUnsupportedError",
])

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
	/**
	 * `useLiveKitRoom` re-runs `room.connect()` whenever the `token` prop changes.
	 * Silent app-held JWT refresh must not tear down a live call, so pin the first
	 * connect token until the room intentionally disconnects.
	 */
	const [pinnedConnectToken, setPinnedConnectToken] = React.useState<string | null>(null)
	if (!connect && pinnedConnectToken !== null) {
		setPinnedConnectToken(null)
	} else if (connect && token && pinnedConnectToken === null) {
		setPinnedConnectToken(token)
	}
	const roomToken = (connect ? pinnedConnectToken : null) ?? token

	React.useEffect(() => {
		return () => {
			if (mediaCaptureTimerRef.current !== null) {
				clearTimeout(mediaCaptureTimerRef.current)
			}
		}
	}, [])

	const noteMediaCaptureFailure = React.useCallback(() => {
		mediaCaptureProvenanceRef.current = true
		const captureToken = ++mediaCaptureTokenRef.current
		if (mediaCaptureTimerRef.current !== null) {
			clearTimeout(mediaCaptureTimerRef.current)
		}
		// Promise rejection reaches onError as a microtask. Drop unused provenance on the
		// following macrotask so a later connection AbortError/SecurityError still clears.
		mediaCaptureTimerRef.current = setTimeout(() => {
			if (mediaCaptureTokenRef.current === captureToken) {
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
			token={roomToken}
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
