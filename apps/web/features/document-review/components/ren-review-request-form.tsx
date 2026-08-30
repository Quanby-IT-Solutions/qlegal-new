"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"
import { EXPECTED_SESSION_SIGNER_COUNT_DEFAULT } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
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
import type { NotaryProfile } from "@/features/notary-directory/lib/fixtures"

import { useCreateDocumentReviewRequestMutation } from "../api/document-review.hooks"
import { REVIEW_SESSION_MODES, type WizardSessionMode } from "../lib/constants"
import {
	allUploadedDocumentsHaveTypes,
	resolveUploadedDocumentType,
	resolveUploadRequestTitle,
} from "../lib/group-uploaded-documents-by-type"
import { ExpectedSessionSignerCountField } from "@/features/appointments/components/expected-session-signer-count-field"
import { DocumentsUploadStep, type UploadedDocument } from "./documents-upload-step"

function availableSessionModes(notary: NotaryProfile): typeof REVIEW_SESSION_MODES {
	const modes = notary.availableModes
	if (!modes.length) return [...REVIEW_SESSION_MODES]
	return REVIEW_SESSION_MODES.filter(option => {
		if (option.value === "remote") return modes.includes("remote")
		return modes.includes("in-person")
	})
}

interface RenReviewRequestFormProps {
	notary: NotaryProfile
	onCancel: () => void
	onSubmitted?: () => void
}

function mutationErrorMessage(error: unknown): string {
	if (!error || typeof error !== "object") return "Could not send your request. Try again."
	const maybeMessage = (error as { message?: unknown }).message
	if (typeof maybeMessage === "string" && maybeMessage.trim()) return maybeMessage
	const shape = error as { data?: { message?: unknown } }
	if (typeof shape.data?.message === "string" && shape.data.message.trim())
		return shape.data.message
	return "Could not send your request. Try again."
}

export function RenReviewRequestForm({ notary, onCancel, onSubmitted }: RenReviewRequestFormProps) {
	const router = useRouter()
	const sessionModeOptions = React.useMemo(() => availableSessionModes(notary), [notary])
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode>(
		sessionModeOptions[0]?.value ?? "remote"
	)
	const [note, setNote] = React.useState("")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)
	const [expectedSessionSignerCount, setExpectedSessionSignerCount] = React.useState(
		EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	)

	React.useEffect(() => {
		if (!sessionModeOptions.some(option => option.value === sessionMode)) {
			setSessionMode(sessionModeOptions[0]?.value ?? "remote")
		}
	}, [sessionMode, sessionModeOptions])

	const selectedMode =
		sessionModeOptions.find(option => option.value === sessionMode) ?? sessionModeOptions[0]

	const createMutation = useCreateDocumentReviewRequestMutation()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)

	const title = resolveUploadRequestTitle(uploadedDocs)
	const isValid = allUploadedDocumentsHaveTypes(uploadedDocs)

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!kycVerified || !isValid || !title || createMutation.isPending || docsUploading) return

		try {
			await createMutation.mutateAsync({
				enpId: notary.id,
				title,
				note: note.trim() || undefined,
				sessionMode,
				appointmentPurpose: "notarization",
				documentTypeIds: [],
				documents: uploadedDocs.map(doc => ({
					fileObjectId: doc.fileObjectId,
					displayName: doc.displayName,
					documentType: resolveUploadedDocumentType(doc),
				})),
				proposedSlots: [],
				expectedSessionSignerCount,
			})
			toast.success("Document sent for review")
			onSubmitted?.()
			router.push("/book-appointments")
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
				<CardTitle className="text-sm">
					Send for review — {notary.firstName} {notary.lastName}
				</CardTitle>
			</CardHeader>
			<CardContent>
				<form onSubmit={handleSubmit} className="space-y-4">
					{sessionModeOptions.length > 1 ? (
						<div className="space-y-1.5">
							<Label htmlFor="review-session-mode">Notarization mode</Label>
							<Select
								value={sessionMode}
								onValueChange={v => setSessionMode(v as WizardSessionMode)}
							>
								<SelectTrigger id="review-session-mode" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{sessionModeOptions.map(option => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					) : selectedMode ? (
						<p className="text-muted-foreground text-xs font-medium">{selectedMode.label}</p>
					) : null}
					{selectedMode ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							{selectedMode.description}
						</p>
					) : null}

					<div className="space-y-1.5">
						<Label htmlFor="review-note">Notes (optional)</Label>
						<Textarea
							id="review-note"
							placeholder="Anything the notary should know before reviewing…"
							value={note}
							onChange={e => setNote(e.target.value)}
							rows={2}
						/>
					</div>

					<div className="space-y-1.5">
						<Label>Documents</Label>
						<p className="text-muted-foreground text-xs">
							Choose a document type, then drop matching PDFs into that box. Add another box for a
							different type.
						</p>
						<DocumentsUploadStep
							notaryId={notary.id}
							uploaded={uploadedDocs}
							onChange={setUploadedDocs}
							onUploadingChange={setDocsUploading}
						/>
					</div>

					<ExpectedSessionSignerCountField
						value={expectedSessionSignerCount}
						onChange={setExpectedSessionSignerCount}
					/>

					<div className="flex justify-end gap-2 pt-2">
						<Button type="button" variant="outline" onClick={onCancel}>
							Cancel
						</Button>
						<Button
							type="submit"
							disabled={!kycVerified || !isValid || createMutation.isPending || docsUploading}
						>
							{createMutation.isPending
								? "Sending…"
								: docsUploading
									? "Uploading…"
									: "Send for review"}
						</Button>
					</div>
				</form>
			</CardContent>
		</Card>
	)
}
