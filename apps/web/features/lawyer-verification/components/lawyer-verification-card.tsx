"use client"

import * as React from "react"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { openCommissionApplicationFile } from "@/features/enp-commission-application/lib/commission-application-file-actions"
import {
	useSubmitLawyerVerificationMutation,
	useUploadLawyerDocumentMutation,
} from "@/features/lawyer-verification/api/lawyer-verification.hooks"
import {
	LAWYER_DOCUMENT_ACCEPT,
	type LawyerDocumentPurpose,
	validateLawyerDocumentFile,
} from "@/features/lawyer-verification/lib/upload-lawyer-document"

const STATUS_BADGE = {
	pending: { label: "Pending review", variant: "secondary" },
	approved: { label: "Verified Lawyer", variant: "default" },
	rejected: { label: "Rejected", variant: "destructive" },
} as const

interface DocSlot {
	purpose: LawyerDocumentPurpose
	label: string
	fileObjectId: string | null
}

export function LawyerVerificationCard({ profile }: { profile: UserProfile }) {
	const upload = useUploadLawyerDocumentMutation()
	const submit = useSubmitLawyerVerificationMutation()

	const verification = profile.lawyerVerification
	const status = verification?.status ?? "none"
	const badge = status === "none" ? null : STATUS_BADGE[status]
	const canUpload = status !== "pending" && status !== "approved"
	const isSubmitting = submit.isPending

	const docs: DocSlot[] = [
		{
			purpose: "lawyer_ibp_card",
			label: "IBP Membership Card",
			fileObjectId: verification?.ibpCardFileObjectId ?? null,
		},
		{
			purpose: "lawyer_mcle_certificate",
			label: "MCLE Certificate",
			fileObjectId: verification?.mcleCardFileObjectId ?? null,
		},
		{
			purpose: "lawyer_ptr_receipt",
			label: "PTR Receipt",
			fileObjectId: verification?.ptrReceiptFileObjectId ?? null,
		},
	]

	const allUploaded = docs.every(d => d.fileObjectId)

	const handleFileChange = (purpose: LawyerDocumentPurpose, file: File | null) => {
		if (!file) return
		const err = validateLawyerDocumentFile(file)
		if (err) {
			toast.error(err)
			return
		}
		void upload
			.mutateAsync({ file, purpose })
			.then(() => toast.success("Document uploaded"))
			.catch((e: unknown) =>
				toast.error(e instanceof Error ? e.message : "Could not upload document")
			)
	}

	const handleSubmit = () => {
		void submit
			.mutateAsync()
			.then(() => toast.success("Lawyer verification submitted for review"))
			.catch((e: unknown) =>
				toast.error(e instanceof Error ? e.message : "Could not submit verification")
			)
	}

	const viewFile = (fileObjectId: string) => {
		void openCommissionApplicationFile(fileObjectId).catch((e: unknown) =>
			toast.error(e instanceof Error ? e.message : "Could not open document")
		)
	}

	return (
		<Card className="border-border/80 w-full shadow-md">
			<CardHeader className="space-y-1">
				<div className="flex items-center justify-between gap-3">
					<CardTitle className="text-xl">Verify as Lawyer</CardTitle>
					{badge ? <Badge variant={badge.variant}>{badge.label}</Badge> : null}
				</div>
				<CardDescription>
					Upload your IBP membership card, MCLE certificate, and PTR receipt.
					Once an admin verifies them, you become a verified lawyer and can offer
					legal consultations. If you also have a notarial commission, continue
					filling in the ENP fields to become an ENP.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid gap-4">
				{status === "pending" ? (
					<p className="text-muted-foreground text-sm">
						Your documents are being reviewed
						{verification?.submittedAt
							? ` (submitted ${new Date(verification.submittedAt).toLocaleString()})`
							: ""}
						. You can continue with ENP setup while waiting.
					</p>
				) : null}

				{status === "approved" ? (
					<p className="text-sm text-green-600 dark:text-green-400">
						Your lawyer credentials have been verified. You can now offer legal consultations.
					</p>
				) : null}

				{status === "rejected" && verification?.rejectionReason ? (
					<p className="text-destructive text-sm">
						Not approved: {verification.rejectionReason}. Upload corrected documents below.
					</p>
				) : null}

				{canUpload ? (
					<div className="space-y-4">
						{docs.map(doc => (
							<DocumentUploadSlot
								key={doc.purpose}
								doc={doc}
								onFileChange={handleFileChange}
								onViewFile={viewFile}
								isUploading={upload.isPending}
							/>
						))}
					</div>
				) : null}

				{status === "approved" ? (
					<div className="space-y-2">
						{docs.map(doc =>
							doc.fileObjectId ? (
								<div key={doc.purpose} className="flex items-center justify-between">
									<span className="text-sm">{doc.label}</span>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => viewFile(doc.fileObjectId!)}
									>
										View
									</Button>
								</div>
							) : null
						)}
					</div>
				) : null}

				{canUpload ? (
					<div className="flex justify-end pt-2">
						<Button
							type="button"
							onClick={handleSubmit}
							disabled={!allUploaded || isSubmitting || upload.isPending}
						>
							{isSubmitting ? "Submitting…" : "Submit for verification"}
						</Button>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}

function DocumentUploadSlot({
	doc,
	onFileChange,
	onViewFile,
	isUploading,
}: {
	doc: DocSlot
	onFileChange: (purpose: LawyerDocumentPurpose, file: File | null) => void
	onViewFile: (fileObjectId: string) => void
	isUploading: boolean
}) {
	const inputRef = React.useRef<HTMLInputElement>(null)

	return (
		<div className="space-y-1.5">
			<div className="flex items-center justify-between gap-2">
				<Label htmlFor={doc.purpose}>{doc.label}</Label>
				{doc.fileObjectId ? (
					<div className="flex items-center gap-2">
						<Badge variant="outline" className="text-xs">
							Uploaded
						</Badge>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="h-7 text-xs"
							onClick={() => onViewFile(doc.fileObjectId!)}
						>
							View
						</Button>
					</div>
				) : null}
			</div>
			<Input
				ref={inputRef}
				id={doc.purpose}
				type="file"
				accept={LAWYER_DOCUMENT_ACCEPT}
				disabled={isUploading}
				onChange={e => {
					const file = e.target.files?.[0] ?? null
					onFileChange(doc.purpose, file)
					if (inputRef.current) inputRef.current.value = ""
				}}
			/>
			<p className="text-muted-foreground text-xs">PDF, PNG, JPG, or WEBP up to 10MB.</p>
		</div>
	)
}
