"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

import { useCreateDocumentReviewRequestMutation } from "../api/document-review.hooks"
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

export function PrincipalUploadDocumentForm() {
	const router = useRouter()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)

	const [title, setTitle] = React.useState("")
	const [note, setNote] = React.useState("")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)

	const createMutation = useCreateDocumentReviewRequestMutation()

	const isValid = title.trim() !== "" && uploadedDocs.length > 0

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!kycVerified || !isValid || createMutation.isPending || docsUploading) return

		try {
			await createMutation.mutateAsync({
				title: title.trim(),
				note: note.trim() || undefined,
				sessionMode: "remote",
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
			router.push("/appointments?tab=uploads")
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
						Upload your PDF and add a short description. You do not need to pick a notary — any
						available certified Electronic Notary can claim your upload and reach out to you in
						Messages.
					</p>

					<div className="space-y-1.5">
						<Label htmlFor="upload-title">Title</Label>
						<Input
							id="upload-title"
							placeholder="e.g. Affidavit of loss, SPA, deed of sale"
							value={title}
							onChange={e => setTitle(e.target.value)}
							autoComplete="off"
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="upload-note">Notes (optional)</Label>
						<Textarea
							id="upload-note"
							placeholder="Anything the notary should know when they contact you…"
							value={note}
							onChange={e => setNote(e.target.value)}
							rows={2}
						/>
					</div>

					<div className="space-y-1.5">
						<Label>Documents</Label>
						<DocumentsUploadStep
							uploaded={uploadedDocs}
							onChange={setUploadedDocs}
							onUploadingChange={setDocsUploading}
						/>
					</div>

					<div className="flex justify-end pt-2">
						<Button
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
