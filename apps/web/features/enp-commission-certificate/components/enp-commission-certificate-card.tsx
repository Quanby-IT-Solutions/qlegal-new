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
import { useUploadEnpCommissionCertificateMutation } from "@/features/enp-commission-certificate/api/enp-commission-certificate.hooks"
import { EnpCommissionCertificateFileActions } from "@/features/enp-commission-certificate/components/enp-commission-certificate-file-actions"
import {
	ENP_COMMISSION_CERTIFICATE_ACCEPT,
	validateEnpCommissionCertificateFile,
} from "@/features/enp-commission-certificate/lib/upload-enp-commission-certificate"

const STATUS_BADGE = {
	pending: { label: "Pending review", variant: "secondary" },
	approved: { label: "Approved", variant: "default" },
	rejected: { label: "Rejected", variant: "destructive" },
} as const

export function EnpCommissionCertificateCard({
	profile,
	title = "Supreme Court commission certificate",
	description,
}: {
	profile: UserProfile
	title?: string
	description?: string
}) {
	const upload = useUploadEnpCommissionCertificateMutation()
	const inputRef = React.useRef<HTMLInputElement>(null)
	const [file, setFile] = React.useState<File | null>(null)
	const [error, setError] = React.useState<string | null>(null)

	const certificate = profile.enpCommissionCertificate
	const status = certificate?.status ?? "none"
	// `profile.role` can remain `enp` while the account is still waiting for an
	// approved commission certificate. The computed badge is the source of truth
	// for whether the certificate is already approved and on file.
	const isEnp = profile.accountRoleBadge === "enp"
	// A rejected upload stays on file but must be replaceable.
	const hasExistingCertificate =
		(Boolean(certificate?.fileObjectId) && status !== "rejected") ||
		status === "approved" ||
		profile.certificateStatus === "active" ||
		Boolean(profile.certificateId) ||
		(Boolean(profile.commissionNumber?.trim()) && Boolean(profile.commissionExpiry))
	const badge = status === "none" ? null : STATUS_BADGE[status]
	// `hasExistingCertificate` already covers status === "approved".
	const canUpload = !isEnp && !hasExistingCertificate && status !== "pending"

	if (isEnp && !certificate?.fileObjectId) return null
	if (!isEnp && hasExistingCertificate && !certificate?.fileObjectId && status === "none") {
		return null
	}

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

	return (
		<Card
			id="profile-commission-certificate"
			className="border-border/80 w-full scroll-mt-24 shadow-md"
		>
			<CardHeader className="space-y-1">
				<div className="flex items-center justify-between gap-3">
					<CardTitle className="text-xl">{title}</CardTitle>
					{badge ? <Badge variant={badge.variant}>{badge.label}</Badge> : null}
				</div>
				<CardDescription>
					{description && !isEnp
						? description
						: isEnp
							? "Your Supreme Court ENP Commission Certificate is on file. View or download it below."
							: "Keep your current Supreme Court ENP Commission Certificate on file. You can view or download the certificate below, or upload a replacement when needed."}
				</CardDescription>
			</CardHeader>
			<CardContent className="grid gap-4">
				{status === "pending" ? (
					<p className="text-muted-foreground text-sm">
						We received your certificate
						{certificate?.submittedAt
							? ` on ${new Date(certificate.submittedAt).toLocaleString()}`
							: ""}
						. It is pending Superadmin review.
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
						<EnpCommissionCertificateFileActions fileObjectId={certificate.fileObjectId} />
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
