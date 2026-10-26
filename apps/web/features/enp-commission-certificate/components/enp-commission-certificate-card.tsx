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
import { useUploadEnpCommissionCertificateMutation } from "@/features/enp-commission-certificate/api/enp-commission-certificate.hooks"
import {
	ENP_COMMISSION_CERTIFICATE_ACCEPT,
	validateEnpCommissionCertificateFile,
} from "@/features/enp-commission-certificate/lib/upload-enp-commission-certificate"

const STATUS_BADGE = {
	pending: { label: "Pending review", variant: "secondary" },
	approved: { label: "Approved", variant: "default" },
	rejected: { label: "Rejected", variant: "destructive" },
} as const

export function EnpCommissionCertificateCard({ profile }: { profile: UserProfile }) {
	const upload = useUploadEnpCommissionCertificateMutation()
	const inputRef = React.useRef<HTMLInputElement>(null)
	const [file, setFile] = React.useState<File | null>(null)
	const [error, setError] = React.useState<string | null>(null)

	const certificate = profile.enpCommissionCertificate
	const status = certificate?.status ?? "none"
	const badge = status === "none" ? null : STATUS_BADGE[status]
	const canUpload = status !== "pending" && status !== "approved"

	const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
		const next = event.target.files?.[0] ?? null
		setError(next ? validateEnpCommissionCertificateFile(next) : null)
		setFile(next)
	}

	const submit = () => {
		if (!file) {
			setError("Choose your commission status certificate first.")
			return
		}
		void upload
			.mutateAsync(file)
			.then(() => {
				toast.success("Certificate submitted for review")
				setFile(null)
				if (inputRef.current) inputRef.current.value = ""
			})
			.catch((e: unknown) =>
				setError(e instanceof Error ? e.message : "Could not upload your certificate")
			)
	}

	const viewUploaded = () => {
		if (!certificate?.fileObjectId) return
		void openCommissionApplicationFile(certificate.fileObjectId).catch((e: unknown) =>
			toast.error(e instanceof Error ? e.message : "Could not open your certificate")
		)
	}

	return (
		<Card
			id="profile-commission-certificate"
			className="border-border/80 w-full scroll-mt-24 shadow-md"
		>
			<CardHeader className="space-y-1">
				<div className="flex items-center justify-between gap-3">
					<CardTitle className="text-xl">Commission certificate required</CardTitle>
					{badge ? <Badge variant={badge.variant}>{badge.label}</Badge> : null}
				</div>
				<CardDescription>
					To protect the privacy and integrity of electronic notarization, every ENP must keep a
					current Supreme Court ENP Commission Certificate on file. Upload your certificate (PDF or
					photo) for Superadmin review. Existing ENPs who have not submitted one must complete this
					step before they can notarize again.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid gap-4">
				{status === "pending" ? (
					<p className="text-muted-foreground text-sm">
						We received your certificate
						{certificate?.submittedAt
							? ` on ${new Date(certificate.submittedAt).toLocaleString()}`
							: ""}
						. Notarization will be available after Superadmin approval.
					</p>
				) : null}
				{status === "rejected" && certificate?.rejectionReason ? (
					<p className="text-destructive text-sm">
						Not approved: {certificate.rejectionReason}. Upload a corrected certificate below.
					</p>
				) : null}
				{canUpload ? (
					<div className="space-y-2">
						<Label htmlFor="commission-certificate">Commission status certificate</Label>
						<Input
							ref={inputRef}
							id="commission-certificate"
							type="file"
							accept={ENP_COMMISSION_CERTIFICATE_ACCEPT}
							onChange={onFileChange}
							disabled={upload.isPending}
						/>
						<p className="text-muted-foreground text-xs">PDF, PNG, JPG, or WEBP up to 10MB.</p>
					</div>
				) : null}
				{error ? <p className="text-destructive text-sm">{error}</p> : null}
				<div className="flex flex-wrap items-center justify-end gap-3">
					{certificate?.fileObjectId ? (
						<Button type="button" variant="outline" onClick={viewUploaded}>
							View uploaded certificate
						</Button>
					) : null}
					{canUpload ? (
						<Button
							type="button"
							onClick={submit}
							disabled={!file || Boolean(error) || upload.isPending}
						>
							{upload.isPending ? "Uploading…" : "Submit for review"}
						</Button>
					) : null}
				</div>
			</CardContent>
		</Card>
	)
}
