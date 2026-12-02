"use client"

import * as React from "react"
import { UserBlock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/core/components/ui/alert-dialog"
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
import {
	useCancelPendingEnpCommissionCertificateMutation,
	useUploadEnpCommissionCertificateMutation,
} from "@/features/enp-commission-certificate/api/enp-commission-certificate.hooks"
import { EnpCommissionCertificateFileActions } from "@/features/enp-commission-certificate/components/enp-commission-certificate-file-actions"
import { EnpCommissionRevokedNotice } from "@/features/enp-commission-certificate/components/enp-commission-revoked-notice"
import {
	formatManilaDateTimePht,
	formatManilaDay,
} from "@/features/enp-commission-certificate/lib/format-manila"
import {
	ENP_COMMISSION_CERTIFICATE_ACCEPT,
	validateEnpCommissionCertificateFile,
} from "@/features/enp-commission-certificate/lib/upload-enp-commission-certificate"

const STATUS_BADGE = {
	pending: { label: "Pending review", variant: "secondary" },
	approved: { label: "Approved", variant: "default" },
	rejected: { label: "Rejected", variant: "destructive" },
	revoked: { label: "Revoked", variant: "destructive" },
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
	const cancelPending = useCancelPendingEnpCommissionCertificateMutation()
	const inputRef = React.useRef<HTMLInputElement>(null)
	const [file, setFile] = React.useState<File | null>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [cancelOpen, setCancelOpen] = React.useState(false)

	const certificate = profile.enpCommissionCertificate
	const status = certificate?.status ?? "none"
	// `profile.role` can remain `enp` while the account is still waiting for an
	// approved commission certificate. The computed badge is the source of truth
	// for whether the certificate is already approved and on file.
	const isEnp = profile.accountRoleBadge === "enp"
	const badge = status === "none" ? null : STATUS_BADGE[status]
	// Block only while Superadmin is reviewing. Approved ENPs may replace the file
	// (e.g. storage recovery) without losing approval; rejected/none can submit anew.
	const canUpload = status !== "pending"
	// Active revocation marker (T-007): present while revoked, and while a replacement is pending
	// or rejected, until a superadmin re-approves.
	const revocation = certificate?.revocation ?? null
	const revokedDescription =
		status === "revoked"
			? `Your platform approval was revoked on ${formatManilaDay(revocation?.revokedAt ?? null)}. Upload a replacement certificate for review by the ${brand.shortName} team.`
			: status === "pending" && revocation
				? `Your earlier approval was revoked. Your replacement is waiting for review by the ${brand.shortName} team.`
				: null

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
			.then(result => {
				toast.success(
					result.status === "approved"
						? "Certificate replaced on file"
						: "Certificate submitted for review"
				)
				setFile(null)
				if (inputRef.current) inputRef.current.value = ""
			})
			.catch((e: unknown) =>
				setError(e instanceof Error ? e.message : "Could not upload your certificate")
			)
	}

	const card = (
		<Card
			id={revocation ? undefined : "profile-commission-certificate"}
			className="border-border/80 w-full scroll-mt-24 shadow-md"
		>
			<CardHeader className="space-y-1">
				<div className="flex items-center justify-between gap-3">
					<CardTitle className="text-xl">{title}</CardTitle>
					{badge ? (
						<Badge variant={badge.variant}>
							{status === "revoked" ? (
								<HugeiconsIcon icon={UserBlock01Icon} data-icon="inline-start" strokeWidth={1.8} />
							) : null}
							{badge.label}
						</Badge>
					) : null}
				</div>
				<CardDescription>
					{revokedDescription
						? revokedDescription
						: description && !isEnp
							? description
							: status === "approved"
								? "Your Supreme Court ENP Commission Certificate is on file. View or download it below, or upload a replacement if the file needs to be refreshed."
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
							? ` on ${formatManilaDateTimePht(certificate.submittedAt)}`
							: ""}
						. It is pending review by the {brand.shortName} team.
					</p>
				) : null}
				{status === "approved" && certificate?.uploadedForYouAt ? (
					<p data-testid="certificate-uploaded-for-you" className="text-muted-foreground text-sm">
						The {brand.shortName} team uploaded and approved this certificate for you on{" "}
						{formatManilaDateTimePht(certificate.uploadedForYouAt)}.
					</p>
				) : null}
				{status === "rejected" && certificate?.rejectionReason ? (
					<p className="text-sm text-red-700 dark:text-red-300">
						Not approved: {certificate.rejectionReason}. Upload a corrected certificate below.
					</p>
				) : null}
				{canUpload ? (
					<div className="space-y-2">
						<Label htmlFor="commission-certificate">
							{status === "approved"
								? "Replace commission status certificate"
								: revocation
									? "Replacement commission status certificate"
									: "Commission status certificate"}
						</Label>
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
				{error ? <p className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}
				<div className="flex flex-wrap items-center justify-end gap-3">
					{certificate?.fileObjectId ? (
						<EnpCommissionCertificateFileActions fileObjectId={certificate.fileObjectId} />
					) : null}
					{status === "pending" ? (
						<AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
							<AlertDialogTrigger
								render={
									<Button
										type="button"
										variant="outline"
										disabled={cancelPending.isPending}
									>
										Cancel
									</Button>
								}
							/>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle>Cancel certificate review?</AlertDialogTitle>
									<AlertDialogDescription>
										This withdraws your pending submission. The {brand.shortName} team will not
										review this file, and you can upload a different certificate afterward.
									</AlertDialogDescription>
								</AlertDialogHeader>
								<AlertDialogFooter>
									<AlertDialogCancel>Keep pending</AlertDialogCancel>
									<AlertDialogAction
										variant="destructive"
										disabled={cancelPending.isPending}
										onClick={() => {
											void cancelPending
												.mutateAsync()
												.then(() => {
													setCancelOpen(false)
													toast.success("Certificate submission cancelled")
												})
												.catch((e: unknown) => {
													const msg =
														e instanceof Error
															? e.message
															: "Could not cancel the submission. Try again."
													toast.error(msg)
												})
										}}
									>
										{cancelPending.isPending ? "Cancelling…" : "Yes, cancel submission"}
									</AlertDialogAction>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>
					) : null}
					{canUpload ? (
						<Button
							type="button"
							onClick={submit}
							disabled={!file || Boolean(error) || upload.isPending}
						>
							{upload.isPending
								? "Uploading…"
								: status === "approved"
									? "Replace certificate"
									: "Submit for review"}
						</Button>
					) : null}
				</div>
			</CardContent>
		</Card>
	)
	if (!revocation) return card
	// With an active revocation the notice sits directly above the card, and the focus target
	// (`/profile?focus=commission-certificate`) wraps both.
	return (
		<div id="profile-commission-certificate" className="flex w-full scroll-mt-24 flex-col gap-4">
			<EnpCommissionRevokedNotice profile={profile} placement="profile" />
			{card}
		</div>
	)
}
