"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
	Building02Icon,
	File01Icon,
	NoteIcon,
	SignatureIcon,
	UserMultiple02Icon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"
import { toast } from "sonner"

import type { NotaryDirectoryEntry, SigningMode, UserProfile } from "@repo/contracts"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { markTourCompleted } from "@/features/guided-tours/lib/tour-completion"
import { BOOK_NOTARIZATION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import {
	isDocumentInstrumentSelectionValid,
	resolveDocumentInstrumentTitle,
} from "@/features/legal-templates/lib/document-instrument-options"

import { useCreateDocumentReviewRequestMutation } from "../api/document-review.hooks"
import {
	APPOINTMENT_PURPOSE_OPTIONS,
	REVIEW_SESSION_MODES,
	type WizardAppointmentPurpose,
	type WizardSessionMode,
} from "../lib/constants"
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
	description: string
}) {
	return (
		<div className="flex items-start gap-3">
			<div className="border-primary/20 bg-primary/10 text-primary mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border">
				<HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-4" />
			</div>
			<div className="min-w-0">
				<h3 className="text-sm font-semibold tracking-tight">{title}</h3>
				<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">{description}</p>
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

	const [instrumentSelected, setInstrumentSelected] = React.useState("")
	const [instrumentCustomTitle, setInstrumentCustomTitle] = React.useState("")
	const [appointmentPurpose, setAppointmentPurpose] =
		React.useState<WizardAppointmentPurpose | null>(null)
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode | null>(null)
	const [signingMode, setSigningMode] = React.useState<SigningMode>("live")
	const [note, setNote] = React.useState("")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)

	const createMutation = useCreateDocumentReviewRequestMutation()

	const title = resolveDocumentInstrumentTitle(instrumentSelected, instrumentCustomTitle)
	const isConsultation = appointmentPurpose === "consultation"
	const isInPersonUpload = sessionMode === "in_person"
	const isHybridUpload = sessionMode === "hybrid"
	const isValid =
		appointmentPurpose !== null &&
		sessionMode !== null &&
		isDocumentInstrumentSelectionValid(instrumentSelected, instrumentCustomTitle) &&
		uploadedDocs.length > 0 &&
		(!isFirmClient || Boolean(notary))

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (
			!kycVerified ||
			!isValid ||
			!sessionMode ||
			!appointmentPurpose ||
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
				signingMode: appointmentPurpose === "consultation" ? "live" : signingMode,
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
								onClick={() => {
									setAppointmentPurpose(option.value)
									if (option.value === "consultation") setSigningMode("live")
								}}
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
									icon={
										option.value === "remote"
											? Video01Icon
											: option.value === "hybrid"
												? UserMultiple02Icon
												: Building02Icon
									}
									onClick={() => setSessionMode(option.value)}
								/>
							))}
						</div>
					</div>
				</section>

				<section className="space-y-3">
					<SectionHeading
						icon={NoteIcon}
						title="Document details"
						description="Tell us what this file is and anything the lawyer should know."
					/>
					<div id={tourAnchors.documentType}>
						<DocumentInstrumentSelect
							id="upload-instrument"
							selected={instrumentSelected}
							customTitle={instrumentCustomTitle}
							onSelectedChange={setInstrumentSelected}
							onCustomTitleChange={setInstrumentCustomTitle}
						/>
					</div>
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

				{!isConsultation ? (
					<section
						id={tourAnchors.preSignedCheckbox}
						className="via-background to-background space-y-3 rounded-xl border-2 border-amber-500/35 bg-linear-to-br from-amber-500/10 p-4"
					>
						<p className="inline-flex items-center rounded-md bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold tracking-wide text-amber-950 uppercase dark:text-amber-100">
							For pre-signed documents only
						</p>
						<div className="flex items-start gap-3">
							<div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-200">
								<HugeiconsIcon icon={SignatureIcon} strokeWidth={1.75} className="size-4" />
							</div>
							<div className="min-w-0 space-y-2">
								<div className="flex gap-3">
									<Checkbox
										id="upload-pre-signed"
										checked={signingMode === "pre_signed"}
										onCheckedChange={checked =>
											setSigningMode(checked === true ? "pre_signed" : "live")
										}
										className="mt-0.5"
									/>
									<Label htmlFor="upload-pre-signed" className="text-sm leading-snug font-semibold">
										I am uploading a scanned copy of a document I already signed (pre-signed).
									</Label>
								</div>
								<p className="text-muted-foreground text-xs leading-relaxed">
									Only check this if the PDF already has your wet-ink or scanned signature. Do not
									use this for documents you still need to sign live.{" "}
									{isInPersonUpload
										? "During the in-person session, your notary will confirm the signature already affixed instead of signing on screen."
										: isHybridUpload
											? "During the hybrid session, your notary will confirm the signature already affixed. Some parties may appear in person and others on video."
											: "During the remote video session, your notary will confirm the signature already affixed instead of signing on screen."}{" "}
									By checking this box, I confirm that I signed voluntarily and was not coerced,
									threatened, or unduly influenced to sign.
								</p>
							</div>
						</div>
					</section>
				) : null}

				<section id={tourAnchors.documentUpload} className="space-y-3">
					<SectionHeading
						icon={File01Icon}
						title="Attach documents"
						description={
							isFirmClient && !notary
								? "Choose a firm notary first, then upload PDFs (max 20 MB each)."
								: "Upload one or more PDFs. Max 20 MB each."
						}
					/>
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
