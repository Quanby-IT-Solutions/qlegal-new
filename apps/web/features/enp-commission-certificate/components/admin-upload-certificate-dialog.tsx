"use client"

import * as React from "react"
import { Alert02Icon, Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	ADMIN_CERTIFICATE_UPLOAD_CHANGED,
	ADMIN_CERTIFICATE_UPLOAD_REPLACE_REQUIRED,
	ADMIN_CERTIFICATE_UPLOAD_REVOCATION_CLEAR_REQUIRED,
	commissionNotarizationGaps,
	formatCannotNotarizeReason,
	type AdminEnpCommissionCertificate,
	type AdminUploadEnpCommissionCertificateResult,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { useAdminUploadEnpCommissionCertificateMutation } from "@/features/enp-commission-certificate/api/enp-commission-certificate.hooks"
import { formatManilaDateTimePht } from "@/features/enp-commission-certificate/lib/format-manila"
import {
	AdminCertificateUploadError,
	ENP_COMMISSION_CERTIFICATE_ACCEPT,
	validateEnpCommissionCertificateFile,
} from "@/features/enp-commission-certificate/lib/upload-enp-commission-certificate"

/** The status that needs an explicit replace, as the server enforces it. */
function replaceableStatus(row: AdminEnpCommissionCertificate): "pending" | "approved" | null {
	return row.status === "pending" || row.status === "approved" ? row.status : null
}

/**
 * Superadmin uploads a commission certificate for a user; it is approved at once (T-007 scope
 * addition). Only the file is required. A pending or approved certificate is only replaced after
 * the admin ticks the replace confirm, and the request then carries `replace`. While a revocation
 * is active the admin ticks the revocation confirm instead (Ken), and the request carries
 * `clearRevocation` (plus `replace` for a pending replacement). `row` is the live
 * row from the refetched list, so after a `409` the dialog shows the current state.
 */
export function AdminUploadCertificateDialog({
	row,
	onClose,
	onUploaded,
}: {
	row: AdminEnpCommissionCertificate
	onClose: () => void
	onUploaded: (result: AdminUploadEnpCommissionCertificateResult) => void
}) {
	const upload = useAdminUploadEnpCommissionCertificateMutation()
	const fileId = React.useId()
	const hintId = React.useId()
	const errorId = React.useId()
	const replaceLabelId = React.useId()
	const clearLabelId = React.useId()
	const [file, setFile] = React.useState<File | null>(null)
	const [fileError, setFileError] = React.useState<string | null>(null)
	const [serverError, setServerError] = React.useState<string | null>(null)
	const [confirmReplace, setConfirmReplace] = React.useState(false)
	const submitting = React.useRef(false)

	const replaceStatus = replaceableStatus(row)
	const revoked = row.revokedLineage
	// One confirm per upload: a revoked lineage's confirm also covers its pending replacement.
	const needsConfirm = revoked || replaceStatus !== null
	const stillCantNotarize = formatCannotNotarizeReason(commissionNotarizationGaps(row))
	const canSubmit = file !== null && !fileError && (!needsConfirm || confirmReplace)

	const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
		const next = event.target.files?.[0] ?? null
		setServerError(null)
		setFile(next)
		setFileError(next ? validateEnpCommissionCertificateFile(next) : null)
	}

	const onSubmit = (event: React.FormEvent) => {
		event.preventDefault()
		if (!file || !canSubmit || submitting.current) return
		submitting.current = true
		setServerError(null)
		upload.mutate(
			{
				userId: row.userId,
				file,
				replace: replaceStatus !== null && confirmReplace,
				clearRevocation: revoked && confirmReplace,
				expectedRevision: row.revision,
			},
			{
				onSuccess: result => onUploaded(result),
				onError: error => {
					if (error instanceof AdminCertificateUploadError) {
						if (error.code === ADMIN_CERTIFICATE_UPLOAD_REPLACE_REQUIRED) setConfirmReplace(false)
						if (error.code === ADMIN_CERTIFICATE_UPLOAD_REVOCATION_CLEAR_REQUIRED) {
							setConfirmReplace(false)
						}
						if (error.code === ADMIN_CERTIFICATE_UPLOAD_CHANGED) setConfirmReplace(false)
					}
					setServerError(error.message || "Couldn't upload the certificate. Try again.")
				},
				onSettled: () => {
					submitting.current = false
				},
			}
		)
	}

	return (
		<Dialog
			open
			onOpenChange={open => {
				if (!open && !upload.isPending) onClose()
			}}
		>
			<DialogContent className="sm:max-w-lg">
				<form onSubmit={onSubmit} noValidate className="space-y-4">
					<DialogHeader>
						<DialogTitle>Upload certificate for {row.fullName}</DialogTitle>
						<DialogDescription>
							It&apos;s approved as soon as it uploads. {row.fullName} gets an email and a dashboard
							notice.
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-2">
						<Label htmlFor={fileId}>Commission status certificate</Label>
						<Input
							id={fileId}
							type="file"
							accept={ENP_COMMISSION_CERTIFICATE_ACCEPT}
							onChange={onFileChange}
							disabled={upload.isPending}
							aria-describedby={fileError ? `${hintId} ${errorId}` : hintId}
							aria-invalid={fileError ? true : undefined}
							className="border-muted-foreground/60"
						/>
						<p id={hintId} className="text-muted-foreground text-xs">
							PDF, PNG, JPG or WEBP, up to 10MB.
						</p>
						{fileError ? (
							<p id={errorId} role="alert" className="text-sm text-red-700 dark:text-red-300">
								{fileError}
							</p>
						) : null}
					</div>

					{revoked ? (
						<div
							data-testid="admin-upload-revoked-confirm"
							className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm"
						>
							<p className="flex items-center gap-2 font-medium text-amber-800 dark:text-amber-200">
								<HugeiconsIcon icon={Alert02Icon} className="size-4 shrink-0" strokeWidth={1.8} />
								Approve a new certificate for a revoked ENP?
							</p>
							<p className="text-muted-foreground mt-1">
								{row.fullName}&apos;s certificate was revoked
								{row.revokedAt ? ` ${formatManilaDateTimePht(row.revokedAt)}` : ""}.
								{replaceStatus === "pending"
									? ` Uploading also replaces the pending replacement${row.submittedAt ? `, submitted ${formatManilaDateTimePht(row.submittedAt)}` : ""}.`
									: ""}{" "}
								The new file is approved right away and the revocation is cleared, like a superadmin
								re-approval. The revocation stays in history.
							</p>
							<label className="mt-2 flex items-center gap-2">
								<Checkbox
									checked={confirmReplace}
									onCheckedChange={checked => setConfirmReplace(checked === true)}
									disabled={upload.isPending}
									aria-labelledby={clearLabelId}
								/>
								<span id={clearLabelId}>I understand this clears the revocation</span>
							</label>
						</div>
					) : replaceStatus ? (
						<div
							data-testid="admin-upload-replace-confirm"
							className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm"
						>
							<p className="flex items-center gap-2 font-medium text-amber-800 dark:text-amber-200">
								<HugeiconsIcon icon={Alert02Icon} className="size-4 shrink-0" strokeWidth={1.8} />
								Replace the {replaceStatus} certificate?
							</p>
							<p className="text-muted-foreground mt-1">
								{row.fullName} already has{" "}
								{replaceStatus === "approved" ? "an approved" : "a pending"} certificate
								{row.submittedAt ? `, submitted ${formatManilaDateTimePht(row.submittedAt)}` : ""}.
								Uploading replaces it, and the new file is approved right away. The audit log keeps
								the replaced file.
							</p>
							<label className="mt-2 flex items-center gap-2">
								<Checkbox
									checked={confirmReplace}
									onCheckedChange={checked => setConfirmReplace(checked === true)}
									disabled={upload.isPending}
									aria-labelledby={replaceLabelId}
								/>
								<span id={replaceLabelId}>Replace the current certificate</span>
							</label>
						</div>
					) : null}

					{stillCantNotarize ? (
						<p data-testid="admin-upload-still-paused" className="text-sm">
							They&apos;ll show as approved but notarization stays paused.{" "}
							<span className="font-medium text-amber-700 dark:text-amber-400">
								{stillCantNotarize}.
							</span>
						</p>
					) : null}

					{serverError ? (
						<p role="alert" className="text-sm text-red-700 dark:text-red-300">
							{serverError}
						</p>
					) : null}

					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose} disabled={upload.isPending}>
							Cancel
						</Button>
						<Button type="submit" disabled={!canSubmit || upload.isPending}>
							<HugeiconsIcon icon={Upload04Icon} data-icon="inline-start" strokeWidth={1.8} />
							{upload.isPending
								? "Uploading…"
								: replaceStatus && !revoked
									? "Replace and approve"
									: "Upload and approve"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
