"use client"

import * as React from "react"
import {
	Cancel01Icon,
	CheckmarkCircle02FreeIcons,
	Clock01FreeIcons,
	Loading01FreeIcons,
	MapPinFreeIcons,
	ShieldFreeIcons,
	Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	LocationDebugInfo,
	LocationVerificationDetails,
	UserRole,
	VerifyLocationResult,
} from "@repo/contracts"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { useGeolocation } from "@/core/hooks/use-geolocation"
import {
	isTrustedServerIpForWebrtc,
	useWebrtcLeakDetection,
} from "@/core/hooks/use-webrtc-leak-detection"
import { cn } from "@/core/lib/utils"
import {
	useLobbyLocationStatusQuery,
	useLocationVerification,
	useQuickVpnCheck,
} from "@/features/sessions/api/location-verification.hooks"
import { BrowserLocationEnable } from "@/features/sessions/components/browser-permission-controls"
import { LobbyCheckRow } from "@/features/sessions/components/lobby-check-row"
import { LocationErrorDialog } from "@/features/sessions/components/dialogs/location-error-dialog"
import { VpnDetectedDialog } from "@/features/sessions/components/dialogs/vpn-detected-dialog"
import {
	buildLobbyGeolocationOptions,
	locationStatusFromGeoErrorCode,
} from "@/features/sessions/lib/progressive-geolocation"
import { classifyVerifyLocationResult } from "@/features/sessions/lib/location-verdict"
import {
	confirmedVpnGpsFailureResult,
	GPS_FIRST_NETWORK_NOTICE,
	isQuickVpnCheckPassed,
	shouldBlockOnWebrtcMismatch,
	shouldHardBlockConfirmedVpnGpsFailure,
	vpnInfoFromCheckResult,
} from "@/features/sessions/lib/vpn-block-ui"
import { env } from "@/env"

type LobbyUserRole = UserRole | "guest_signer" | "none"

type LocationStatus =
	| "awaiting_liveness"
	| "checking_vpn"
	| "checking_location"
	| "verifying"
	| "verified"
	| "vpn_detected"
	| "error"
	| "permission_denied"
	| "unavailable"
	| "timeout"

export interface VerifiedLobbyLocation {
	latitude: number
	longitude: number
	accuracyMeters?: number
}

interface LobbyLocationBlockerProps {
	appointmentId: string
	role: LobbyUserRole
	/** When false, VPN/GPS are not requested (liveness must complete first). */
	livenessVerified: boolean
	/**
	 * When false, the location check stays idle even though liveness is complete.
	 * The IEN gate holds it until the acknowledgment box is checked.
	 * Defaults to `livenessVerified`.
	 */
	pipelineEnabled?: boolean
	onVerifiedChange: (verified: boolean) => void
	onVerifiedLocationChange?: (location: VerifiedLobbyLocation | null) => void
	className?: string
	/** Denser card for bento / side-by-side gates. */
	compact?: boolean
	/** When false, copy omits the liveness prerequisite (e.g. ENA hearing lobby). Default true. */
	requiresPriorLiveness?: boolean
	/**
	 * Skip VPN/proxy/WebRTC blocking (e.g. consultation lobbies).
	 * GPS + PH country verification still run. Default false.
	 */
	skipVpnCheck?: boolean
	title?: string
	compactDescription?: string
	description?: string
	awaitingLivenessMessage?: string
	permissionPromptMessage?: string
	geolocationTimeoutMs?: number
	/**
	 * `steps`: a flat heading with Network check and GPS rows (IEN mobile gate). Same pipeline,
	 * dialogs and recovery controls as the card.
	 * `row`: one line of the compact lobby checks card. Same pipeline, copy, dialogs and controls.
	 */
	variant?: "card" | "steps" | "row"
}

interface VpnInfo {
	isp?: string
	org?: string
	country?: string
}

function vpnInfoFromVerifyResult(result: VerifyLocationResult): VpnInfo | null {
	if (result.vpnDetails) {
		return {
			isp: result.vpnDetails.provider,
			org: result.vpnDetails.organisation,
			country: result.vpnDetails.country,
		}
	}
	if (result.ipApiDetails) {
		return {
			isp: result.ipApiDetails.isp ?? undefined,
			org: result.ipApiDetails.org ?? undefined,
			country: result.ipApiDetails.countryCode ?? undefined,
		}
	}
	return null
}

function resetPipelineState(skipVpn: boolean) {
	return {
		locationStatus: (skipVpn ? "checking_location" : "checking_vpn") as LocationStatus,
		verificationResult: null as VerifyLocationResult | null,
		vpnInfo: null as VpnInfo | null,
		expectedIp: null as string | null,
		isClientValidationPending: false,
		hasAttemptedVerification: false,
	}
}

/**
 * 4-gate lobby location pipeline (mirrors quanby-legal):
 *   1. Quick VPN check (`session.locationVerification.checkVpn`) before any prompt.
 *   2. Geolocation via the browser's Geolocation API; the best available fix is accepted.
 *   3. Server `verifyLocation` (OSM Nominatim reverse-geocode + PH-only country check;
 *      optional Google Geocoding fallback when configured).
 *   4. WebRTC ICE candidate scan vs server-reported public IP.
 *
 * The pipeline runs only after `livenessVerified` is true so a HyperVerge redirect
 * does not race with an early GPS prompt.
 */
export function LobbyLocationBlocker({
	appointmentId,
	role,
	livenessVerified,
	pipelineEnabled,
	onVerifiedChange,
	onVerifiedLocationChange,
	className,
	compact = false,
	requiresPriorLiveness = true,
	skipVpnCheck = false,
	title = "Confirm your location",
	compactDescription,
	description,
	awaitingLivenessMessage = "Complete identity liveness above first. Location access will be requested after that step succeeds.",
	permissionPromptMessage = "Your browser may show a permission prompt — please allow location access.",
	geolocationTimeoutMs = 45_000,
	variant = "card",
}: LobbyLocationBlockerProps) {
	const { verifyLocation } = useLocationVerification()
	const {
		vpnCheckResult,
		browserPublicIp,
		isChecking: isVpnChecking,
		performVpnCheck,
		resetVpnCheck,
	} = useQuickVpnCheck(appointmentId)

	const [locationStatus, setLocationStatus] = React.useState<LocationStatus>("awaiting_liveness")
	const [verificationResult, setVerificationResult] = React.useState<VerifyLocationResult | null>(
		null
	)
	const [vpnInfo, setVpnInfo] = React.useState<VpnInfo | null>(null)
	const [expectedIp, setExpectedIp] = React.useState<string | null>(null)
	const [isClientValidationPending, setIsClientValidationPending] = React.useState(false)
	const [hasAttemptedVerification, setHasAttemptedVerification] = React.useState(false)
	const [isRetryingLocation, setIsRetryingLocation] = React.useState(false)
	const [isRetryingVpn, setIsRetryingVpn] = React.useState(false)
	const [manualRecheckRequested, setManualRecheckRequested] = React.useState(false)
	const [reusedFromToday, setReusedFromToday] = React.useState(false)
	/** Bumped on manual retry so the geolocation effect remounts even when stage resets to 0. */
	const [geoCycle, setGeoCycle] = React.useState(0)
	const [overridePosition, setOverridePosition] = React.useState<GeolocationPosition | null>(null)
	/** The denied modal waits until the browser's own enable control has also failed. */
	const [locationRecoveryFailed, setLocationRecoveryFailed] = React.useState(false)
	const quickVpnCheckedForAppointmentId = React.useRef<string | null>(null)
	const livenessWasVerifiedRef = React.useRef(false)
	const handledGeoErrorRef = React.useRef<GeolocationPositionError | null>(null)

	const pipelineActive = pipelineEnabled ?? livenessVerified
	const lobbyStatusQ = useLobbyLocationStatusQuery(appointmentId, {
		enabled: pipelineActive && livenessVerified && !manualRecheckRequested,
	})
	const serverVerified = !manualRecheckRequested && lobbyStatusQ.data?.verified === true
	const awaitingServerStatus =
		pipelineActive && livenessVerified && !manualRecheckRequested && lobbyStatusQ.isPending

	const webrtcLeak = useWebrtcLeakDetection(expectedIp)
	const isDebug = env.NEXT_PUBLIC_LOCATION_VERIFICATION_DEBUG === "true"
	const vpnDetectionEnabled =
		!skipVpnCheck && env.NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED === "true"
	const maxGpsAccuracyMeters = env.NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M

	const geolocationOptions = React.useMemo(
		() =>
			buildLobbyGeolocationOptions({
				targetAccuracyMeters: maxGpsAccuracyMeters,
				timeoutMs: geolocationTimeoutMs,
				cycle: geoCycle,
			}),
		[geoCycle, geolocationTimeoutMs, maxGpsAccuracyMeters]
	)

	const quickVpnPassed = !vpnDetectionEnabled || isQuickVpnCheckPassed(vpnCheckResult)

	const {
		position,
		bestPosition,
		error: geoError,
		isLoading: isGeoLoading,
		isTimedOut,
	} = useGeolocation(
		geolocationOptions,
		quickVpnPassed && pipelineActive && !serverVerified && !awaitingServerStatus
	)
	const activePosition = position ?? overridePosition

	const acceptBrowserLocation = React.useCallback(
		(next: GeolocationPosition) => {
			handledGeoErrorRef.current = geoError
			setOverridePosition(next)
			setLocationRecoveryFailed(false)
			setHasAttemptedVerification(false)
			setVerificationResult(null)
			setLocationStatus("checking_location")
			setGeoCycle(cycle => cycle + 1)
		},
		[geoError]
	)

	React.useEffect(() => {
		const verified = pipelineActive && livenessVerified && locationStatus === "verified"
		onVerifiedChange(verified)
		onVerifiedLocationChange?.(
			verified && activePosition
				? {
						latitude: activePosition.coords.latitude,
						longitude: activePosition.coords.longitude,
						accuracyMeters: activePosition.coords.accuracy,
					}
				: null
		)
	}, [
		activePosition,
		livenessVerified,
		locationStatus,
		onVerifiedChange,
		onVerifiedLocationChange,
		pipelineActive,
	])

	// Start a fresh location pipeline once liveness completes (including after HyperVerge redirect).
	React.useEffect(() => {
		if (!pipelineActive) {
			if (!livenessVerified) {
				livenessWasVerifiedRef.current = false
				setLocationStatus("awaiting_liveness")
			}
			return
		}

		if (livenessWasVerifiedRef.current) return
		livenessWasVerifiedRef.current = true

		const reset = resetPipelineState(!vpnDetectionEnabled)
		setLocationStatus(reset.locationStatus)
		setVerificationResult(reset.verificationResult)
		setVpnInfo(reset.vpnInfo)
		setExpectedIp(reset.expectedIp)
		setIsClientValidationPending(reset.isClientValidationPending)
		setHasAttemptedVerification(reset.hasAttemptedVerification)
		setGeoCycle(0)
		setOverridePosition(null)
		setLocationRecoveryFailed(false)
		handledGeoErrorRef.current = null
		quickVpnCheckedForAppointmentId.current = null
	}, [livenessVerified, pipelineActive, vpnDetectionEnabled])

	// Reuse an existing server pass (this appointment or today's earlier Philippines check).
	React.useEffect(() => {
		if (!pipelineActive || !livenessVerified || !serverVerified) return
		setLocationStatus("verified")
		setVerificationResult(
			lobbyStatusQ.data?.result ?? {
				allowed: true,
				reason: "in_philippines",
				details: { isInPhilippines: true, countryCode: "PH" },
			}
		)
		setReusedFromToday(Boolean(lobbyStatusQ.data?.reusedFromToday))
		setHasAttemptedVerification(true)
	}, [livenessVerified, lobbyStatusQ.data, pipelineActive, serverVerified])

	// Step 1: quick VPN pre-check (no geolocation prompt yet). Skipped for consultation.
	React.useEffect(() => {
		if (!pipelineActive || !vpnDetectionEnabled || serverVerified || awaitingServerStatus) return
		if (quickVpnCheckedForAppointmentId.current === appointmentId) return
		quickVpnCheckedForAppointmentId.current = appointmentId
		void performVpnCheck()
	}, [appointmentId, awaitingServerStatus, performVpnCheck, pipelineActive, serverVerified, vpnDetectionEnabled])

	// VPN result handler — block on positive detection, otherwise enable geolocation.
	React.useEffect(() => {
		if (!pipelineActive || !vpnDetectionEnabled || !vpnCheckResult) return

		if (isDebug) {
			// eslint-disable-next-line no-console
			console.log("[Location Verification Debug] Quick VPN result", vpnCheckResult)
		}

		if (!isQuickVpnCheckPassed(vpnCheckResult)) {
			setLocationStatus("vpn_detected")
			setVpnInfo(vpnInfoFromCheckResult(vpnCheckResult))
			setHasAttemptedVerification(true)
			return
		}

		setLocationStatus(prev => (prev === "checking_vpn" ? "checking_location" : prev))
	}, [vpnCheckResult, isDebug, pipelineActive, vpnDetectionEnabled])

	// Step 2 error handler — silent progressive retry for unavailable/timeout before dialog.
	React.useEffect(() => {
		if (!pipelineActive || overridePosition) return
		if (!geoError || hasAttemptedVerification) return
		if (handledGeoErrorRef.current === geoError) return
		handledGeoErrorRef.current = geoError

		// eslint-disable-next-line no-console
		if (isDebug) {
			console.log("[Location Verification Debug] Geolocation error", {
				code: geoError.code,
				message: geoError.message,
				geoCycle,
			})
		}

		if (bestPosition && !isTimedOut) return

		if (vpnCheckResult && shouldHardBlockConfirmedVpnGpsFailure(vpnCheckResult)) {
			setVpnInfo(vpnInfoFromCheckResult(vpnCheckResult))
			setVerificationResult(confirmedVpnGpsFailureResult())
			setLocationStatus("vpn_detected")
			setHasAttemptedVerification(true)
			return
		}

		const status = locationStatusFromGeoErrorCode(geoError.code)
		setLocationStatus(status)
		if (status === "error") {
			setVerificationResult({
				allowed: false,
				reason: "geolocation_error",
				debugInfo: {
					errorCode: `GEOLOCATION_ERROR_${geoError.code}`,
					errorMessage: geoError.message || "Unknown geolocation error",
					userMessage:
						"Your device reported a geolocation error. Please check browser compatibility and location settings.",
					suggestedAction:
						"Try a supported browser, enable location services, and retry verification.",
					timestamp: new Date().toISOString(),
				},
			})
		}
		setHasAttemptedVerification(true)
	}, [
		bestPosition,
		geoError,
		hasAttemptedVerification,
		isDebug,
		isTimedOut,
		overridePosition,
		pipelineActive,
		vpnCheckResult,
	])

	React.useEffect(() => {
		if (!pipelineActive) return
		if (!isTimedOut || hasAttemptedVerification) return
		if (locationStatus !== "checking_location" || bestPosition) return

		if (vpnCheckResult && shouldHardBlockConfirmedVpnGpsFailure(vpnCheckResult)) {
			setVpnInfo(vpnInfoFromCheckResult(vpnCheckResult))
			setVerificationResult(confirmedVpnGpsFailureResult())
			setLocationStatus("vpn_detected")
			setHasAttemptedVerification(true)
			return
		}

		setLocationStatus("timeout")
		setVerificationResult({
			allowed: false,
			reason: "timeout",
			debugInfo: {
				errorCode: "GPS_ACQUISITION_TIMEOUT",
				errorMessage: "No GPS fix arrived before the acquisition timeout",
				userMessage: "We could not obtain your location from the device.",
				suggestedAction: "Enable location services and retry.",
				timestamp: new Date().toISOString(),
			},
		})
		setHasAttemptedVerification(true)
	}, [
		bestPosition,
		hasAttemptedVerification,
		isTimedOut,
		locationStatus,
		pipelineActive,
		vpnCheckResult,
	])

	// Step 3: server reverse-geocode + PH-only decision (only after VPN pre-check passed).
	React.useEffect(() => {
		if (!pipelineActive) return
		if (locationStatus === "vpn_detected") return
		if (locationStatus !== "checking_location") return
		if (!activePosition || hasAttemptedVerification) return

		const accuracy = activePosition.coords.accuracy

		setHasAttemptedVerification(true)
		setLocationStatus("verifying")

		if (isDebug) {
			// eslint-disable-next-line no-console
			console.log("[Location Verification Debug] Submitting verification", {
				latitude: activePosition.coords.latitude,
				longitude: activePosition.coords.longitude,
				accuracyMeters: accuracy,
				appointmentId,
			})
		}

		verifyLocation.mutate(
			{
				latitude: activePosition.coords.latitude,
				longitude: activePosition.coords.longitude,
				accuracyMeters: accuracy,
				appointmentId,
				browserPublicIp: browserPublicIp ?? undefined,
			},
			{
				onSuccess: result => {
					setExpectedIp(result.clientIp ?? null)

					const outcome = classifyVerifyLocationResult(result, { vpnDetectionEnabled })
					if (outcome === "vpn") {
						setLocationStatus("vpn_detected")
						const info = vpnInfoFromCheckResult(result) ?? vpnInfoFromVerifyResult(result)
						if (info) setVpnInfo(info)
					} else if (outcome === "allowed_needs_network_cross_check") {
						setIsClientValidationPending(true)
						setLocationStatus("checking_location")
					} else if (outcome === "allowed") {
						setLocationStatus("verified")
					} else {
						// outside_philippines and every other refusal use the lobby's error dialog,
						// which picks its copy from the result's reason.
						setLocationStatus("error")
					}
					setVerificationResult(result)
				},
				onError: error => {
					// eslint-disable-next-line no-console
					if (isDebug) console.log("[Location Verification Debug] Mutation error", error)
					setLocationStatus("error")
					setVerificationResult({
						allowed: false,
						reason: "server_error",
						debugInfo: {
							errorCode: "LOCATION_VERIFICATION_MUTATION_ERROR",
							errorMessage: error instanceof Error ? error.message : String(error),
							userMessage: "We could not reach the location verification service.",
							suggestedAction: "Please check your connection and retry.",
							timestamp: new Date().toISOString(),
						},
					})
				},
			}
		)
	}, [
		activePosition,
		hasAttemptedVerification,
		appointmentId,
		isDebug,
		isTimedOut,
		maxGpsAccuracyMeters,
		verifyLocation,
		pipelineActive,
		locationStatus,
		browserPublicIp,
		vpnDetectionEnabled,
	])

	// Step 4: WebRTC vs server IP. gps_first never hard-blocks here; strict still can.
	React.useEffect(() => {
		if (!pipelineActive || !isClientValidationPending || webrtcLeak.isLoading) return

		if (!vpnDetectionEnabled) {
			setLocationStatus("verified")
			setIsClientValidationPending(false)
			return
		}

		const serverIpTrusted = isTrustedServerIpForWebrtc(expectedIp)

		if (serverIpTrusted && webrtcLeak.isLeaking) {
			const shouldBlock = shouldBlockOnWebrtcMismatch(
				verificationResult,
				vpnCheckResult?.gateMode ?? verificationResult?.gateMode
			)
			if (isDebug) {
				// eslint-disable-next-line no-console
				console.warn("[Location Verification Debug] WebRTC IP mismatch", {
					expectedIp,
					leakedIps: webrtcLeak.leakedIps,
					action: shouldBlock ? "blocked" : "allowed_warning",
					backendReason: verificationResult?.reason,
					backendCountry: verificationResult?.details?.countryCode,
					networkCountry: verificationResult?.ipApiDetails?.countryCode,
					ipApiProxy: verificationResult?.ipApiDetails?.isProxy,
				})
			}
			if (shouldBlock) {
				setLocationStatus("vpn_detected")
				setVpnInfo({
					org: "WebRTC mismatch",
					isp: webrtcLeak.leakedIps[0],
					country: verificationResult?.details?.countryCode,
				})
			} else {
				setLocationStatus("verified")
			}
		} else {
			setLocationStatus("verified")
		}

		setIsClientValidationPending(false)
	}, [
		pipelineActive,
		isClientValidationPending,
		expectedIp,
		verificationResult,
		verificationResult?.details?.countryCode,
		webrtcLeak.isLeaking,
		webrtcLeak.isLoading,
		webrtcLeak.leakedIps,
		isDebug,
		vpnDetectionEnabled,
		vpnCheckResult?.gateMode,
	])

	const retryVpnCheck = React.useCallback(async () => {
		if (isRetryingVpn) return
		if (!vpnDetectionEnabled) {
			setLocationStatus("checking_location")
			setHasAttemptedVerification(false)
			return
		}
		setIsRetryingVpn(true)
		setHasAttemptedVerification(false)
		setVerificationResult(null)
		setVpnInfo(null)
		setExpectedIp(null)
		setIsClientValidationPending(false)
		setLocationStatus("checking_vpn")
		resetVpnCheck()
		quickVpnCheckedForAppointmentId.current = null

		const result = await performVpnCheck()
		setIsRetryingVpn(false)

		if (!isQuickVpnCheckPassed(result)) {
			setLocationStatus("vpn_detected")
			setVpnInfo(vpnInfoFromCheckResult(result))
			setHasAttemptedVerification(true)
		} else {
			setLocationStatus("checking_location")
			setHasAttemptedVerification(false)
		}
	}, [isRetryingVpn, performVpnCheck, resetVpnCheck, vpnDetectionEnabled])

	const retryVerification = React.useCallback(() => {
		if (isRetryingLocation) return
		setManualRecheckRequested(true)
		setReusedFromToday(false)
		setIsRetryingLocation(true)
		setHasAttemptedVerification(false)
		setLocationRecoveryFailed(false)
		setOverridePosition(null)
		setLocationStatus(vpnDetectionEnabled ? "checking_vpn" : "checking_location")
		setVerificationResult(null)
		setVpnInfo(null)
		setExpectedIp(null)
		setIsClientValidationPending(false)
		handledGeoErrorRef.current = null
		setGeoCycle(cycle => cycle + 1)
		setIsRetryingLocation(false)
	}, [isRetryingLocation, vpnDetectionEnabled])

	const showVpnDialog = vpnDetectionEnabled && pipelineActive && locationStatus === "vpn_detected"
	const showLocationErrorDialog =
		pipelineActive &&
		!showVpnDialog &&
		(locationStatus === "error" ||
			(locationStatus === "permission_denied" && locationRecoveryFailed) ||
			locationStatus === "unavailable" ||
			locationStatus === "timeout")
	const errorDetails: LocationVerificationDetails | undefined = verificationResult?.details
	const errorDebug: LocationDebugInfo | undefined = verificationResult?.debugInfo
	const errorReason =
		locationStatus === "permission_denied"
			? "permission_denied"
			: locationStatus === "unavailable"
				? "unavailable"
				: locationStatus === "timeout"
					? "timeout"
					: (verificationResult?.reason ?? "location_unknown")
	const bestAccuracyMeters = bestPosition?.coords.accuracy
	const isWaitingForBetterAccuracy =
		locationStatus === "checking_location" &&
		bestAccuracyMeters !== undefined &&
		bestAccuracyMeters > maxGpsAccuracyMeters &&
		!isTimedOut
	const improvingAccuracyLabel =
		isWaitingForBetterAccuracy && bestAccuracyMeters !== undefined
			? `Accuracy improving: ${bestAccuracyMeters.toFixed(0)}m. Need ${maxGpsAccuracyMeters.toFixed(0)}m or better.`
			: null

	let statusLabel = "Waiting for liveness verification…"
	if (livenessVerified && !pipelineActive) {
		statusLabel = "Waiting for the acknowledgment…"
	} else if (livenessVerified) {
		if (locationStatus === "checking_vpn") {
			statusLabel = isVpnChecking ? "Checking network reputation…" : "Preparing location check…"
		} else if (locationStatus === "checking_location") {
			statusLabel = isGeoLoading
				? "Waiting for GPS fix…"
				: isWaitingForBetterAccuracy
					? (improvingAccuracyLabel ?? "Verifying your location…")
					: isClientValidationPending
						? "Cross-checking your network…"
						: "Verifying your location…"
		} else if (locationStatus === "verifying") {
			statusLabel = "Verifying your location…"
		} else if (locationStatus === "verified") {
			statusLabel = reusedFromToday
				? "Location verified earlier today — reused for this session"
				: "Location Verified"
		} else if (locationStatus === "vpn_detected") {
			statusLabel =
				verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_OUTSIDE_COUNTRY"
					? "Your device is outside the Philippines"
					: verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_GPS_UNAVAILABLE"
						? "We couldn't confirm your device location"
						: "We couldn't match your network to your location"
		} else if (locationStatus === "permission_denied") {
			statusLabel = locationRecoveryFailed ? "Location permission denied" : "Location is turned off"
		}
	}

	const statusIcon =
		locationStatus === "verified"
			? CheckmarkCircle02FreeIcons
			: locationStatus === "vpn_detected"
				? ShieldFreeIcons
				: locationStatus === "verifying" || locationStatus === "checking_location"
					? Loading01FreeIcons
					: locationStatus === "checking_vpn"
						? Clock01FreeIcons
						: MapPinFreeIcons

	const iconClass =
		locationStatus === "verified"
			? "text-emerald-600"
			: locationStatus === "vpn_detected"
				? "text-red-600"
				: locationStatus === "verifying" || locationStatus === "checking_location"
					? "text-muted-foreground animate-spin motion-reduce:animate-none"
					: "text-muted-foreground"

	const dialogs = (
		<>
			<VpnDetectedDialog
				open={showVpnDialog}
				appointmentId={appointmentId}
				verificationResult={verificationResult}
				ipInfo={vpnInfo}
				onRetry={() => void retryVpnCheck()}
				isRetrying={isRetryingVpn || isVpnChecking}
			/>
			<LocationErrorDialog
				open={showLocationErrorDialog}
				errorReason={errorReason}
				userRole={role}
				details={errorDetails}
				debugInfo={errorDebug}
				onRetry={retryVerification}
				isRetrying={isRetryingLocation}
			/>
		</>
	)

	if (variant === "steps") {
		const active = livenessVerified && pipelineActive
		const networkStep: LocationStepState = !active
			? { state: "wait" }
			: locationStatus === "checking_vpn"
				? { state: "spin", status: "Checking…" }
				: locationStatus === "vpn_detected"
					? { state: "failed", status: "Blocked" }
					: { state: "done", status: "Passed" }
		const gpsStep: LocationStepState =
			!active || locationStatus === "checking_vpn" || locationStatus === "vpn_detected"
				? { state: "wait" }
				: locationStatus === "verified"
					? { state: "done", status: "Verified" }
					: locationStatus === "checking_location" || locationStatus === "verifying"
						? { state: "spin", status: "Verifying…" }
						: locationStatus === "permission_denied"
							? { state: "failed", status: "Location off" }
							: locationStatus === "error" ||
								  locationStatus === "unavailable" ||
								  locationStatus === "timeout"
								? { state: "failed", status: "Failed" }
								: { state: "wait" }
		const note = !active
			? null
			: locationStatus === "vpn_detected"
				? verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_OUTSIDE_COUNTRY"
					? "A device location outside the Philippines can't join this meeting."
					: verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_GPS_UNAVAILABLE"
						? "Allow location access and turn off any VPN or private relay, then try again."
						: 'Turn off any VPN or private relay, then tap "Try again". If you aren\'t using one, use the report option.'
				: vpnCheckResult?.decision === "warn" && locationStatus !== "verified"
					? (vpnCheckResult.warning ?? GPS_FIRST_NETWORK_NOTICE)
					: improvingAccuracyLabel
		return (
			<>
				<section
					aria-label={title}
					data-testid="lobby-location-steps"
					data-state={active ? locationStatus : "idle"}
					className={cn("min-w-0", !active && "opacity-50", className)}
				>
					<h2 className="mb-2 text-[15px] leading-snug font-bold tracking-tight">{title}</h2>
					<ul className="flex flex-col">
						<LocationStepRow label="Network check" step={networkStep} />
						<LocationStepRow label="GPS in the Philippines" step={gpsStep} />
					</ul>
					{active && locationStatus === "permission_denied" && !locationRecoveryFailed ? (
						<div className="pt-3">
							<BrowserLocationEnable
								onPosition={acceptBrowserLocation}
								onDenied={() => setLocationRecoveryFailed(true)}
							/>
						</div>
					) : null}
					{note ? (
						<p className="text-muted-foreground pt-2 text-xs leading-snug" role="status">
							{note}
						</p>
					) : null}
				</section>
				{dialogs}
			</>
		)
	}

	if (variant === "row") {
		const active = livenessVerified && pipelineActive
		const failed =
			locationStatus === "vpn_detected" ||
			locationStatus === "error" ||
			locationStatus === "permission_denied" ||
			locationStatus === "unavailable" ||
			locationStatus === "timeout"
		const rowState = !active
			? "wait"
			: locationStatus === "verified"
				? "done"
				: failed
					? "failed"
					: "spin"
		const showPreciseLocation = locationStatus === "permission_denied" && !locationRecoveryFailed
		// Same messages as the card. Only the pre-liveness hint moves behind the chevron.
		const note = !livenessVerified
			? null
			: !pipelineActive
				? "Check the acknowledgment to start the location check."
				: locationStatus === "vpn_detected"
					? verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_OUTSIDE_COUNTRY"
						? "A device location outside the Philippines can't join this meeting."
						: verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_GPS_UNAVAILABLE"
							? "Allow location access and turn off any VPN or private relay, then try again."
							: 'Turn off any VPN or private relay, then tap "Try again". If you aren\'t using one, use the report option.'
					: vpnCheckResult?.decision === "warn" && locationStatus !== "verified"
						? (vpnCheckResult.warning ?? GPS_FIRST_NETWORK_NOTICE)
						: showPreciseLocation
							? null
							: locationStatus !== "verified"
								? permissionPromptMessage
								: null
		return (
			<>
				<LobbyCheckRow
					testId="lobby-location-row"
					className={className}
					state={rowState}
					title={title}
					status={
						<span
							className={cn(
								rowState === "done" && "font-semibold text-emerald-700",
								rowState === "failed" && "text-destructive font-semibold"
							)}
						>
							{statusLabel}
						</span>
					}
					autoExpand={active && failed}
					details={
						<div className="space-y-1.5">
							<p className="text-muted-foreground text-xs leading-snug">
								{description ??
									(skipVpnCheck
										? requiresPriorLiveness
											? "After identity liveness is complete, we request GPS and verify you are in the Philippines."
											: "We request GPS and verify you are in the Philippines."
										: requiresPriorLiveness
											? "After identity liveness is complete, we look at your network and then confirm your device is in the Philippines."
											: "We look at your network and then confirm your device is in the Philippines.")}
							</p>
							{!livenessVerified ? (
								<p className="text-muted-foreground text-xs leading-snug">
									{awaitingLivenessMessage}
								</p>
							) : null}
							{showPreciseLocation ? (
								<div className="pt-1.5">
									<BrowserLocationEnable
										onPosition={acceptBrowserLocation}
										onDenied={() => setLocationRecoveryFailed(true)}
										touchSize
										fallbackClassName="h-11 w-full rounded-xl px-4 text-[15px] font-semibold"
									/>
								</div>
							) : null}
						</div>
					}
				>
					{note ? (
						<p
							className="text-muted-foreground mr-2 ml-[34px] pb-1 text-xs leading-snug"
							role="status"
						>
							{note}
						</p>
					) : null}
				</LobbyCheckRow>
				{dialogs}
			</>
		)
	}

	return (
		<>
			<div className={cn("flex h-full min-h-0 flex-col", className)}>
				<Card className="flex h-full flex-col overflow-visible shadow-xs">
					<CardHeader className={compact ? "gap-1 px-3 py-3 pb-2" : undefined}>
						<CardTitle className={compact ? "text-sm" : "text-base"}>{title}</CardTitle>
						<CardDescription className={compact ? "text-xs leading-snug" : undefined}>
							{compact
								? (compactDescription ??
									(skipVpnCheck
										? requiresPriorLiveness
											? "After liveness, we verify GPS in the Philippines."
											: "We verify GPS in the Philippines."
										: requiresPriorLiveness
											? "After liveness, we check the network, then verify GPS in the Philippines."
											: "We check the network, then verify GPS in the Philippines."))
								: (description ??
									(skipVpnCheck
										? requiresPriorLiveness
											? "After identity liveness is complete, we request GPS and verify you are in the Philippines."
											: "We request GPS and verify you are in the Philippines."
										: requiresPriorLiveness
											? "After identity liveness is complete, we look at your network and then confirm your device is in the Philippines."
											: "We look at your network and then confirm your device is in the Philippines."))}
						</CardDescription>
					</CardHeader>
					<CardContent className={cn(compact ? "mt-auto px-3 pt-0 pb-3" : undefined)}>
						<div className="flex items-start gap-3">
							<HugeiconsIcon
								icon={statusIcon}
								className={`mt-0.5 size-5 shrink-0 ${iconClass}`}
								strokeWidth={2}
							/>
							<div className="min-w-0 flex-1 space-y-1">
								<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
									<p className={cn("font-medium", compact ? "text-xs sm:text-sm" : "text-sm")}>
										{statusLabel}
									</p>
									{locationStatus === "permission_denied" && !locationRecoveryFailed ? (
										<BrowserLocationEnable
											onPosition={acceptBrowserLocation}
											onDenied={() => setLocationRecoveryFailed(true)}
										/>
									) : null}
								</div>
								{!livenessVerified ? (
									<p className="text-muted-foreground text-xs">{awaitingLivenessMessage}</p>
								) : !pipelineActive ? (
									<p className="text-muted-foreground text-xs">
										Check the acknowledgment to start the location check.
									</p>
								) : locationStatus === "vpn_detected" ? (
									<p className="text-muted-foreground text-xs">
										{verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_OUTSIDE_COUNTRY"
											? "A device location outside the Philippines can't join this meeting."
											: verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_GPS_UNAVAILABLE"
												? "Allow location access and turn off any VPN or private relay, then try again."
												: 'Turn off any VPN or private relay, then tap "Try again". If you aren\'t using one, use the report option.'}
									</p>
								) : vpnCheckResult?.decision === "warn" && locationStatus !== "verified" ? (
									<p className="text-muted-foreground text-xs">
										{vpnCheckResult.warning ?? GPS_FIRST_NETWORK_NOTICE}
									</p>
								) : locationStatus === "permission_denied" &&
								  !locationRecoveryFailed ? null : locationStatus !== "verified" ? (
									<p className="text-muted-foreground text-xs">{permissionPromptMessage}</p>
								) : null}
							</div>
						</div>
					</CardContent>
				</Card>
			</div>

			{dialogs}
		</>
	)
}

type LocationStepState = {
	state: "wait" | "spin" | "done" | "failed"
	status?: string
}

/** One flat row of the `steps` variant: status icon, label and a short state on the right. */
function LocationStepRow({ label, step }: { label: string; step: LocationStepState }) {
	return (
		<li
			data-testid="lobby-location-step"
			data-state={step.state}
			className="flex min-h-12 items-center gap-3 border-t text-[14.5px] font-semibold last:border-b"
		>
			<span
				aria-hidden
				className={cn(
					"flex size-6 shrink-0 items-center justify-center rounded-full",
					step.state === "done" && "bg-emerald-500 text-white",
					step.state === "failed" && "bg-destructive text-white",
					step.state === "spin" &&
						"border-primary/20 border-t-primary animate-spin border-[2.5px] motion-reduce:animate-none",
					step.state === "wait" && "border-foreground/20 border-2"
				)}
			>
				{step.state === "done" ? (
					<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.6} className="size-3.5" />
				) : step.state === "failed" ? (
					<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2.6} className="size-3.5" />
				) : null}
			</span>
			<span className="min-w-0 flex-1">{label}</span>
			{step.status ? (
				<span className="text-muted-foreground shrink-0 text-[12.5px] font-semibold">
					{step.status}
				</span>
			) : null}
		</li>
	)
}
