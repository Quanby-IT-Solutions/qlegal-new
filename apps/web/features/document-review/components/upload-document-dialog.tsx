"use client"

import * as React from "react"
import { FileValidationIcon, SecurityCheckIcon, Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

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
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { registerUploadDocumentTourHandlers } from "@/features/guided-tours/lib/upload-document-tour-bridge"

import { GuestUploadDocumentForm } from "./guest-upload-document-form"
import { PrincipalUploadDocumentForm } from "./principal-upload-document-form"

export interface UploadDocumentDialogProps {
	rmsHandoffToken?: string
	open: boolean
	onOpenChange: (open: boolean) => void
	/** Landing-page guests can prepare an upload before creating an account. */
	guestMode?: boolean
	/** Independent ENP invite QR — lock upload to this notary. */
	lockedEnp?: {
		id: string
		displayName: string
		inviteToken?: string
		source?: "invite" | "directory"
	} | null
	/** Prefill from Find a Notary open-slot selection (ISO datetime). */
	initialScheduledAtIso?: string | null
	/** Find a Notary booking — lock to consultation + remote (REN). */
	lockConsultationRen?: boolean
	/** The service the page tab already settled; the session mode stays open. */
	lockedPurpose?: "notarization" | "consultation"
	/** Find an ENP booking: lock to notarization + remote (REN). */
	lockNotarizationRen?: boolean
	/** Prefill consultation length from Find a Notary (minutes). */
	initialDurationMinutes?: number | null
	/**
	 * The server rejected the submit because the upload location check is missing or stale. The
	 * form keeps all its state; the host re-opens the location gate and the user submits again.
	 */
	onLocationVerificationRequired?: () => void
	/** Rendered inside the dialog so a nested modal (the location gate) stacks above it properly. */
	nestedDialogs?: React.ReactNode
}

const MARKETPLACE_TRUST_POINTS = [
	{ icon: Upload04Icon, label: "PDF upload" },
	{ icon: SecurityCheckIcon, label: "ENP matched" },
	{ icon: FileValidationIcon, label: "Done in minutes" },
] as const

const FIRM_TRUST_POINTS = [
	{ icon: Upload04Icon, label: "PDF upload" },
	{ icon: SecurityCheckIcon, label: "Your firm’s notaries" },
	{ icon: FileValidationIcon, label: "Done in minutes" },
] as const

const DIRECT_ENP_TRUST_POINTS = [
	{ icon: Upload04Icon, label: "PDF upload" },
	{ icon: SecurityCheckIcon, label: "Sent to your notary" },
	{ icon: FileValidationIcon, label: "Done in minutes" },
] as const

// Consultations are booked with a lawyer or ENP — no document is required or "sent".
const CONSULTATION_TRUST_POINTS = [
	{ icon: Upload04Icon, label: "Documents optional" },
	{ icon: SecurityCheckIcon, label: "Lawyer or ENP" },
	{ icon: FileValidationIcon, label: "Done in minutes" },
] as const

export function UploadDocumentDialog({
	open,
	onOpenChange,
	guestMode = false,
	lockedEnp = null,
	initialScheduledAtIso = null,
	lockConsultationRen = false,
	lockedPurpose,
	lockNotarizationRen = false,
	rmsHandoffToken,
	initialDurationMinutes = null,
	onLocationVerificationRequired,
	nestedDialogs,
}: UploadDocumentDialogProps) {
	if (guestMode) {
		return (
			<UploadDocumentDialogShell
				open={open}
				onOpenChange={onOpenChange}
				guestMode
				isFirmClient={false}
				lockedEnp={null}
				initialScheduledAtIso={null}
				lockConsultationRen={false}
				lockedPurpose={lockedPurpose}
				initialDurationMinutes={null}
				trustPoints={MARKETPLACE_TRUST_POINTS}
			/>
		)
	}

	return (
		<AuthenticatedUploadDocumentDialog
			open={open}
			onOpenChange={onOpenChange}
			lockedEnp={lockedEnp}
			initialScheduledAtIso={initialScheduledAtIso}
			lockConsultationRen={lockConsultationRen}
			lockedPurpose={lockedPurpose}
			lockNotarizationRen={lockNotarizationRen}
			initialDurationMinutes={initialDurationMinutes}
			onLocationVerificationRequired={onLocationVerificationRequired}
			nestedDialogs={nestedDialogs}
			rmsHandoffToken={rmsHandoffToken}
		/>
	)
}

function AuthenticatedUploadDocumentDialog({
	open,
	onOpenChange,
	lockedEnp,
	initialScheduledAtIso,
	lockConsultationRen,
	lockedPurpose,
	lockNotarizationRen,
	initialDurationMinutes,
	onLocationVerificationRequired,
	nestedDialogs,
	rmsHandoffToken,
}: Pick<
	UploadDocumentDialogProps,
	| "open"
	| "onOpenChange"
	| "lockedEnp"
	| "initialScheduledAtIso"
	| "lockConsultationRen"
	| "lockedPurpose"
	| "lockNotarizationRen"
	| "rmsHandoffToken"
	| "initialDurationMinutes"
	| "onLocationVerificationRequired"
	| "nestedDialogs"
>) {
	const profileQ = useAuthProfileMeQuery()
	const isFirmClient = Boolean(profileQ.data?.firmBranding)
	const isConsultation = lockConsultationRen || lockedPurpose === "consultation"
	const trustPoints = isConsultation
		? CONSULTATION_TRUST_POINTS
		: lockedEnp
			? DIRECT_ENP_TRUST_POINTS
			: isFirmClient
				? FIRM_TRUST_POINTS
				: MARKETPLACE_TRUST_POINTS

	return (
		<UploadDocumentDialogShell
			open={open}
			onOpenChange={onOpenChange}
			isFirmClient={isFirmClient}
			lockedEnp={lockedEnp}
			initialScheduledAtIso={initialScheduledAtIso}
			lockConsultationRen={lockConsultationRen}
			lockedPurpose={lockedPurpose}
			lockNotarizationRen={lockNotarizationRen}
			initialDurationMinutes={initialDurationMinutes}
			onLocationVerificationRequired={onLocationVerificationRequired}
			nestedDialogs={nestedDialogs}
			rmsHandoffToken={rmsHandoffToken}
			trustPoints={trustPoints}
		/>
	)
}

function UploadDocumentDialogShell({
	open,
	onOpenChange,
	guestMode = false,
	isFirmClient,
	lockedEnp = null,
	initialScheduledAtIso = null,
	lockConsultationRen = false,
	lockedPurpose,
	lockNotarizationRen = false,
	rmsHandoffToken,
	initialDurationMinutes = null,
	onLocationVerificationRequired,
	nestedDialogs,
	trustPoints,
}: UploadDocumentDialogProps & {
	isFirmClient: boolean
	trustPoints:
		| typeof MARKETPLACE_TRUST_POINTS
		| typeof FIRM_TRUST_POINTS
		| typeof DIRECT_ENP_TRUST_POINTS
		| typeof CONSULTATION_TRUST_POINTS
}) {
	// Locked by a lawyer's profile, or chosen on the Consultations tab — same dialog either way.
	const isConsultation = lockConsultationRen || lockedPurpose === "consultation"
	const [confirmClose, setConfirmClose] = React.useState(false)
	const [hasSelectedFiles, setHasSelectedFiles] = React.useState(false)

	React.useEffect(() => {
		if (!open) {
			setConfirmClose(false)
			setHasSelectedFiles(false)
		}
	}, [open])

	function requestClose() {
		if (!hasSelectedFiles) {
			onOpenChange(false)
			return
		}
		setConfirmClose(true)
	}

	function closeUpload() {
		setConfirmClose(false)
		onOpenChange(false)
	}

	const dialogDescription = guestMode
		? "Prepare your upload now. After you create an account and verify your identity, we will send it to a certified notary for review."
		: isConsultation
			? lockedEnp
				? `Remote video consultation with ${lockedEnp.displayName}. Documents are optional.`
				: "A consultation is booked directly with your chosen professional. Pick a lawyer or ENP, choose a time on their schedule, and describe your concern — you’ll receive a consultation quote to review and approve before your session is confirmed."
			: lockedEnp
				? `Send your PDF directly to ${lockedEnp.displayName}. They receive it automatically.`
				: isFirmClient
					? "Send your PDF to one of your firm’s notaries. Marketplace notaries cannot see this upload."
					: null

	return (
		<>
			<Dialog
				open={open}
				onOpenChange={(nextOpen) => (nextOpen ? onOpenChange(true) : requestClose())}
				disablePointerDismissal
			>
				<DialogContent className="flex max-h-[min(92vh,44rem)] w-full max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
					<div className="border-border/70 from-primary/[0.08] via-background to-background relative shrink-0 overflow-hidden border-b bg-linear-to-br px-5 pt-5 pb-4 sm:px-6">
						<div
							aria-hidden
							className="bg-primary/15 pointer-events-none absolute -top-16 -right-10 size-40 rounded-full blur-3xl"
						/>
						<div
							aria-hidden
							className="bg-primary/10 pointer-events-none absolute -bottom-20 -left-8 size-36 rounded-full blur-3xl"
						/>
						<DialogHeader className="relative gap-3 text-left">
							<div className="flex items-start gap-3 pr-8">
								<div className="border-primary/25 bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl border shadow-sm">
									<HugeiconsIcon icon={Upload04Icon} strokeWidth={1.75} className="size-5" />
								</div>
								<div className="min-w-0 space-y-1">
									<DialogTitle className="text-lg tracking-tight sm:text-xl">
										{isConsultation
											? "Book a Consultation"
											: lockNotarizationRen
												? "Upload for Notarization"
												: "Upload a document"}
									</DialogTitle>
									{dialogDescription ? (
										<DialogDescription className="text-muted-foreground text-sm leading-relaxed">
											{dialogDescription}
										</DialogDescription>
									) : null}
									{/*
									 * The invitation, under the instructions.
									 *
									 * Only when no lawyer has been chosen yet — arriving from a lawyer's own
									 * profile, "connect with an available lawyer" is advice you have already
									 * taken. `DialogDescription` is one paragraph, so this sits beside it.
									 */}
									{isConsultation && !lockedEnp && !guestMode ? (
										<p className="text-muted-foreground text-sm leading-relaxed">
											Need expert guidance? Connect with an available lawyer for consultation and
											professional advice.
										</p>
									) : null}
								</div>
							</div>
							{guestMode ? null : (
								<ul className="flex flex-wrap gap-2">
									{trustPoints.map((point) => (
										<li
											key={point.label}
											className="border-border/80 bg-background/80 text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.6875rem] font-medium backdrop-blur-sm"
										>
											<HugeiconsIcon
												icon={point.icon}
												strokeWidth={2}
												className="text-primary size-3.5"
											/>
											{point.label}
										</li>
									))}
								</ul>
							)}
						</DialogHeader>
					</div>

					<div className="flex min-h-0 flex-1 flex-col">
						{guestMode ? (
							<GuestUploadDocumentForm
								onCancel={requestClose}
								onSubmitted={() => onOpenChange(false)}
							/>
						) : (
							<PrincipalUploadDocumentForm
								onHasSelectedFiles={setHasSelectedFiles}
								lockedEnp={lockedEnp}
								initialScheduledAtIso={initialScheduledAtIso}
								lockConsultationRen={lockConsultationRen}
								lockedPurpose={lockedPurpose}
								lockNotarizationRen={lockNotarizationRen}
								initialDurationMinutes={initialDurationMinutes}
								rmsHandoffToken={rmsHandoffToken}
								onCancel={requestClose}
								onSubmitted={() => onOpenChange(false)}
								onUploadLocationVerificationRequired={onLocationVerificationRequired}
							/>
						)}
					</div>
					{nestedDialogs}
				</DialogContent>
			</Dialog>
			<AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Cancel this upload?</AlertDialogTitle>
						<AlertDialogDescription>
							{lockedEnp
								? `To keep this upload assigned to ${lockedEnp.displayName}, reopen it from their invite link. Your current progress will be lost.`
								: "Your current upload progress will be lost."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Continue upload</AlertDialogCancel>
						<AlertDialogAction variant="destructive" onClick={closeUpload}>
							Exit upload
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}

/**
 * Standalone trigger. Currently unreferenced. It opens the ungated dialog, so a client entry must
 * use `GatedUploadDocumentDialog` instead (notarization uploads need the location check).
 */
export function UploadDocumentDialogTrigger() {
	const [open, setOpen] = React.useState(false)

	React.useEffect(() => {
		return registerUploadDocumentTourHandlers({
			open: () => setOpen(true),
			close: () => setOpen(false),
		})
	}, [])

	return (
		<>
			<Button onClick={() => setOpen(true)}>
				<HugeiconsIcon icon={Upload04Icon} className="size-4" />
				Upload a document
			</Button>
			<UploadDocumentDialog open={open} onOpenChange={setOpen} />
		</>
	)
}
