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
import type { NotaryProfile } from "@/features/notary-directory/lib/fixtures"

import { useCreateDocumentReviewRequestMutation } from "../api/document-review.hooks"
import { DocumentsUploadStep, type UploadedDocument } from "./documents-upload-step"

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
	const [title, setTitle] = React.useState("")
	const [note, setNote] = React.useState("")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])

	const createMutation = useCreateDocumentReviewRequestMutation()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)

	const isValid = title.trim() !== "" && uploadedDocs.length > 0

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!kycVerified || !isValid || createMutation.isPending) return

		try {
			await createMutation.mutateAsync({
				enpId: notary.id,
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
			toast.success("Document sent for review")
			onSubmitted?.()
			router.push("/document-reviews")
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
					Send for REN review — {notary.firstName} {notary.lastName}
				</CardTitle>
			</CardHeader>
			<CardContent>
				<form onSubmit={handleSubmit} className="space-y-4">
					<p className="text-muted-foreground text-xs leading-relaxed">
						Upload your document for review. Your notary will validate it, set the notarial service
						and fee in a quote, and schedule a remote session after you accept.
					</p>

					<div className="space-y-1.5">
						<Label htmlFor="ren-title">Title</Label>
						<Input
							id="ren-title"
							placeholder="e.g. Affidavit of loss, SPA, deed of sale"
							value={title}
							onChange={e => setTitle(e.target.value)}
							autoComplete="off"
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="ren-note">Notes (optional)</Label>
						<Textarea
							id="ren-note"
							placeholder="Anything the notary should know before reviewing…"
							value={note}
							onChange={e => setNote(e.target.value)}
							rows={2}
						/>
					</div>

					<div className="space-y-1.5">
						<Label>Documents</Label>
						<DocumentsUploadStep
							notaryId={notary.id}
							uploaded={uploadedDocs}
							onChange={setUploadedDocs}
						/>
					</div>

					<div className="flex justify-end gap-2 pt-2">
						<Button type="button" variant="outline" onClick={onCancel}>
							Cancel
						</Button>
						<Button type="submit" disabled={!kycVerified || !isValid || createMutation.isPending}>
							{createMutation.isPending ? "Sending…" : "Send for review"}
						</Button>
					</div>
				</form>
			</CardContent>
		</Card>
	)
}
