"use client"

import * as React from "react"

import type { VerifyLocationResult } from "@repo/contracts"

import { useGeolocation } from "@/core/hooks/use-geolocation"
import {
	isTrustedServerIpForWebrtc,
	useWebrtcLeakDetection,
} from "@/core/hooks/use-webrtc-leak-detection"
import {
	useQuickVpnCheck,
	useUploadLocationVerification,
} from "@/features/sessions/api/location-verification.hooks"
import { classifyVerifyLocationResult } from "@/features/sessions/lib/location-verdict"
import {
	buildLobbyGeolocationOptions,
	locationStatusFromGeoErrorCode,
} from "@/features/sessions/lib/progressive-geolocation"
import { shouldBlockOnWebrtcMismatch } from "@/features/sessions/lib/vpn-block-ui"
import { env } from "@/env"

export const UPLOAD_LOCATION_GPS_TIMEOUT_MS = 25_000

export type UploadLocationPhase =
	| "idle"
	| "network"
	| "locating"
	| "verifying"
	| "confirming"
	| "verified"
	| "outside_ph"
	| "vpn"
	| "permission_denied"
	| "unavailable"
	| "timeout"
	| "error"

export interface UseUploadLocationPipelineOptions {
	/** The pipeline runs only while active. Turning it off aborts the run and ignores late results. */
	active: boolean
	/** Defaults to `NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED`, the same switch as the lobby. */
	vpnDetectionEnabled?: boolean
	timeoutMs?: number
}

export interface UploadLocationPipeline {
	phase: UploadLocationPhase
	/** The browser has no Geolocation API (or an in-app browser blocked it). */
	isUnsupportedGeolocation: boolean
	/** Permission denied: true once the browser's own enable control has also failed. */
	recoveryFailed: boolean
	vpnLaneEnabled: boolean
	retry: () => void
	acceptBrowserLocation: (position: GeolocationPosition) => void
	markRecoveryFailed: () => void
}

/**
 * The lobby's four-gate location pipeline, without liveness, appointment or role:
 *   1. Quick VPN check (only when the VPN lane is enabled).
 *   2. Browser geolocation (`watchPosition`, 25 s by default).
 *   3. Server `verifyUploadLocation` (reverse geocode + PH-only decision, writes the upload record).
 *      The verdict is read by `classifyVerifyLocationResult`, shared with the lobby.
 *   4. WebRTC cross-check (only when the VPN lane is enabled).
 *
 * Every run carries a run id: a result that arrives after a retry, a close or an unmount is
 * ignored, so a late success can never open the upload dialog.
 */
export function useUploadLocationPipeline({
	active,
	vpnDetectionEnabled = env.NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED === "true",
	timeoutMs = UPLOAD_LOCATION_GPS_TIMEOUT_MS,
}: UseUploadLocationPipelineOptions): UploadLocationPipeline {
	const verifyUpload = useUploadLocationVerification()
	const { vpnCheckResult, browserPublicIp, performVpnCheck, resetVpnCheck } = useQuickVpnCheck()

	const [phase, setPhase] = React.useState<UploadLocationPhase>("idle")
	const [cycle, setCycle] = React.useState(0)
	const [overridePosition, setOverridePosition] = React.useState<GeolocationPosition | null>(null)
	const [recoveryFailed, setRecoveryFailed] = React.useState(false)
	const [unsupported, setUnsupported] = React.useState(false)
	const [expectedIp, setExpectedIp] = React.useState<string | null>(null)
	const [verifyResult, setVerifyResult] = React.useState<VerifyLocationResult | null>(null)

	const runIdRef = React.useRef(0)
	const vpnCheckedRunRef = React.useRef(-1)
	const submittedRunRef = React.useRef(-1)
	const handledGeoErrorRef = React.useRef<GeolocationPositionError | null>(null)

	const beginRun = React.useCallback(() => {
		runIdRef.current += 1
		vpnCheckedRunRef.current = -1
		submittedRunRef.current = -1
		handledGeoErrorRef.current = null
		resetVpnCheck()
		setOverridePosition(null)
		setRecoveryFailed(false)
		setUnsupported(false)
		setExpectedIp(null)
		setVerifyResult(null)
		setCycle(value => value + 1)
		setPhase(vpnDetectionEnabled ? "network" : "locating")
	}, [resetVpnCheck, vpnDetectionEnabled])

	// Start a run when activated, abort when deactivated.
	React.useEffect(() => {
		if (!active) {
			runIdRef.current += 1
			setPhase("idle")
			return
		}
		beginRun()
		return () => {
			runIdRef.current += 1
		}
		// beginRun is stable for a given vpn setting; only `active` should (re)start a run.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [active])

	// 1. Quick VPN pre-check, once per run.
	React.useEffect(() => {
		if (!active || phase !== "network") return
		if (vpnCheckedRunRef.current === runIdRef.current) return
		vpnCheckedRunRef.current = runIdRef.current
		void performVpnCheck()
	}, [active, performVpnCheck, phase])

	React.useEffect(() => {
		if (!active || phase !== "network" || !vpnCheckResult) return
		if (vpnCheckResult.checked && vpnCheckResult.isVpn) {
			setPhase("vpn")
			return
		}
		setPhase("locating")
	}, [active, phase, vpnCheckResult])

	// 2. Browser geolocation. Stays enabled until the position has been submitted and judged.
	const geoEnabled =
		active && (phase === "locating" || phase === "verifying" || phase === "confirming")
	const geolocationOptions = React.useMemo(
		() =>
			buildLobbyGeolocationOptions({
				targetAccuracyMeters: env.NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M,
				timeoutMs,
				cycle,
			}),
		[cycle, timeoutMs]
	)
	const {
		position,
		bestPosition,
		error: geoError,
		isTimedOut,
	} = useGeolocation(geolocationOptions, geoEnabled)
	const activePosition = position ?? overridePosition

	React.useEffect(() => {
		if (!active || phase !== "locating" || overridePosition) return
		if (!geoError || handledGeoErrorRef.current === geoError) return
		handledGeoErrorRef.current = geoError
		if (bestPosition && !isTimedOut) return
		if (geoError.code === 0) setUnsupported(true)
		const status = locationStatusFromGeoErrorCode(geoError.code)
		setPhase(geoError.code === 0 ? "unavailable" : status)
	}, [active, bestPosition, geoError, isTimedOut, overridePosition, phase])

	React.useEffect(() => {
		if (!active || phase !== "locating") return
		if (!isTimedOut || activePosition) return
		setPhase("timeout")
	}, [active, activePosition, isTimedOut, phase])

	// 3. Server decision.
	React.useEffect(() => {
		if (!active || phase !== "locating" || !activePosition) return
		if (submittedRunRef.current === runIdRef.current) return
		submittedRunRef.current = runIdRef.current
		const run = runIdRef.current
		setPhase("verifying")

		verifyUpload.mutate(
			{
				latitude: activePosition.coords.latitude,
				longitude: activePosition.coords.longitude,
				accuracyMeters: activePosition.coords.accuracy,
				browserPublicIp: browserPublicIp ?? undefined,
			},
			{
				onSuccess: result => {
					if (run !== runIdRef.current) return
					setVerifyResult(result)
					setExpectedIp(result.clientIp ?? null)
					// The server already refused this upload for a VPN or proxy. Say so, whatever the web
					// VPN flag is, instead of the generic error. (Upload gate only: the flag still
					// controls the pre-check, the WebRTC cross-check and the other VPN signals.)
					const outcome =
						!result.allowed && result.reason === "vpn_detected"
							? "vpn"
							: classifyVerifyLocationResult(result, { vpnDetectionEnabled })
					if (outcome === "vpn") setPhase("vpn")
					else if (outcome === "allowed_needs_network_cross_check") setPhase("confirming")
					else if (outcome === "allowed") setPhase("verified")
					else if (outcome === "outside_philippines") setPhase("outside_ph")
					else setPhase("error")
				},
				onError: () => {
					if (run !== runIdRef.current) return
					setPhase("error")
				},
			}
		)
		// `verifyUpload.mutate` is stable; the position and run id are what trigger a submit.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [active, activePosition, browserPublicIp, phase, vpnDetectionEnabled])

	// 4. WebRTC cross-check (VPN lane only).
	const webrtcLeak = useWebrtcLeakDetection(phase === "confirming" ? expectedIp : null)
	React.useEffect(() => {
		if (!active || phase !== "confirming" || webrtcLeak.isLoading) return
		if (
			isTrustedServerIpForWebrtc(expectedIp) &&
			webrtcLeak.isLeaking &&
			shouldBlockOnWebrtcMismatch(verifyResult)
		) {
			setPhase("vpn")
			return
		}
		setPhase("verified")
	}, [active, expectedIp, phase, verifyResult, webrtcLeak.isLeaking, webrtcLeak.isLoading])

	const retry = React.useCallback(() => {
		if (!active) return
		beginRun()
	}, [active, beginRun])

	const acceptBrowserLocation = React.useCallback(
		(next: GeolocationPosition) => {
			if (!active) return
			runIdRef.current += 1
			submittedRunRef.current = -1
			handledGeoErrorRef.current = null
			setOverridePosition(next)
			setRecoveryFailed(false)
			setUnsupported(false)
			setVerifyResult(null)
			setCycle(value => value + 1)
			setPhase("locating")
		},
		[active]
	)

	const markRecoveryFailed = React.useCallback(() => setRecoveryFailed(true), [])

	return {
		phase,
		isUnsupportedGeolocation: unsupported,
		recoveryFailed,
		vpnLaneEnabled: vpnDetectionEnabled,
		retry,
		acceptBrowserLocation,
		markRecoveryFailed,
	}
}
