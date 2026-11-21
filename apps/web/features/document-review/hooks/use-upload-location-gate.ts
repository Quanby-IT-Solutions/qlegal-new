"use client"

import * as React from "react"

import {
	useUploadLocationPipeline,
	type UploadLocationPhase,
} from "@/features/document-review/hooks/use-upload-location-pipeline"
import {
	clearUploadLocationVerification,
	hasFreshUploadLocationVerification,
	markUploadLocationVerified,
} from "@/features/document-review/lib/upload-location-cache"

export const UPLOAD_LOCATION_SUCCESS_HOLD_MS = 900
export const UPLOAD_LOCATION_SLOW_HINT_MS = 10_000

export type UploadLocationGateView =
	| {
			kind: "verifying"
			stage: "network" | "locating" | "confirming"
			slow: boolean
			vpnLane: boolean
			reverify: boolean
	  }
	| { kind: "success"; outsidePh?: boolean }
	| { kind: "outside_ph"; softContinue?: boolean }
	| { kind: "vpn" }
	| { kind: "permission_denied"; step: "enable" | "help" }
	| { kind: "unavailable"; unsupported: boolean }
	| { kind: "timeout" }
	| { kind: "error" }

type GateStatus = "idle" | "running" | "success" | "verified"

export interface UseUploadLocationGateOptions {
	/** Signed-in user id. The success cache is keyed by it; without it nothing is cached. */
	userId: string | null | undefined
	holdMs?: number
	slowHintMs?: number
	/**
	 * Consultation: outside the Philippines is allowed (soft continue) and cached as
	 * `isInPhilippines: false` for overseas Qredit pricing. Notarization keeps the hard block.
	 */
	softAllowOutsidePh?: boolean
}

export interface UploadLocationGate {
	/** The modal is on screen (verifying, a blocked state, or the success hold). */
	modalOpen: boolean
	view: UploadLocationGateView
	/** The user has passed the gate (or a fresh cache hit stood in for it). */
	verified: boolean
	/** Bumps every time `verified` becomes true, even when it was already true. */
	verifiedEpoch: number
	/**
	 * Begin a decision. Returns true when a fresh cache hit means no modal is needed.
	 * Idempotent while the modal is open.
	 */
	start: () => boolean
	/** The server said the record is missing or stale: clear the cache and verify again. */
	reverify: () => void
	/** Close from X or Escape: abort the run and ignore any late result. */
	cancel: () => void
	retry: () => void
	/** Consultation soft continue when outside the Philippines. */
	continueOutsidePh: () => void
	acceptBrowserLocation: (position: GeolocationPosition) => void
	markRecoveryFailed: () => void
}

function viewFor(
	phase: UploadLocationPhase,
	status: GateStatus,
	slow: boolean,
	vpnLane: boolean,
	reverify: boolean,
	recoveryFailed: boolean,
	unsupported: boolean,
	softAllowOutsidePh: boolean,
	successOutsidePh: boolean
): UploadLocationGateView {
	if (status === "success") return { kind: "success", outsidePh: successOutsidePh || undefined }
	switch (phase) {
		case "outside_ph":
			return { kind: "outside_ph", softContinue: softAllowOutsidePh || undefined }
		case "vpn":
			return { kind: "vpn" }
		case "permission_denied":
			return { kind: "permission_denied", step: recoveryFailed ? "help" : "enable" }
		case "unavailable":
			return { kind: "unavailable", unsupported }
		case "timeout":
			return { kind: "timeout" }
		case "error":
			return { kind: "error" }
		case "network":
			return { kind: "verifying", stage: "network", slow: false, vpnLane, reverify }
		case "verifying":
		case "confirming":
			return { kind: "verifying", stage: "confirming", slow: false, vpnLane, reverify }
		default:
			return {
				kind: "verifying",
				stage: vpnLane && phase === "idle" ? "network" : "locating",
				slow,
				vpnLane,
				reverify,
			}
	}
}

/**
 * Decides whether an upload/booking may proceed: a fresh in-memory success skips straight
 * through, otherwise the verification modal runs the location pipeline.
 * Consultation can soft-continue outside the Philippines (overseas Qredit rate).
 */
export function useUploadLocationGate({
	userId,
	holdMs = UPLOAD_LOCATION_SUCCESS_HOLD_MS,
	slowHintMs = UPLOAD_LOCATION_SLOW_HINT_MS,
	softAllowOutsidePh = false,
}: UseUploadLocationGateOptions): UploadLocationGate {
	const [status, setStatus] = React.useState<GateStatus>("idle")
	const [epoch, setEpoch] = React.useState(0)
	const [reverify, setReverify] = React.useState(false)
	const [slow, setSlow] = React.useState(false)
	const [successOutsidePh, setSuccessOutsidePh] = React.useState(false)

	const pipeline = useUploadLocationPipeline({
		active: status === "running" || status === "success",
	})

	// A different signed-in user never inherits the previous user's gate state. The profile
	// loading late (no id yet, then an id) is initialization, not a user switch: it must not
	// wipe a run that is already in flight or the cache.
	const lastUserRef = React.useRef(userId)
	React.useEffect(() => {
		if (lastUserRef.current === userId) return
		const previous = lastUserRef.current
		lastUserRef.current = userId
		if (!previous) return
		clearUploadLocationVerification()
		setStatus("idle")
		setReverify(false)
		setSuccessOutsidePh(false)
	}, [userId])

	// Pipeline success → cache it and hold the success state so it can be read.
	React.useEffect(() => {
		if (status !== "running" || pipeline.phase !== "verified") return
		markUploadLocationVerified(userId, Date.now(), { isInPhilippines: true })
		setSuccessOutsidePh(false)
		setStatus("success")
	}, [pipeline.phase, status, userId])

	React.useEffect(() => {
		if (status !== "success") return
		const timer = setTimeout(() => {
			setStatus("verified")
			setReverify(false)
			setEpoch(value => value + 1)
		}, holdMs)
		return () => clearTimeout(timer)
	}, [holdMs, status])

	// Slow hint after a while in the locating stage.
	const locating = status === "running" && pipeline.phase === "locating"
	React.useEffect(() => {
		if (!locating) {
			setSlow(false)
			return
		}
		const timer = setTimeout(() => setSlow(true), slowHintMs)
		return () => clearTimeout(timer)
	}, [locating, slowHintMs])

	const start = React.useCallback(() => {
		if (hasFreshUploadLocationVerification(userId)) {
			setStatus("verified")
			setEpoch(value => value + 1)
			return true
		}
		setStatus(current => (current === "running" || current === "success" ? current : "running"))
		return false
	}, [userId])

	const reverifyNow = React.useCallback(() => {
		clearUploadLocationVerification(userId)
		setReverify(true)
		setSuccessOutsidePh(false)
		setStatus("running")
	}, [userId])

	const cancel = React.useCallback(() => {
		setStatus("idle")
		setReverify(false)
		setSuccessOutsidePh(false)
	}, [])

	const continueOutsidePh = React.useCallback(() => {
		if (!softAllowOutsidePh) return
		markUploadLocationVerified(userId, Date.now(), { isInPhilippines: false })
		setSuccessOutsidePh(true)
		setStatus("success")
	}, [softAllowOutsidePh, userId])

	const view = viewFor(
		pipeline.phase,
		status,
		slow,
		pipeline.vpnLaneEnabled,
		reverify,
		pipeline.recoveryFailed,
		pipeline.isUnsupportedGeolocation,
		softAllowOutsidePh,
		successOutsidePh
	)

	return {
		modalOpen: status === "running" || status === "success",
		view,
		verified: status === "verified",
		verifiedEpoch: epoch,
		start,
		reverify: reverifyNow,
		cancel,
		retry: pipeline.retry,
		continueOutsidePh,
		acceptBrowserLocation: pipeline.acceptBrowserLocation,
		markRecoveryFailed: pipeline.markRecoveryFailed,
	}
}
