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
import { Spinner } from "@/core/components/ui/spinner"
import { usePresenceStatusQuery } from "@/features/appointments/api/session-presence.hooks"
import { IenPresenceGate } from "@/features/appointments/components/ien-presence-gate"
import {
	QsignCeremonyDialog,
	type QsignCeremonySigner,
} from "@/features/qsign-signing/components/qsign-signer-ceremony"

import { enpPresenceSatisfied } from "../lib/ien-enp-signing-steps"

/** The location verification card captures the ENP's certification before this ceremony opens. */
export function ienEnpSigningSteps(): string[] {
	return [
		"Confirm your presence",
		"Sign your field (one signature fills your other fields)",
		"Complete signature to seal",
	]
}

/**
 * IEN: the ENP's sign & seal ceremony in a full-size modal (the same ceremony the parties use).
 *
 * Presence (today's liveness + location) runs before the ceremony. Certification was recorded
 * in location verification before this dialog opened.
 */
export function IenEnpSigningDialog({
	open,
	onOpenChange,
	scope,
	signer,
	fieldOwnerId,
	documentTitle,
	otherSignersPending = false,
	onCompleted,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	scope: SigningScope
	signer: QsignCeremonySigner
	fieldOwnerId: string
	documentTitle?: string | null
	otherSignersPending?: boolean
	onCompleted?: () => void
}) {
	const [confirmExit, setConfirmExit] = React.useState(false)
	const [presencePassed, setPresencePassed] = React.useState(false)
	const completedRef = React.useRef(false)

	const appointmentId = scope.kind === "meeting" ? scope.appointmentId : null
	const {
		data: presence,
		isPending: presencePending,
		isError: presenceError,
		refetch: refetchPresence,
	} = usePresenceStatusQuery(appointmentId ?? undefined, {
		enabled: open && Boolean(appointmentId),
	})

	React.useEffect(() => {
		if (!open) {
			setConfirmExit(false)
			setPresencePassed(false)
			completedRef.current = false
		}
	}, [open])

	const presenceOk =
		presencePassed || (presence ? enpPresenceSatisfied(presence as PresenceStatusResult) : false)

	const presenceBody = !presenceOk ? (
		presencePending && !presence ? (
			<div className="flex min-h-[12rem] items-center justify-center gap-2 py-10">
				<Spinner className="size-5" />
				<span className="text-muted-foreground text-sm">Checking presence…</span>
			</div>
		) : presenceError ? (
			<div className="text-destructive px-1 py-6 text-sm">
				Could not load presence status. Close and try again.
			</div>
		) : appointmentId ? (
			<IenPresenceGate
				appointmentId={appointmentId}
				role="enp"
				returnPath="/ien-session"
				onGateOpen={() => {
					setPresencePassed(true)
					void refetchPresence()
				}}
				onBack={() => onOpenChange(false)}
			/>
		) : null
	) : null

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
				onCompleted={() => {
					completedRef.current = true
					onCompleted?.()
				}}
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
