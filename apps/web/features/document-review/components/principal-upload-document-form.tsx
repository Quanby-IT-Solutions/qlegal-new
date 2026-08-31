"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
	Building02Icon,
	File01Icon,
	NoteIcon,
	UserMultiple02Icon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"
import { toast } from "sonner"

import type { NotaryDirectoryEntry, UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { markTourCompleted } from "@/features/guided-tours/lib/tour-completion"
import { BOOK_NOTARIZATION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

import { useCreateDocumentReviewRequestMutation } from "../api/document-review.hooks"
import {
	APPOINTMENT_PURPOSE_OPTIONS,
	REVIEW_SESSION_MODES,
	type WizardAppointmentPurpose,
	type WizardSessionMode,
} from "../lib/constants"
import {
	hasUploadedDocuments,
	resolveUploadRequestTitle,
} from "../lib/group-uploaded-documents-by-type"
import { DocumentsUploadStep, type UploadedDocument } from "./documents-upload-step"
import { NotaryPickerStep } from "./notary-picker-step"

function mutationErrorMessage(error: unknown): string {
	if (!error || typeof error !== "object") return "Could not submit your upload. Try again."
	const maybeMessage = (error as { message?: unknown }).message
	if (typeof maybeMessage === "string" && maybeMessage.trim()) return maybeMessage
	const shape = error as { data?: { message?: unknown } }
	if (typeof shape.data?.message === "string" && shape.data.message.trim())
		return shape.data.message
	return "Could not submit your upload. Try again."
}

interface PrincipalUploadDocumentFormProps {
	onCancel?: () => void
	onSubmitted?: () => void
}

function SectionHeading({
	icon,
	title,
	description,
}: {
	icon: typeof File01Icon
	title: string
	description?: string
}) {
	return (
		<div className="flex items-start gap-3">
			<div className="border-primary/20 bg-primary/10 text-primary mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border">
				<HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-4" />
			</div>
			<div className="min-w-0">
				<h3 className="text-sm font-semibold tracking-tight">{title}</h3>
				{description ? (
					<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">{description}</p>
				) : null}
			</div>
		</div>
	)
}

function ChoiceCard({
	selected,
	title,
	description,
	icon,
	onClick,
}: {
	selected: boolean
	title: string
	description?: string
	icon?: typeof File01Icon
	onClick: () => void
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-pressed={selected}
			className={cn(
				"hover:bg-muted/50 flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
				selected
					? "border-primary bg-primary/5 ring-primary/25 shadow-sm ring-1"
					: "border-border/80 bg-background"
			)}
		>
			<span
				className={cn(
					"mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border",
					selected
						? "border-primary/40 bg-primary text-primary-foreground"
						: "border-border bg-muted/40 text-muted-foreground"
				)}
			>
				{icon ? (
					<HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-4" />
				) : (
					<span
						className={cn(
							"size-2.5 rounded-full",
							selected ? "bg-primary-foreground" : "bg-muted-foreground/40"
						)}
					/>
				)}
			</span>
			<span className="min-w-0 space-y-0.5">
				<span className="block text-sm font-semibold tracking-tight">{title}</span>
				{description ? (
					<span className="text-muted-foreground block text-xs leading-relaxed">{description}</span>
				) : null}
			</span>
		</button>
	)
}

export function PrincipalUploadDocumentForm({
	onCancel,
	onSubmitted,
}: PrincipalUploadDocumentFormProps = {}) {
	const router = useRouter()
	const { currentTour, isNextStepVisible, closeNextStep } = useNextStep()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const isFirmClient = Boolean(profile?.firmBranding)
	const [notary, setNotary] = React.useState<NotaryDirectoryEntry | null>(null)

	// Tour walks upload-form anchors that don't exist behind the KYC gate — dismiss
	// it so the identity-verification dialog is the only overlay.
	React.useEffect(() => {
		if (kycVerified || !profile) return
		if (currentTour !== BOOK_NOTARIZATION_TOUR || !isNextStepVisible) return

		markTourCompleted(BOOK_NOTARIZATION_TOUR)
		closeNextStep()
	}, [closeNextStep, currentTour, isNextStepVisible, kycVerified, profile])

	const [appointmentPurpose, setAppointmentPurpose] =
		React.useState<WizardAppointmentPurpose | null>(null)
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode | null>(null)
	const [note, setNote] = React.useState("")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)

	const createMutation = useCreateDocumentReviewRequestMutation()

	const title = resolveUploadRequestTitle(uploadedDocs)
	const isConsultation = appointmentPurpose === "consultation"
	const isValid =
		appointmentPurpose !== null &&
		sessionMode !== null &&
		hasUploadedDocuments(uploadedDocs) &&
		(!isFirmClient || Boolean(notary))

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (
			!kycVerified ||
			!isValid ||
			!sessionMode ||
			!appointmentPurpose ||
			!title ||
			createMutation.isPending ||
			docsUploading ||
			(isFirmClient && !notary)
		)
			return

		try {
			await createMutation.mutateAsync({
				title,
				note: note.trim() || undefined,
				sessionMode,
				signingMode: "live",
				appointmentPurpose,
				documentTypeIds: [],
				enpId: notary?.id,
				documents: uploadedDocs.map(doc => ({
					fileObjectId: doc.fileObjectId,
					displayName: doc.displayName,
				})),
				proposedSlots: [],
			})
			toast.success(
				isFirmClient
					? "Document sent to your firm’s notary."
					: appointmentPurpose === "consultation"
						? "Document uploaded. A certified lawyer will review it and contact you through Quanby Legal."
						: "Document uploaded. A certified notary will review it and contact you through Quanby Legal."
			)
			if (onSubmitted) {
				onSubmitted()
			} else {
				router.push("/book-appointments")
			}
		} catch (error) {
			toast.error(mutationErrorMessage(error))
		}
	}

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground px-5 py-5 text-sm sm:px-6">Loading your profile…</p>
	}

	if (profile && !kycVerified) {
		return (
			<div className="px-5 py-5 sm:px-6">
				<ProfileKycRequiredCard profile={profile} context="booking" />
			</div>
		)
	}

	return (
		<form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
			<div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
				{isFirmClient ? (
					<section className="space-y-3">
						<SectionHeading
							icon={UserMultiple02Icon}
							title="Your firm’s notaries"
							description="Choose a notary from your law firm. Marketplace notaries cannot receive this upload."
						/>
						<NotaryPickerStep selectedId={notary?.id ?? null} onSelect={setNotary} />
					</section>
				) : null}
				<section className="space-y-3">
					<SectionHeading
						icon={File01Icon}
						title="Appointment details"
						description="Choose what you need and how you want to complete the session."
					/>
					<div className="grid gap-2 sm:grid-cols-2">
						{APPOINTMENT_PURPOSE_OPTIONS.map(option => (
							<ChoiceCard
								key={option.value}
								selected={appointmentPurpose === option.value}
								title={option.label}
								description={
									option.value === "notarization"
										? "Electronic notarization with an available notary."
										: "Document review and legal consultation."
								}
								onClick={() => setAppointmentPurpose(option.value)}
							/>
						))}
					</div>

					<div id={tourAnchors.notarizationMode} className="space-y-2">
						<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							{isConsultation ? "Consultation mode" : "Notarization mode"}
						</p>
						<div className="grid gap-2">
							{REVIEW_SESSION_MODES.map(option => (
								<ChoiceCard
									key={option.value}
									selected={sessionMode === option.value}
									title={option.label}
									description={option.description}
									icon={option.value === "remote" ? Video01Icon : Building02Icon}
									onClick={() => setSessionMode(option.value)}
								/>
							))}
						</div>
					</div>
				</section>

				<section className="space-y-3">
					<SectionHeading
						icon={NoteIcon}
						title="Notes"
						description="Anything the notary or lawyer should know when they review your upload."
					/>
					<div id={tourAnchors.notesOptional} className="space-y-1.5">
						<Label htmlFor="upload-note">Notes (optional)</Label>
						<Textarea
							id="upload-note"
							placeholder="Anything the notary should know when they contact you…"
							value={note}
							onChange={e => setNote(e.target.value)}
							rows={3}
							className="min-h-20 resize-y"
						/>
					</div>
				</section>

				<section id={tourAnchors.documentUpload} className="space-y-3">
					<SectionHeading icon={File01Icon} title="Attach documents" />
					{isFirmClient && !notary ? (
						<p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
							Select one of your firm’s notaries above before attaching files.
						</p>
					) : (
						<DocumentsUploadStep
								notaryId={notary?.id ?? null}
								uploaded={uploadedDocs}
								onChange={setUploadedDocs}
								onUploadingChange={setDocsUploading}
						/>
					)}
				</section>
			</div>
			<div
				id={tourAnchors.submitUpload}
				className="border-border/70 bg-popover flex shrink-0 justify-end gap-2 border-t px-5 py-4 sm:px-6"
			>
				{onCancel ? (
					<Button type="button" variant="outline" onClick={onCancel}>
						Cancel
					</Button>
				) : null}
				<Button
					type="submit"
					disabled={!kycVerified || !isValid || createMutation.isPending || docsUploading}
					className="min-w-28"
				>
					{createMutation.isPending ? "Submitting…" : docsUploading ? "Uploading…" : "Submit"}
				</Button>
			</div>
		</form>
	)
}
