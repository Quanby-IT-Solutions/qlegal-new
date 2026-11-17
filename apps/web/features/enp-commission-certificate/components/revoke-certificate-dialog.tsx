"use client"

import * as React from "react"
import { Alert02Icon, Loading03Icon, UserBlock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	COMMISSION_CERTIFICATE_REASON_MAX,
	type AdminEnpCommissionCertificate,
} from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogMedia,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { useRevokeEnpCommissionCertificateMutation } from "@/features/enp-commission-certificate/api/enp-commission-certificate.hooks"
import {
	formatManilaAdminDate,
	formatManilaAdminDateTime,
} from "@/features/enp-commission-certificate/lib/format-manila"
import { readOrpcErrorInfo } from "@/features/enp-commission-certificate/lib/orpc-error-info"

const STATUS_WORDS: Record<string, string> = {
	pending: "Pending",
	rejected: "Rejected",
	revoked: "Revoked",
	approved: "Approved",
}

type Phase = { kind: "editing" } | { kind: "failed" } | { kind: "stale" }

/**
 * Superadmin-only confirmation for revoking an approved certificate (T-007 design §5). `row` is
 * the live row from the refetched list, so after a stale conflict the context box shows the
 * current approval. The reason is kept across failures while the dialog stays open.
 */
export function RevokeCertificateDialog({
	row,
	onClose,
	onView,
	onRevoked,
}: {
	row: AdminEnpCommissionCertificate
	onClose: () => void
	onView: (fileObjectId: string | null) => void
	onRevoked: (row: AdminEnpCommissionCertificate) => void
}) {
	const revoke = useRevokeEnpCommissionCertificateMutation()
	const [reason, setReason] = React.useState("")
	const [touched, setTouched] = React.useState(false)
	const [phase, setPhase] = React.useState<Phase>({ kind: "editing" })
	const [expectedRevision, setExpectedRevision] = React.useState(row.revision)
	const submitting = React.useRef(false)
	const reasonRef = React.useRef<HTMLTextAreaElement>(null)
	const failureRef = React.useRef<HTMLDivElement>(null)
	const ids = React.useId()
	const helperId = `${ids}-helper`
	const counterId = `${ids}-counter`
	const errorId = `${ids}-error`

	const trimmedLength = reason.trim().length
	const tooLong = trimmedLength > COMMISSION_CERTIFICATE_REASON_MAX
	const blank = trimmedLength === 0
	const fieldError = tooLong
		? "Keep the reason to 500 characters or fewer."
		: blank && touched
			? "Enter a reason. Spaces alone don't count."
			: null
	const pending = revoke.isPending

	React.useEffect(() => {
		if (phase.kind === "failed") failureRef.current?.focus()
	}, [phase])

	const close = () => {
		if (submitting.current) return
		onClose()
	}

	const submit = () => {
		setTouched(true)
		if (submitting.current || blank || tooLong) return
		submitting.current = true
		revoke.mutate(
			{ userId: row.userId, reason: reason.trim(), expectedRevision },
			{
				onSuccess: updated => {
					submitting.current = false
					onRevoked(updated)
					onClose()
				},
				onError: error => {
					submitting.current = false
					const { code, data } = readOrpcErrorInfo(error)
					if (code === "CONFLICT") {
						const currentStatus =
							typeof data?.currentStatus === "string" ? data.currentStatus : undefined
						const currentRevision =
							typeof data?.currentRevision === "string" ? data.currentRevision : undefined
						if (currentStatus === "approved" && currentRevision) {
							setExpectedRevision(currentRevision)
							setPhase({ kind: "stale" })
							return
						}
						if (currentStatus === "revoked") {
							toast.error("Already revoked", {
								description: "Someone revoked this certificate first. The list has been refreshed.",
							})
						} else {
							toast.error("This certificate is no longer approved", {
								description: `Its status is now ${STATUS_WORDS[currentStatus ?? ""] ?? "different"}, so it can't be revoked. The list has been refreshed.`,
							})
						}
						onClose()
						return
					}
					if (code === "NOT_FOUND") {
						toast.error("This certificate record no longer exists. The list has been refreshed.")
						onClose()
						return
					}
					if (code === "FORBIDDEN") {
						toast.error("You can't revoke certificates", {
							description: "Only superadmins can do this. Ask a superadmin for help.",
						})
						onClose()
						return
					}
					setPhase({ kind: "failed" })
				},
			}
		)
	}

	return (
		<AlertDialog
			open
			onOpenChange={next => {
				if (!next) close()
			}}
		>
			<AlertDialogContent className="sm:max-w-lg" initialFocus={reasonRef}>
				<AlertDialogHeader>
					<AlertDialogMedia className="bg-red-500/10 text-red-700 dark:text-red-300">
						<HugeiconsIcon icon={UserBlock01Icon} strokeWidth={1.8} />
					</AlertDialogMedia>
					<AlertDialogTitle>Revoke commission certificate?</AlertDialogTitle>
					<AlertDialogDescription>
						This removes platform approval for notarization. The ENP will see your reason. Existing
						records will not be deleted.
					</AlertDialogDescription>
				</AlertDialogHeader>

				<dl className="bg-muted/40 grid gap-2 rounded-lg border p-3 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-4">
					<dt className="text-muted-foreground">Professional</dt>
					<dd className="min-w-0 break-words">
						{row.fullName} · {row.email}
					</dd>
					<dt className="text-muted-foreground">NPN</dt>
					<dd>{row.npnCommissionNo ?? "Not on file"}</dd>
					<dt className="text-muted-foreground">Certificate</dt>
					<dd className="flex flex-wrap items-center gap-x-2">
						<span>
							Approved {formatManilaAdminDate(row.reviewedAt)}
							{row.reviewedByEmail ? ` by ${row.reviewedByEmail}` : ""}
						</span>
						<Button
							type="button"
							variant="link"
							size="sm"
							className="h-auto p-0"
							disabled={!row.fileObjectId}
							onClick={() => onView(row.fileObjectId)}
						>
							View file
						</Button>
					</dd>
				</dl>

				<div className="flex gap-2 rounded-lg bg-amber-500/10 p-3 text-sm">
					<HugeiconsIcon
						icon={Alert02Icon}
						className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400"
						strokeWidth={1.8}
					/>
					<p>
						<strong>Notarization and new room admission will be frozen.</strong> Existing records
						remain; no automatic refunds or cancellations. Consultations aren&apos;t affected.
					</p>
				</div>

				{phase.kind === "stale" ? (
					<div
						role="status"
						className="rounded-lg border border-sky-500/40 bg-sky-500/10 p-3 text-sm text-sky-900 dark:text-sky-200"
					>
						<strong>This certificate changed since you opened this dialog.</strong> A replacement
						file was approved at {formatManilaAdminDateTime(row.reviewedAt)}. Check the details
						above, then confirm again. Your reason is kept.
					</div>
				) : null}

				{phase.kind === "failed" ? (
					<div
						ref={failureRef}
						role="alert"
						tabIndex={-1}
						className="bg-destructive/10 dark:bg-destructive/20 rounded-lg p-3 text-sm text-red-700 outline-none dark:text-red-300"
					>
						<strong>Couldn&apos;t revoke the certificate.</strong> Check your connection and try
						again. Nothing was changed.
					</div>
				) : null}

				<div className="space-y-1.5">
					<Label htmlFor={`${ids}-reason`}>Reason (the ENP will see this)</Label>
					<Textarea
						id={`${ids}-reason`}
						ref={reasonRef}
						value={reason}
						disabled={pending}
						onChange={event => setReason(event.target.value)}
						onBlur={() => setTouched(true)}
						placeholder="e.g. Certificate does not match the Supreme Court record"
						aria-invalid={fieldError ? true : undefined}
						aria-describedby={`${fieldError ? errorId : helperId} ${counterId}`}
						className="border-muted-foreground/60 min-h-24"
					/>
					<div className="flex items-start justify-between gap-3 text-xs">
						{fieldError ? (
							<p id={errorId} className="font-medium text-red-700 dark:text-red-300">
								{fieldError}
							</p>
						) : (
							<p id={helperId} className="text-muted-foreground">
								Plain text, 1 to 500 characters.
							</p>
						)}
						<p
							id={counterId}
							aria-live="polite"
							className={cn(
								"shrink-0 tabular-nums",
								tooLong ? "font-semibold text-red-700 dark:text-red-300" : "text-muted-foreground"
							)}
						>
							{trimmedLength}/{COMMISSION_CERTIFICATE_REASON_MAX}
						</p>
					</div>
				</div>

				<AlertDialogFooter>
					<AlertDialogCancel disabled={pending} className="max-sm:h-11">
						Cancel
					</AlertDialogCancel>
					<Button
						type="button"
						disabled={pending || blank || tooLong}
						onClick={submit}
						className="bg-destructive hover:bg-destructive/90 focus-visible:border-ring focus-visible:ring-ring/50 text-white max-sm:h-11"
					>
						{pending ? (
							<>
								<HugeiconsIcon
									icon={Loading03Icon}
									data-icon="inline-start"
									className="motion-safe:animate-spin"
									strokeWidth={1.8}
								/>
								Revoking…
							</>
						) : (
							"Revoke certificate"
						)}
					</Button>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
