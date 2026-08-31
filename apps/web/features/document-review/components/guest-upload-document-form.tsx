"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Building02Icon, File01Icon, NoteIcon, Video01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import {
	APPOINTMENT_PURPOSE_OPTIONS,
	REVIEW_SESSION_MODES,
	type WizardAppointmentPurpose,
	type WizardSessionMode,
} from "../lib/constants"
import {
	LANDING_PENDING_UPLOAD_RESUME_PATH,
	saveLandingPendingUploadDraft,
} from "../lib/landing-pending-upload-draft"
import {
	hasUploadedDocuments,
	resolveUploadRequestTitle,
} from "../lib/group-uploaded-documents-by-type"
import {
	DocumentsUploadStep,
	type LocalPendingDocument,
	type UploadedDocument,
} from "./documents-upload-step"

interface GuestUploadDocumentFormProps {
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

export function GuestUploadDocumentForm({ onCancel, onSubmitted }: GuestUploadDocumentFormProps) {
	const router = useRouter()
	const [appointmentPurpose, setAppointmentPurpose] =
		React.useState<WizardAppointmentPurpose | null>(null)
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode | null>(null)
	const [note, setNote] = React.useState("")
	const [localDocs, setLocalDocs] = React.useState<LocalPendingDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)
	const [isSaving, setIsSaving] = React.useState(false)

	const uploadedDocsForTitle: UploadedDocument[] = localDocs.map(doc => ({
		fileObjectId: doc.localId,
		displayName: doc.displayName,
		sizeBytes: doc.sizeBytes,
		mimeType: doc.mimeType,
	}))
	const title = resolveUploadRequestTitle(uploadedDocsForTitle)
	const isConsultation = appointmentPurpose === "consultation"
	const isValid =
		appointmentPurpose !== null &&
		sessionMode !== null &&
		hasUploadedDocuments(uploadedDocsForTitle) &&
		Boolean(title)

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!isValid || !sessionMode || !appointmentPurpose || docsUploading || isSaving) return

		setIsSaving(true)
		try {
			await saveLandingPendingUploadDraft({
				appointmentPurpose,
				sessionMode,
				note: note.trim() || undefined,
				files: localDocs.map(doc => ({
					id: doc.localId,
					file: doc.file,
					displayName: doc.displayName,
					sizeBytes: doc.sizeBytes,
					mimeType: doc.mimeType,
				})),
			})
			savePostLoginRedirect(LANDING_PENDING_UPLOAD_RESUME_PATH)
			onSubmitted?.()
			router.push("/register")
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "Could not save your upload. Try again."
			toast.error(message)
		} finally {
			setIsSaving(false)
		}
	}

	return (
		<form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
			<div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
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
						<Label htmlFor="guest-upload-note">Notes (optional)</Label>
						<Textarea
							id="guest-upload-note"
							placeholder="Anything the notary should know when they contact you…"
							value={note}
							onChange={e => setNote(e.target.value)}
							rows={3}
							className="min-h-20 resize-y"
						/>
					</div>
				</section>

				<section id={tourAnchors.documentUpload} className="space-y-3">
					<SectionHeading
						icon={File01Icon}
						title="Attach documents"
						description="Your files stay on this device until you create an account. After sign-up, verify your identity and we will submit them for notary review."
					/>
					<DocumentsUploadStep
						guestMode
						uploaded={[]}
						onChange={() => {}}
						localUploaded={localDocs}
						onLocalChange={setLocalDocs}
						onUploadingChange={setDocsUploading}
					/>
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
					disabled={!isValid || isSaving || docsUploading}
					className="min-w-28"
				>
					{isSaving ? "Saving…" : docsUploading ? "Preparing…" : "Continue to sign up"}
				</Button>
			</div>
		</form>
	)
}
