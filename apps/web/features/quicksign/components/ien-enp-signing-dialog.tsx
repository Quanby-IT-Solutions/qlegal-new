"use client"

import * as React from "react"

import type { PresenceStatusResult, SigningScope } from "@repo/contracts"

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
import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { usePresenceStatusQuery } from "@/features/appointments/api/session-presence.hooks"
import { IenPresenceGate } from "@/features/appointments/components/ien-presence-gate"
import {
	QsignCeremonyDialog,
	type CeremonyBeforeSign,
	type QsignCeremonySigner,
} from "@/features/qsign-signing/components/qsign-signer-ceremony"
import { QSIGN_ASSENT_VERSION_ID, QSIGN_ASSENT_WORDING } from "@/features/qsign-signing/lib/assent"

import { enpPresenceSatisfied } from "../lib/ien-enp-signing-steps"

/** The location verification card captures the ENP's certification before this ceremony opens. */
export function ienEnpSigningSteps(): string[] {
	return [
		"Confirm your presence",
		"Tap your field: accept the signing terms",
		"Sign your field (one signature fills your other fields)",
		"Complete signature to seal",
	]
}

/**
 * IEN: the ENP's sign & seal ceremony in a full-size modal (the same ceremony the parties use).
 *
 * 1. Presence: today's liveness + location (the parties' IenPresenceGate) before anything else.
 * 2. The first field the ENP taps pins a signing-terms card to that field (a bottom sheet on
 *    phones). The certification was recorded in location verification before this ceremony opened.
 */
export function IenEnpSigningDialog({
	open,
	onOpenChange,
	scope,
	signer,
	fieldOwnerId,
	otherSignersPending,
	documentTitle,
	onPoll,
	onCompleted,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	scope: SigningScope
	signer: QsignCeremonySigner
	fieldOwnerId: string
	otherSignersPending: boolean
	documentTitle: string
	onPoll?: () => void
	onCompleted?: () => void
}) {
	const meeting = scope.kind === "meeting" ? scope : null
	const presenceQ = usePresenceStatusQuery(meeting?.appointmentId, {
		enabled: open && Boolean(meeting),
	})
	const [presencePassed, setPresencePassed] = React.useState(false)
	const [confirmExit, setConfirmExit] = React.useState(false)
	const completedRef = React.useRef(false)

	React.useEffect(() => {
		if (open) completedRef.current = false
	}, [open])

	const presence = presenceQ.data as PresenceStatusResult | undefined
	const presenceOk = !meeting || presencePassed || enpPresenceSatisfied(presence)
	// Poll while the gate is up so a capture finished on the gate flips it.
	const { refetch: refetchPresence } = presenceQ
	React.useEffect(() => {
		if (!open || presenceOk || !meeting) return
		const timer = window.setInterval(() => void refetchPresence(), 4000)
		return () => window.clearInterval(timer)
	}, [meeting, open, presenceOk, refetchPresence])

	const presenceBody = !meeting ? null : presenceQ.isPending ? (
		<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
			<Spinner />
			Checking your presence…
		</div>
	) : !presenceOk ? (
		<IenPresenceGate
			appointmentId={meeting.appointmentId}
			role="enp"
			returnPath="/ien-session"
			onGateOpen={() => {
				setPresencePassed(true)
				void refetchPresence()
			}}
			onBack={() => onOpenChange(false)}
		/>
	) : null

	const beforeSign: CeremonyBeforeSign = {
		required: true,
		includeAssent: true,
		title: "Signing terms",
		render: ({ fieldLabel, needsAssent, acceptAssent, onConfirmed, onCancel }) => (
			<EnpSigningTermsCard
				key={fieldLabel}
				fieldLabel={fieldLabel}
				needsAssent={needsAssent}
				pending={false}
				onCancel={onCancel}
				onConfirm={async () => {
					if (needsAssent) await acceptAssent()
					onConfirmed()
				}}
			/>
		),
	}

	return (
		<>
			<QsignCeremonyDialog
				open={open}
				onOpenChange={next => {
					if (next || completedRef.current || !presenceOk) {
						onOpenChange(next)
						return
					}
					// Leaving mid-ceremony: confirm first (signed fields stay saved).
					setConfirmExit(true)
				}}
				title="Sign & seal as notary (ENP)"
				description={documentTitle}
				headerExtra={<EnpSigningStepGuide presenceDone={presenceOk} />}
				body={presenceBody}
				scope={scope}
				signer={signer}
				fieldOwnerId={fieldOwnerId}
				otherSignersPending={otherSignersPending}
				onPoll={onPoll}
				onCompleted={() => {
					completedRef.current = true
					onCompleted?.()
				}}
				beforeSign={beforeSign}
			/>
			<AlertDialog open={confirmExit} onOpenChange={setConfirmExit}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Leave notary signing?</AlertDialogTitle>
						<AlertDialogDescription>
							The document is not sealed yet. Fields you already signed stay saved; come back with
							Sign as notary (ENP) to finish.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep signing</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								setConfirmExit(false)
								onOpenChange(false)
							}}
						>
							Leave
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}

function EnpSigningStepGuide({ presenceDone }: { presenceDone: boolean }) {
	return (
		<ol
			aria-label="How to sign as ENP"
			className="text-muted-foreground mt-1 hidden flex-wrap gap-x-4 gap-y-1 text-xs sm:flex"
		>
			{ienEnpSigningSteps().map((step, index) => (
				<li
					key={step}
					aria-current={(presenceDone ? index === 1 : index === 0) ? "step" : undefined}
					className="flex items-center gap-1.5"
				>
					<span className="bg-primary/10 text-primary flex size-5 items-center justify-center rounded-full text-[0.6875rem] font-semibold">
						{index === 0 && presenceDone ? "✓" : index + 1}
					</span>
					{step}
				</li>
			))}
		</ol>
	)
}

/**
 * One card at the tapped field: the signing terms, then Confirm & sign. The location card
 * separately records the notarial certification once per IEN session.
 */
export function EnpSigningTermsCard({
	fieldLabel,
	needsAssent = false,
	pending,
	onCancel,
	onConfirm,
}: {
	fieldLabel: string
	needsAssent?: boolean
	pending: boolean
	onCancel: () => void
	onConfirm: () => Promise<void>
}) {
	const [assented, setAssented] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const [submitting, setSubmitting] = React.useState(false)

	const busy = pending || submitting
	const ready = (!needsAssent || assented) && !busy

	return (
		<div className="space-y-2.5">
			<div className="space-y-0.5">
				<p className="text-sm font-semibold">Accept the signing terms</p>
				<p className="text-muted-foreground text-xs">
					Field: <span className="text-foreground font-medium">{fieldLabel}</span>
				</p>
			</div>
			{needsAssent ? (
				<label className="flex items-start gap-2 rounded-lg border p-2.5 text-xs leading-snug">
					<input
						type="checkbox"
						className="mt-0.5 size-4 shrink-0"
						checked={assented}
						disabled={busy}
						onChange={event => setAssented(event.target.checked)}
					/>
					<span>
						{QSIGN_ASSENT_WORDING}
						<span className="text-muted-foreground block pt-0.5">
							Assent version {QSIGN_ASSENT_VERSION_ID}
						</span>
					</span>
				</label>
			) : null}
			{error ? (
				<p className="text-destructive text-xs" role="alert">
					{error}
				</p>
			) : null}
			<div className="flex gap-2">
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="flex-1"
					disabled={busy}
					onClick={onCancel}
				>
					Cancel
				</Button>
				<Button
					type="button"
					size="sm"
					className="flex-[1.6]"
					disabled={!ready}
					onClick={() => {
						setError(null)
						setSubmitting(true)
						void onConfirm()
							.catch(e => {
								setError(getOrpcMutationErrorMessage(e, "Could not record your confirmation."))
							})
							.finally(() => setSubmitting(false))
					}}
				>
					{busy ? <Spinner className="mr-2" /> : null}
					Confirm &amp; sign
				</Button>
			</div>
		</div>
	)
}
