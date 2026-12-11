"use client"

import * as React from "react"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { LocationVerificationModal } from "@/features/document-review/components/location-verification-modal"
import {
	UploadDocumentDialog,
	type UploadDocumentDialogProps,
} from "@/features/document-review/components/upload-document-dialog"
import {
	useUploadLocationGate,
	type UploadLocationGateView,
} from "@/features/document-review/hooks/use-upload-location-gate"

export type GatedUploadDocumentDialogProps = UploadDocumentDialogProps & {
	/** Runs when the upload dialog actually opens: after the gate passes, or at once when no gate applies. */
	onDialogOpened?: () => void
	/**
	 * Alternate page content. It mounts at once, without a location check: the check runs last,
	 * when the form calls `ensureLocationVerified` on submit (resolves false if the user closes it).
	 */
	renderUpload?: (
		reverify: () => void,
		ensureLocationVerified: () => Promise<boolean>
	) => React.ReactNode
}

/**
 * Drop-in for `UploadDocumentDialog` on the client entries. Notarization and consultation both
 * run the Philippines location check first. Consultation soft-allows outside PH (overseas Qredit
 * rate). Guests are not gated.
 *
 * `open` means "the user asked to upload". The dialog is not mounted open until the gate passes,
 * so the form and file input do not exist around the gate.
 */
export function GatedUploadDocumentDialog(props: GatedUploadDocumentDialogProps) {
	if (props.guestMode) {
		const { onDialogOpened, ...rest } = props
		return <UngatedUploadDocumentDialog {...rest} onDialogOpened={onDialogOpened} />
	}
	return <AuthenticatedGatedUploadDocumentDialog {...props} />
}

function UngatedUploadDocumentDialog({ onDialogOpened, ...props }: GatedUploadDocumentDialogProps) {
	useDialogOpened(props.open, onDialogOpened)
	return <UploadDocumentDialog {...props} />
}

function useDialogOpened(opened: boolean, callback: (() => void) | undefined) {
	const callbackRef = React.useRef(callback)
	React.useEffect(() => {
		callbackRef.current = callback
	}, [callback])
	React.useEffect(() => {
		if (opened) callbackRef.current?.()
	}, [opened])
}

const WAITING_FOR_PROFILE_VIEW: UploadLocationGateView = {
	kind: "verifying",
	stage: "locating",
	slow: false,
	vpnLane: false,
	reverify: false,
}

function AuthenticatedGatedUploadDocumentDialog({
	onDialogOpened,
	renderUpload,
	...props
}: GatedUploadDocumentDialogProps) {
	const { open, onOpenChange, lockConsultationRen = false, lockedPurpose } = props
	const profileQ = useAuthProfileMeQuery()
	const userId = profileQ.data?.id
	// A failed profile read must not leave the user stuck; verification still works without a cache key.
	const profileReady = Boolean(userId) || profileQ.isError
	const isConsultation = lockConsultationRen || lockedPurpose === "consultation"
	const requiresGate = true
	const gate = useUploadLocationGate({
		userId,
		softAllowOutsidePh: isConsultation,
	})
	const [reverifying, setReverifying] = React.useState(false)

	const { start, cancel, verifiedEpoch } = gate

	// The parent's `open` is the request to upload. Start (or drop) the gate with it.
	React.useEffect(() => {
		if (!open) {
			cancel()
			setReverifying(false)
			return
		}
		// Wait for the profile so the verification is cached under the right user and a cache
		// hit is seen. A cold load or an `upload=1` deep link opens before the profile arrives.
		// Page content defers the check to submit (see `ensureLocationVerified`).
		if (requiresGate && profileReady && !renderUpload) start()
		// `start` changes when the user id loads. A late id must not restart a running gate.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, requiresGate, profileReady])

	// A passed re-check ends the stale-verification state.
	React.useEffect(() => {
		if (verifiedEpoch > 0) setReverifying(false)
	}, [verifiedEpoch])

	const dialogOpen = open && (gate.verified || reverifying)
	useDialogOpened(dialogOpen, onDialogOpened)

	// Submit-time check for page content: settles when the gate passes or the user closes it.
	const pendingVerifyRef = React.useRef<((verified: boolean) => void) | null>(null)
	const settlePendingVerify = (verified: boolean) => {
		const resolve = pendingVerifyRef.current
		pendingVerifyRef.current = null
		resolve?.(verified)
	}
	React.useEffect(() => {
		if (verifiedEpoch > 0) settlePendingVerify(true)
	}, [verifiedEpoch])
	React.useEffect(() => () => settlePendingVerify(false), [])
	const ensureLocationVerified = React.useCallback((): Promise<boolean> => {
		settlePendingVerify(false)
		if (start()) return Promise.resolve(true)
		return new Promise<boolean>(resolve => {
			pendingVerifyRef.current = resolve
		})
	}, [start])

	const handleLocationVerificationRequired = React.useCallback(() => {
		setReverifying(true)
		gate.reverify()
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [gate.reverify])

	const handleGateClose = () => {
		cancel()
		settlePendingVerify(false)
		// Closing the first check leaves the page as it was. Closing a re-check keeps the form.
		if (!reverifying && !renderUpload) onOpenChange(false)
	}

	// The profile is still loading, so the check has not started: show the labeled verifying state
	// right away instead of a blank screen for the request.
	const waitingForProfile = open && requiresGate && !profileReady && !renderUpload
	const modal = (
		<LocationVerificationModal
			open={gate.modalOpen || waitingForProfile}
			view={waitingForProfile ? WAITING_FOR_PROFILE_VIEW : gate.view}
			purpose={isConsultation ? "consultation" : "notarization"}
			onRetry={gate.retry}
			onClose={handleGateClose}
			onEnableLocation={gate.acceptBrowserLocation}
			onEnableLocationDenied={gate.markRecoveryFailed}
			onContinueOutsidePh={isConsultation ? gate.continueOutsidePh : undefined}
		/>
	)

	return (
		<>
			{renderUpload ? (
				open ? (
					renderUpload(handleLocationVerificationRequired, ensureLocationVerified)
				) : null
			) : (
				<UploadDocumentDialog
					{...props}
					open={dialogOpen}
					onLocationVerificationRequired={handleLocationVerificationRequired}
					nestedDialogs={reverifying ? modal : null}
				/>
			)}
			{reverifying && !renderUpload ? null : modal}
		</>
	)
}
