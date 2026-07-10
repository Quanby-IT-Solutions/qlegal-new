"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { SigningMode, UserProfile } from "@repo/contracts"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import {
	isDocumentInstrumentSelectionValid,
	resolveDocumentInstrumentTitle,
} from "@/features/legal-templates/lib/document-instrument-options"

import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import { useCreateDocumentReviewRequestMutation } from "../api/document-review.hooks"
import { REVIEW_SESSION_MODES, type WizardSessionMode } from "../lib/constants"
import { DocumentsUploadStep, type UploadedDocument } from "./documents-upload-step"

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

export function PrincipalUploadDocumentForm({
	onCancel,
	onSubmitted,
}: PrincipalUploadDocumentFormProps = {}) {
	const router = useRouter()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)

	const [instrumentSelected, setInstrumentSelected] = React.useState("")
	const [instrumentCustomTitle, setInstrumentCustomTitle] = React.useState("")
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode | null>(null)
	const [signingMode, setSigningMode] = React.useState<SigningMode>("live")
	const [note, setNote] = React.useState("")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)

	const createMutation = useCreateDocumentReviewRequestMutation()

	const title = resolveDocumentInstrumentTitle(instrumentSelected, instrumentCustomTitle)
	const selectedMode = sessionMode
		? (REVIEW_SESSION_MODES.find(option => option.value === sessionMode) ?? null)
		: null
	const isInPersonUpload = sessionMode === "in_person"
	const isValid =
		sessionMode !== null &&
		isDocumentInstrumentSelectionValid(instrumentSelected, instrumentCustomTitle) &&
		uploadedDocs.length > 0

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!kycVerified || !isValid || !sessionMode || createMutation.isPending || docsUploading)
			return

		try {
			await createMutation.mutateAsync({
				title,
				note: note.trim() || undefined,
				sessionMode,
				signingMode,
				documentTypeIds: [],
				documents: uploadedDocs.map(doc => ({
					fileObjectId: doc.fileObjectId,
					displayName: doc.displayName,
				})),
				proposedSlots: [],
			})
			toast.success(
				"Document uploaded. A certified notary will review it and contact you through QLegal."
			)
			if (onSubmitted) {
				onSubmitted()
			} else {
				router.push("/find-notary")
			}
		} catch (error) {
			toast.error(mutationErrorMessage(error))
		}
	}

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading your profile…</p>
	}

	if (profile && !kycVerified) {
		return <ProfileKycRequiredCard profile={profile} context="booking" />
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-sm">Your document</CardTitle>
			</CardHeader>
			<CardContent>
				<form onSubmit={handleSubmit} className="space-y-4">
					<p className="text-muted-foreground text-sm leading-relaxed">
						Upload your PDF and add a short description. Any available certified Electronic Notary
						can claim your upload and reach out to you in Messages.
					</p>

					<div id={tourAnchors.notarizationMode} className="space-y-1.5">
						<Label htmlFor="upload-session-mode">Notarization mode</Label>
						<Select value={sessionMode} onValueChange={v => setSessionMode(v as WizardSessionMode)}>
							<SelectTrigger id="upload-session-mode" className="w-full">
								<SelectValue>{selectedMode?.label ?? "Choose notarization mode"}</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{REVIEW_SESSION_MODES.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{selectedMode ? (
							<p className="text-muted-foreground text-xs leading-relaxed">
								{selectedMode.description}
							</p>
						) : null}
					</div>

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
							rows={2}
						/>
					</div>

					<div
						id={tourAnchors.preSignedCheckbox}
						className="border-border space-y-2 rounded-md border p-3"
					>
						<div className="flex gap-3">
							<Checkbox
								id="upload-pre-signed"
								checked={signingMode === "pre_signed"}
								onCheckedChange={checked =>
									setSigningMode(checked === true ? "pre_signed" : "live")
								}
							/>
							<Label htmlFor="upload-pre-signed" className="text-sm font-medium">
								I am uploading a scanned copy of a document I already signed (pre-signed).
							</Label>
						</div>
						<p className="text-muted-foreground text-xs leading-relaxed">
							{isInPersonUpload
								? "I signed this document before upload and am submitting a scanned copy through Upload Document in Book Notarization. During the in-person session, my notary and I will confirm the signature already affixed on the document instead of signing live on screen."
								: "I signed this document before upload and am submitting a scanned copy through Upload Document in Book Notarization. During the remote video session, my notary and I will confirm the signature already affixed on the document instead of signing live on screen."}{" "}
							By checking this box, I confirm that I signed voluntarily and was not coerced,
							threatened, or unduly influenced to sign.
						</p>
					</div>

					<div id={tourAnchors.documentUpload} className="space-y-1.5">
						<Label>Documents</Label>
						<DocumentsUploadStep
							uploaded={uploadedDocs}
							onChange={setUploadedDocs}
							onUploadingChange={setDocsUploading}
						/>
					</div>

					<div className="flex justify-end gap-2 pt-2">
						{onCancel ? (
							<Button type="button" variant="outline" onClick={onCancel}>
								Cancel
							</Button>
						) : null}
						<Button
							id={tourAnchors.submitUpload}
							type="submit"
							disabled={!kycVerified || !isValid || createMutation.isPending || docsUploading}
						>
							{createMutation.isPending
								? "Submitting…"
								: docsUploading
									? "Uploading…"
									: "Submit upload"}
						</Button>
					</div>
				</form>
			</CardContent>
		</Card>
	)
}
