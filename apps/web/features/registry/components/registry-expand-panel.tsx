"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Copy01Icon, Download04FreeIcons, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { IEN_ATTESTATION_ROLE_LABELS, type EnbAccessRequest } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	downloadNotarizedPdfFromApiUrl,
	notifyNotarizedPdfOpenFailure,
	registryNotarizedPdfFetchOptions,
	viewNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { QsignVerificationTrail } from "@/features/document-verification/qsign/components/qsign-verification-trail"
import { QsignViewSettingControl } from "@/features/document-verification/qsign/components/qsign-view-setting-control"
import { RevisedBadge } from "@/features/notarized-revisions/components/revised-badge"
import { env } from "@/env"

import {
	useRegistryRefreshNotarizedDocumentMutation,
	useVoidRegistryActMutation,
} from "../api/registry.hooks"
import {
	displayDocNo,
	displayEntryNumber,
	formatLedgerEnpRemarks,
	isCancelledRegistryAct,
	notarizedPdfDownloadFilename,
	registryActCanOpenNotarizedPdf,
	REGISTRY_SC_ENVIRONMENT_LABELS,
	type RegistryAct,
} from "../lib/fixtures"
import { useRegistryReadOnly } from "../lib/registry-acting-enp-context"
import { formatRegistryDateTime, formatRegistryShortDate } from "../lib/format-registry-date-time"
import { formatRegistryScreenFee } from "../lib/format-registry-fees-charged"
import { partyIdLines } from "../lib/party-id-lines"
import {
	buildRenotarizationHandoffPayload,
	cancelledSiblingActsForRenotarization,
	setPendingRenotarizationHandoff,
} from "../lib/renotarization-handoff"
import { scNotarialActLabel, scNotarizationMode } from "../lib/sc-notarial-act-labels"
import { EnbSignaturePreview } from "./enb-signature-preview"
import { ProtestProceedingsForm } from "./protest-proceedings-form"
import {
	RegistryStorageStatusBadge,
	RegistryUpgradeStorageButton,
} from "./registry-storage-controls"

function copyToClipboard(value: string, label: string) {
	void navigator.clipboard.writeText(value)
	toast.success(`${label} copied`)
}

function DetailRow({
	label,
	value,
	className,
}: {
	label: string
	value: string
	className?: string
}) {
	return (
		<div className={cn("min-w-0 space-y-0.5", className)}>
			<p className="text-muted-foreground text-xs">{label}</p>
			<p className="whitespace-pre-line break-words text-sm font-medium leading-relaxed">{value}</p>
		</div>
	)
}

function IdRow({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0 space-y-1">
			<p className="text-muted-foreground text-xs">{label}</p>
			<div className="flex min-w-0 flex-wrap items-center gap-2">
				<code className="bg-muted wrap-break-word max-w-full rounded px-2 py-1 font-mono text-xs">
					{value}
				</code>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="text-muted-foreground h-7 shrink-0 px-2 text-xs"
					onClick={() => copyToClipboard(value, label)}
				>
					<HugeiconsIcon icon={Copy01Icon} className="mr-1 size-3" />
					Copy
				</Button>
			</div>
		</div>
	)
}

function accessOutcomeBadge(outcome: EnbAccessRequest["outcome"]) {
	if (outcome === "granted") return <Badge className="text-[0.625rem]">Granted</Badge>
	if (outcome === "refused")
		return (
			<Badge variant="destructive" className="text-[0.625rem]">
				Refused
			</Badge>
		)
	return (
		<Badge variant="outline" className="text-[0.625rem]">
			Pending
		</Badge>
	)
}

export function RegistryExpandPanel({
	act,
	acts = [],
	accessRequests = [],
	onReviewAccessRequest,
	onClose,
	variant = "inline",
}: {
	act: RegistryAct
	/** Full registry list used to collect same-appointment siblings for renotarization. */
	acts?: readonly RegistryAct[]
	accessRequests?: EnbAccessRequest[]
	onReviewAccessRequest?: (request: EnbAccessRequest) => void
	/** Close the enclosing detail dialog before navigating away. */
	onClose?: () => void
	/** `dialog` drops the nested page chrome used for the old table expand. */
	variant?: "inline" | "dialog"
}) {
	const router = useRouter()
	const refreshNotarizedDocument = useRegistryRefreshNotarizedDocumentMutation()
	const voidActMutation = useVoidRegistryActMutation()
	// Secretaries view the entry only: no void, renotarization, protest edits, refresh or settings.
	const readOnly = useRegistryReadOnly()
	const [documentCode, setDocumentCode] = useState<string | null>(act.documentCode)
	const [openingPdf, setOpeningPdf] = useState(false)
	const [voidConfirmOpen, setVoidConfirmOpen] = useState(false)
	const [trailOpen, setTrailOpen] = useState(false)
	const [voidReason, setVoidReason] = useState("")

	useEffect(() => {
		setDocumentCode(act.documentCode)
	}, [act.id, act.documentCode])

	useEffect(() => {
		if (!voidConfirmOpen) return
		setVoidReason(act.voidRequestReason?.trim() || act.voidReason?.trim() || "")
	}, [voidConfirmOpen, act.voidRequestReason, act.voidReason])

	const scActLabel = scNotarialActLabel(act.actType)
	const scMode = scNotarizationMode(act.sessionMode)
	const principalNames =
		act.principals.length > 0 ? act.principals.map(p => p.name).join(", ") : "—"
	const witnessNames = act.witnesses.length > 0 ? act.witnesses.join(", ") : "None"
	const principalIdLines = partyIdLines(act, "principal")
	const witnessIdLines = partyIdLines(act, "witness")
	const bookPage = (() => {
		const doc = displayDocNo(act)
		const page = act.pageNo?.trim()
		const book = act.bookNo?.trim()
		const parts = [`Doc ${doc}`]
		if (page) parts.push(`Page ${page}`)
		if (book) parts.push(`Book ${book}`)
		return parts.length > 1 ? parts.join(" · ") : "—"
	})()
	const hasEnbSignatures = act.principalEnbSignatures.length > 0
	const hasIenAttestations = act.ienNotarialAttestations.length > 0
	const isVoid = act.completionStatus === "void"
	const canMarkVoid = act.completionStatus === "completed"
	const isCancelled = isCancelledRegistryAct(act)
	const cancelRemarks =
		act.appointmentCancelReason?.trim() ||
		(isCancelled ? act.incompleteReason?.trim() || null : null)
	const hasPendingVoidRequest = Boolean(
		canMarkVoid && !isVoid && act.voidRequestReason?.trim() && act.voidRequestedAt
	)
	const trimmedVoidReason = voidReason.trim()
	const canConfirmVoid = trimmedVoidReason.length > 0 && !voidActMutation.isPending

	const meetingDocId = act.documentFileObjectId?.trim() || ""
	const canProxyNotarizedPdf = Boolean(meetingDocId)
	const storedUrl = act.documentUrl.trim()
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const viewHref = `${apiBase}/v1/registry/acts/${act.id}/notarized-pdf`
	const downloadHref = `${viewHref}?download=1`
	const downloadName = notarizedPdfDownloadFilename(act)
	const voidAttachmentId = act.voidRequestAttachmentFileId?.trim() || ""
	const voidAttachmentLink = voidAttachmentId ? (
		<a
			href={`${apiBase}/v1/files/${encodeURIComponent(voidAttachmentId)}`}
			target="_blank"
			rel="noopener noreferrer"
			className="text-primary text-xs font-medium underline underline-offset-2"
		>
			View attachment (PDF)
		</a>
	) : null

	const handleVoidAct = async () => {
		if (isVoid || !canMarkVoid || !canConfirmVoid) return
		try {
			await voidActMutation.mutateAsync({ actId: act.id, reason: trimmedVoidReason })
			setVoidConfirmOpen(false)
			toast.success("Entry marked as void")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not void this entry")
		}
	}

	// QuickSign seals carry our own verification code; DocOnChain acts keep the refresh path.
	const qsignCode = act.qsignVerificationCode?.trim() || null
	const qsignVerifyHref = qsignCode
		? `/verify/document/${encodeURIComponent(qsignCode)}?via=enb`
		: null
	const shownCode = qsignCode ?? documentCode

	const loadVerificationCode = async () => {
		if (qsignCode) {
			copyToClipboard(qsignCode, "Verification code")
			return
		}
		if (documentCode?.trim()) {
			copyToClipboard(documentCode.trim(), "Verification code")
			return
		}
		try {
			const result = await refreshNotarizedDocument.mutateAsync(act.id)
			const code = result.documentCode?.trim() || null
			setDocumentCode(code)
			if (code) {
				toast.success("Verification code loaded")
			} else {
				toast.error("No verification code is available for this document yet")
			}
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Failed to load verification code")
		}
	}

	const handleViewPdf = async () => {
		if (canProxyNotarizedPdf) {
			setOpeningPdf(true)
			try {
				await viewNotarizedPdfFromApiUrl(viewHref, registryNotarizedPdfFetchOptions)
			} catch (e) {
				notifyNotarizedPdfOpenFailure(e)
			} finally {
				setOpeningPdf(false)
			}
			return
		}
		if (storedUrl) {
			window.open(storedUrl, "_blank", "noopener,noreferrer")
		}
	}

	const handleDownloadPdf = async () => {
		if (canProxyNotarizedPdf) {
			setOpeningPdf(true)
			try {
				await downloadNotarizedPdfFromApiUrl(
					downloadHref,
					downloadName,
					registryNotarizedPdfFetchOptions
				)
			} catch (e) {
				notifyNotarizedPdfOpenFailure(e)
			} finally {
				setOpeningPdf(false)
			}
			return
		}
		if (storedUrl) {
			const link = document.createElement("a")
			link.href = storedUrl
			link.download = downloadName
			link.target = "_blank"
			link.rel = "noopener noreferrer"
			link.click()
		}
	}

	const canOpenPdf = registryActCanOpenNotarizedPdf(act)

	return (
		<div
			className={cn(
				"w-full min-w-0 space-y-4 overflow-x-hidden",
				variant === "dialog" ? "bg-transparent p-5 sm:p-6" : "bg-muted/20 p-4 sm:p-5"
			)}
		>
			{/* Header — hidden in dialog (title lives in DialogHeader) */}
			{variant === "inline" ? (
				<div className="min-w-0 space-y-2">
					<div className="flex min-w-0 flex-wrap items-center gap-2">
						<Badge variant="outline" className="font-mono text-xs">
							{displayEntryNumber(act)}
						</Badge>
						<Badge variant="secondary" className="text-xs">
							{scActLabel}
						</Badge>
						<Badge variant="outline" className="text-xs">
							{scMode}
						</Badge>
						{act.signingMode === "pre_signed" ? (
							<Badge variant="secondary" className="text-xs">
								Pre-signed
							</Badge>
						) : null}
						{isCancelled ? (
							<Badge variant="outline" className="border-destructive/40 text-destructive text-xs">
								Cancelled
							</Badge>
						) : act.completionStatus === "incomplete" ? (
							<Badge variant="outline" className="text-xs">
								Incomplete
							</Badge>
						) : null}
						{isVoid ? (
							<Badge variant="outline" className="border-destructive/40 text-destructive text-xs">
								Void
							</Badge>
						) : null}
						{hasPendingVoidRequest ? (
							<Badge variant="outline" className="border-destructive/40 text-destructive text-xs">
								Void request
							</Badge>
						) : null}
						<RegistryStorageStatusBadge act={act} />
					</div>
					<h3 className="wrap-break-word text-base font-semibold leading-snug">
						{act.documentTitle}
					</h3>
				</div>
			) : (
				<div className="flex min-w-0 flex-wrap items-center gap-2">
					<Badge variant="outline" className="text-xs">
						{scMode}
					</Badge>
					{act.signingMode === "pre_signed" ? (
						<Badge variant="secondary" className="text-xs">
							Pre-signed
						</Badge>
					) : null}
					{isCancelled ? (
						<Badge variant="outline" className="border-destructive/40 text-destructive text-xs">
							Cancelled
						</Badge>
					) : act.completionStatus === "incomplete" ? (
						<Badge variant="outline" className="text-xs">
							Incomplete
						</Badge>
					) : null}
					{isVoid ? (
						<Badge variant="outline" className="border-destructive/40 text-destructive text-xs">
							Void
						</Badge>
					) : null}
					{hasPendingVoidRequest ? (
						<Badge variant="outline" className="border-destructive/40 text-destructive text-xs">
							Void request
						</Badge>
					) : null}
					<RegistryStorageStatusBadge act={act} />
				</div>
			)}

			{isCancelled ? (
				<div className="border-destructive/30 bg-destructive/5 rounded-lg border p-4 text-sm">
					<p className="font-medium">This booking was cancelled.</p>
					{cancelRemarks ? (
						<p className="mt-1">
							<span className="font-medium">Reason:</span> {cancelRemarks}
						</p>
					) : null}
					{act.incompleteCircumstances && act.incompleteCircumstances.trim() !== cancelRemarks ? (
						<p className="mt-1">
							<span className="font-medium">Circumstances:</span> {act.incompleteCircumstances}
						</p>
					) : null}
					{readOnly ? null : (
						<div className="mt-3">
							<Button
								type="button"
								size="sm"
								onClick={() => {
									const siblings = cancelledSiblingActsForRenotarization(act, acts)
									setPendingRenotarizationHandoff(
										buildRenotarizationHandoffPayload(act, siblings)
									)
									onClose?.()
									router.push("/appointments/create")
								}}
							>
								Renotarization
							</Button>
						</div>
					)}
				</div>
			) : act.completionStatus === "incomplete" ? (
				<div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
					{act.incompleteReason ? (
						<p>
							<span className="font-medium">Reason:</span> {act.incompleteReason}
						</p>
					) : null}
					{act.incompleteCircumstances ? (
						<p className={act.incompleteReason ? "mt-1" : undefined}>
							<span className="font-medium">Circumstances:</span> {act.incompleteCircumstances}
						</p>
					) : null}
				</div>
			) : null}

			{isVoid ? (
				<div className="border-destructive/30 bg-destructive/5 rounded-lg border p-4 text-sm">
					<p className="font-medium">This notarial book entry is void.</p>
					{act.voidReason ? (
						<p className="mt-1">
							<span className="font-medium">Reason:</span> {act.voidReason}
						</p>
					) : null}
					{act.voidRequestReason && act.voidRequestReason !== act.voidReason ? (
						<p className="text-muted-foreground mt-1 text-xs">
							Client request: {act.voidRequestReason}
						</p>
					) : null}
					{voidAttachmentLink ? <p className="mt-2">{voidAttachmentLink}</p> : null}
				</div>
			) : canMarkVoid && !readOnly ? (
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						size="sm"
						variant="outline"
						className="border-destructive/40 text-destructive hover:bg-destructive/10"
						disabled={voidActMutation.isPending}
						onClick={() => setVoidConfirmOpen(true)}
					>
						{hasPendingVoidRequest ? "Review & mark void" : "Mark as void"}
					</Button>
					<AlertDialog
						open={voidConfirmOpen}
						onOpenChange={open => {
							setVoidConfirmOpen(open)
							if (!open) setVoidReason("")
						}}
					>
						<AlertDialogContent size="sm">
							<AlertDialogHeader>
								<AlertDialogTitle>Mark this entry as void?</AlertDialogTitle>
								<AlertDialogDescription>
									This marks the notarial book entry as Void. Enter the void reason
									{hasPendingVoidRequest ? " (use the same reason the client provided)." : "."} You
									cannot undo this from the book list.
								</AlertDialogDescription>
							</AlertDialogHeader>
							{hasPendingVoidRequest ? (
								<div className="bg-muted/40 rounded-md border px-3 py-2 text-sm">
									<p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
										Client reason
									</p>
									<p className="mt-1">{act.voidRequestReason}</p>
									{voidAttachmentLink ? <p className="mt-2">{voidAttachmentLink}</p> : null}
									{act.voidRequestedAt ? (
										<p className="text-muted-foreground mt-2 text-xs">
											Requested {formatRegistryDateTime(act.voidRequestedAt)}
										</p>
									) : null}
								</div>
							) : null}
							<div className="space-y-2">
								<Label htmlFor={`void-reason-${act.id}`}>Void reason</Label>
								<Textarea
									id={`void-reason-${act.id}`}
									value={voidReason}
									onChange={e => setVoidReason(e.target.value)}
									placeholder="Enter the void reason…"
									rows={3}
									maxLength={2000}
									disabled={voidActMutation.isPending}
								/>
							</div>
							<AlertDialogFooter>
								<AlertDialogCancel disabled={voidActMutation.isPending}>Cancel</AlertDialogCancel>
								<AlertDialogAction
									variant="destructive"
									disabled={!canConfirmVoid}
									onClick={event => {
										event.preventDefault()
										void handleVoidAct()
									}}
								>
									{voidActMutation.isPending ? "Voiding…" : "Mark as void"}
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</div>
			) : null}

			{act.actType === "protest" ? <ProtestProceedingsForm registryActId={act.id} /> : null}

			{/* Entry details — single compact block */}
			<div className="bg-background grid min-w-0 gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-3">
				<DetailRow label="Principal(s)" value={principalNames} />
				<DetailRow label="Witnesses" value={witnessNames} />
				{principalIdLines.length > 0 ? (
					<DetailRow label="Principal ID" value={principalIdLines.join("\n")} />
				) : null}
				{witnessIdLines.length > 0 ? (
					<DetailRow label="Witness ID" value={witnessIdLines.join("\n")} />
				) : null}
				<DetailRow label="Doc / page / book" value={bookPage} />
				<DetailRow label="Date & time" value={formatRegistryDateTime(act.executedAt)} />
				{act.location ? <DetailRow label="Location" value={act.location} /> : null}
				{act.purposeOfNotarization?.trim() ? (
					<DetailRow label="Purpose of notarization" value={act.purposeOfNotarization.trim()} />
				) : null}
				{act.appointmentPurpose?.trim() ? (
					<DetailRow label="Purpose of request" value={act.appointmentPurpose.trim()} />
				) : null}
				<DetailRow label="Fee" value={formatRegistryScreenFee(act)} />
				<DetailRow label="Remarks" value={formatLedgerEnpRemarks(act)} />
				{act.signingMode === "pre_signed" ? (
					<DetailRow
						className="sm:col-span-2 lg:col-span-3"
						label="Signing mode"
						value="Pre-signed — the principal signed the uploaded PDF before the session; the ENP applied the notarial seal during the session."
					/>
				) : null}
			</div>

			{hasIenAttestations ? (
				<div className="bg-background min-w-0 space-y-3 rounded-lg border p-4">
					<div className="min-w-0 space-y-1">
						<p className="text-sm font-medium">{scMode} notarial acknowledgments</p>
						<p className="text-muted-foreground wrap-break-word text-xs">
							Attestations each party confirmed before notarization.
						</p>
					</div>
					<ul className="space-y-3">
						{act.ienNotarialAttestations.map((att, index) => (
							<li
								key={`${att.role}-${att.signerEmail}-${index}`}
								className="bg-muted/30 space-y-2 rounded-md border p-3"
							>
								<div className="space-y-0.5">
									<p className="wrap-break-word text-sm font-medium">{att.signerName}</p>
									<p className="text-muted-foreground text-xs">
										{IEN_ATTESTATION_ROLE_LABELS[att.role]} ·{" "}
										{formatRegistryShortDate(att.confirmedAt)}
									</p>
								</div>
								<div className="bg-background max-h-32 overflow-y-auto overflow-x-hidden rounded-md border px-3 py-2">
									<p className="whitespace-pre-wrap break-words text-xs leading-relaxed">
										{att.acknowledgmentText}
									</p>
								</div>
							</li>
						))}
					</ul>
				</div>
			) : null}

			{/* ENB signatures — simplified */}
			<div className="bg-background min-w-0 space-y-3 rounded-lg border p-4">
				<div className="min-w-0 space-y-1">
					<p className="text-sm font-medium">ENB electronic signatures</p>
					<p className="text-muted-foreground wrap-break-word text-xs">
						Rule §4 · live session · principal and witness e-signatures (ENP acknowledgment is
						recorded above)
					</p>
				</div>

				{hasEnbSignatures ? (
					<ul className="space-y-2">
						{act.principalEnbSignatures.map((sig, index) => (
							<li
								key={`${sig.signerName}-${sig.signedAt}-${index}`}
								className="bg-muted/30 flex min-w-0 flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-center"
							>
								{sig.signatureImageData ? (
									<EnbSignaturePreview
										signatureImageData={sig.signatureImageData}
										alt={`Signature of ${sig.signerName}`}
										className="h-20 w-48 shrink-0 self-start shadow-sm"
										imageClassName="max-h-20"
									/>
								) : null}
								<div className="min-w-0 flex-1 space-y-0.5">
									<p className="wrap-break-word text-sm font-medium">{sig.signerName}</p>
									<p className="text-muted-foreground text-xs capitalize">
										{sig.signerRole ?? "signer"} · {formatRegistryShortDate(sig.signedAt)}
									</p>
								</div>
							</li>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground text-sm">
						No electronic signatures recorded for this entry yet.
					</p>
				)}
			</div>

			{/* ENB access / certified true copy requests for this entry */}
			{accessRequests.length > 0 ? (
				<div className="bg-background min-w-0 space-y-3 rounded-lg border p-4">
					<div className="min-w-0 space-y-1">
						<p className="text-sm font-medium">ENB access requests</p>
						<p className="text-muted-foreground text-xs">
							Inspect, copy, and certified true copy requests linked to this entry.
						</p>
					</div>
					<ul className="space-y-2">
						{accessRequests.map(request => (
							<li
								key={request.id}
								className="bg-muted/30 flex min-w-0 flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
							>
								<div className="min-w-0 space-y-1">
									<div className="flex flex-wrap items-center gap-2">
										<p className="text-sm font-medium">{request.requesterName}</p>
										{request.certifiedTrueCopy ? (
											<Badge variant="secondary" className="text-[0.5625rem]">
												CTC
											</Badge>
										) : null}
										{accessOutcomeBadge(request.outcome)}
									</div>
									<p className="text-muted-foreground wrap-break-word text-xs">
										{request.lawfulPurpose}
									</p>
									<p className="text-muted-foreground text-xs">
										Requested {formatRegistryShortDate(request.requestedAt)}
									</p>
								</div>
								{request.outcome === "pending" && onReviewAccessRequest && !readOnly ? (
									<Button
										type="button"
										size="sm"
										variant="outline"
										className="shrink-0"
										onClick={() => onReviewAccessRequest(request)}
									>
										Review request
									</Button>
								) : null}
							</li>
						))}
					</ul>
				</div>
			) : null}

			{/* Notarized document */}
			<div className="bg-background min-w-0 space-y-3 rounded-lg border p-4">
				<p className="text-sm font-medium">Notarized document</p>
				{shownCode ? (
					<p className="text-muted-foreground wrap-break-word font-mono text-xs">
						Verification: {shownCode}
					</p>
				) : null}
				{act.qsignRevisionNumber ? <RevisedBadge code={qsignCode} /> : null}
				<div className="flex min-w-0 flex-wrap gap-2">
					{/* Loading a missing code refreshes the stored document (a write), so secretaries only copy. */}
					{readOnly && !shownCode ? null : (
						<Button
							type="button"
							size="sm"
							variant="secondary"
							className="min-w-0 shrink"
							disabled={refreshNotarizedDocument.isPending}
							onClick={() => void loadVerificationCode()}
						>
							{refreshNotarizedDocument.isPending ? (
								<HugeiconsIcon icon={Loading03Icon} className="mr-2 size-4 animate-spin" />
							) : null}
							{shownCode ? "Copy verification code" : "Load verification code"}
						</Button>
					)}
					{canOpenPdf ? (
						act.storageStatus === "expired" ? (
							<RegistryUpgradeStorageButton actId={act.id} />
						) : (
							<>
								<Button
									type="button"
									size="sm"
									variant="outline"
									disabled={openingPdf}
									onClick={() => void handleViewPdf()}
								>
									{openingPdf ? "Loading…" : "View"}
								</Button>
								<Button
									type="button"
									size="sm"
									variant="outline"
									disabled={openingPdf}
									onClick={() => void handleDownloadPdf()}
								>
									<HugeiconsIcon icon={Download04FreeIcons} className="mr-2 size-4" />
									Download
								</Button>
							</>
						)
					) : null}
					{shownCode ? (
						<Button
							size="sm"
							variant="outline"
							nativeButton={false}
							render={
								<a
									href={
										qsignVerifyHref ??
										`/verify/document?code=${encodeURIComponent(shownCode)}`
									}
									target="_blank"
									rel="noopener noreferrer"
								/>
							}
						>
							Verify document
						</Button>
					) : null}
				</div>
			</div>

			{/* Registry identifiers */}
			<div className="bg-background min-w-0 space-y-3 rounded-lg border p-4">
				<p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
					Supreme Court registry identifiers
				</p>
				<div className="grid min-w-0 gap-3">
					<IdRow label="NRID" value={act.nrid} />
					<IdRow label="Registry entry (NRN)" value={act.nrn} />
					{act.scEnvironment ? (
						<IdRow
							label="SC environment"
							value={REGISTRY_SC_ENVIRONMENT_LABELS[act.scEnvironment]}
						/>
					) : null}
					{act.projectUuid ? <IdRow label="Project UUID" value={act.projectUuid} /> : null}
					{!isCancelled && act.documentPassword ? (
						<IdRow label="Document password" value={act.documentPassword} />
					) : null}
				</div>
			</div>

			{qsignCode && !isVoid && !readOnly ? (
				<div className="bg-background min-w-0 rounded-lg border p-4">
					<QsignViewSettingControl code={qsignCode} via="enb" />
				</div>
			) : null}

			{qsignCode ? (
				<div className="bg-background min-w-0 rounded-lg border p-4">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div>
							<p className="text-sm font-medium">Verification trail</p>
							<p className="text-muted-foreground text-xs">
								Who scanned, asked for a code, or viewed this document. Exportable for the SC.
							</p>
						</div>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => setTrailOpen(open => !open)}
						>
							{trailOpen ? "Hide" : "Show"}
						</Button>
					</div>
					{trailOpen ? <QsignVerificationTrail code={qsignCode} className="mt-3" /> : null}
				</div>
			) : null}

			{act.scSync === "failed" && act.scFailureReason && act.nrid === "—" ? (
				<div className="bg-destructive/10 border-destructive/20 rounded-lg border p-4">
					<div className="flex flex-wrap items-center gap-2">
						<Badge variant="destructive" className="text-[0.625rem]">
							SC sync failed
						</Badge>
						{act.scFailureTimestamp ? (
							<span className="text-muted-foreground text-xs">
								{formatRegistryDateTime(act.scFailureTimestamp)}
							</span>
						) : null}
					</div>
					<p className="text-destructive mt-2 break-words text-sm leading-relaxed">
						{act.scFailureReason}
					</p>
				</div>
			) : null}
		</div>
	)
}
