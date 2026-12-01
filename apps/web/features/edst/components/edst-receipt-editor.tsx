"use client"

import * as React from "react"
import { ArrowLeft01Icon, ArrowRight01Icon, Copy01Icon, ViewIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { type AppointmentEdstDocument } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { DateTimePicker } from "@/core/components/ui/date-time-picker"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { isFutureManilaDateTime, manilaTodayKey } from "@/core/lib/manila-date-bounds"
import { cn } from "@/core/lib/utils"
import {
	certificateEdstAmountPhp,
	documentCategory,
	documentOrdinalLabel,
	EDST_EMPTY_PLACEHOLDER,
	edstStatusLabel,
	edstTileStatus,
	formatCertificatePaidAt,
	isDraftCompleteForSave,
	sharedStampFields,
	stampCountLabel,
	type EdstReceiptDraft,
} from "@/features/edst/lib/edst-receipt-draft"
import { edstReceiptIsSaved } from "@/features/edst/lib/edst-session-start-gate"
import { EdstGraphicStamp, EdstTextStamp } from "@/features/edst/components/edst-stamp"

export function EdstReceiptEditor({
	doc,
	index,
	total,
	label,
	draft,
	editable,
	isPending,
	onDraftChange,
	onSave,
	onShowPreview,
	onPrev,
	onNext,
	showNavigation,
	className,
}: {
	doc: AppointmentEdstDocument
	index: number
	total: number
	label: string
	draft: EdstReceiptDraft
	editable: boolean
	isPending: boolean
	onDraftChange: (draft: EdstReceiptDraft) => void
	onSave: () => void
	onShowPreview: () => void
	onPrev?: () => void
	onNext?: () => void
	showNavigation: boolean
	className?: string
}) {
	const shared = sharedStampFields(doc)
	const perStampAmount = shared.amountPhp
	const atcShown = shared.atcCode || EDST_EMPTY_PLACEHOLDER
	const certAmountPhp = certificateEdstAmountPhp(doc)
	const savedStatus = edstTileStatus(doc, draft)
	const entryNumber = doc.entryNumber?.trim() ?? ""
	const paidAtInFuture = isFutureManilaDateTime(draft.paidAt.date, draft.paidAt.time)
	const canSave = editable && isDraftCompleteForSave(doc, draft)
	const idPrefix = `edst-${doc.fileObjectId}`
	const multiStamp = doc.edstCount > 1
	const category = documentCategory(doc)

	async function copyEntryNumber() {
		if (!entryNumber) return
		try {
			await navigator.clipboard.writeText(entryNumber)
			toast.success("Entry no. copied.")
		} catch {
			toast.error("Could not copy the entry number.")
		}
	}

	return (
		<section
			className={cn("min-w-0 space-y-4", className)}
			aria-label="Individual eDST details"
		>
			<div className="space-y-1">
				<h3 className="text-sm font-semibold">
					Individual eDST details{" "}
					<span className="text-muted-foreground font-normal">(for each document)</span>
				</h3>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Select a document and fill in its eDST details separately, including the amount paid, ATC
					code, entry number, payment date, and payment time.
				</p>
			</div>
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="min-w-0 flex-1">
					<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wide uppercase">
						{documentOrdinalLabel(index, total)}
					</p>
					<p
						className="text-foreground text-sm font-semibold [overflow-wrap:anywhere]"
						title={label}
					>
						{label}
					</p>
				</div>
				{showNavigation ? (
					<div className="flex shrink-0 gap-1.5">
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={onPrev}
							disabled={index <= 0}
							aria-label="Previous document"
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
							Prev
						</Button>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={onNext}
							disabled={index >= total - 1}
							aria-label="Next document"
						>
							Next
							<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
						</Button>
					</div>
				) : null}
			</div>

			<div className="flex flex-wrap items-center gap-2">
				<Badge variant={savedStatus === "complete" ? "default" : "outline"}>
					{edstStatusLabel(savedStatus)}
				</Badge>
				<span className="bg-muted text-foreground rounded-full px-2 py-0.5 text-[0.6875rem] font-medium">
					{stampCountLabel(doc.edstCount)}
				</span>
				{category ? (
					<span className="bg-muted text-foreground rounded-full px-2 py-0.5 text-[0.6875rem] font-medium">
						{category}
					</span>
				) : null}
				<Button type="button" variant="outline" size="sm" onClick={onShowPreview}>
					<HugeiconsIcon icon={ViewIcon} className="size-4" />
					Show preview
				</Button>
			</div>

			{multiStamp ? (
				<p className="text-muted-foreground text-xs">
					{doc.edstCount} stamps on this document share the same amount, ATC, transaction number,
					and payment time. The notarial certificate shows one stamp with the total.
				</p>
			) : null}

			<div className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-2 sm:col-span-2">
					<Label htmlFor={`${idPrefix}-entry`}>Entry no.</Label>
					<div className="flex gap-2">
						<Input
							id={`${idPrefix}-entry`}
							readOnly
							value={entryNumber || "—"}
							className="min-w-0 font-mono"
						/>
						<Button
							type="button"
							variant="outline"
							size="icon"
							aria-label="Copy entry number"
							disabled={!entryNumber}
							onClick={() => void copyEntryNumber()}
						>
							<HugeiconsIcon icon={Copy01Icon} className="size-4" />
						</Button>
					</div>
					<p className="text-muted-foreground text-xs">
						{doc.entryNumberLocked
							? editable
								? "Locked for this document. Saving again keeps this entry number."
								: "Locked for this document."
							: editable
								? "Next entry in your notarial book. Locks when you save eDST details."
								: "Next entry in your notarial book."}
					</p>
				</div>

				<div className="min-w-0 space-y-2">
					<Label htmlFor={`${idPrefix}-amount`}>Amount paid (PHP)</Label>
					<Input
						id={`${idPrefix}-amount`}
						readOnly
						value={
							perStampAmount !== null && perStampAmount > 0
								? String(perStampAmount)
								: EDST_EMPTY_PLACEHOLDER
						}
					/>
					{multiStamp ? (
						<p className="text-muted-foreground text-xs">
							Per stamp. Certificate total:{" "}
							{certAmountPhp !== null && certAmountPhp > 0
								? `PHP ${certAmountPhp.toFixed(2)}`
								: EDST_EMPTY_PLACEHOLDER}
						</p>
					) : null}
				</div>
				<div className="min-w-0 space-y-2">
					<Label htmlFor={`${idPrefix}-atc`}>ATC code</Label>
					<Input id={`${idPrefix}-atc`} readOnly value={atcShown} />
				</div>
				<div className="space-y-2 sm:col-span-2">
					<Label htmlFor={`${idPrefix}-txn`}>eDST transaction no.</Label>
					<Input
						id={`${idPrefix}-txn`}
						placeholder="25-0000184-0000417"
						value={draft.transactionNo}
						onChange={e =>
							onDraftChange({ ...draft, transactionNo: e.target.value, saveError: null })
						}
						maxLength={64}
						disabled={!editable}
					/>
				</div>
				<div className="sm:col-span-2">
					<DateTimePicker
						id={`${idPrefix}-paid-at`}
						date={draft.paidAt.date}
						time={draft.paidAt.time}
						onChange={paidAt => onDraftChange({ ...draft, paidAt, saveError: null })}
						maxDate={manilaTodayKey()}
						dateLabel="BIR payment date"
						timeLabel="Payment time (PHT)"
						disabled={!editable}
					/>
					{editable && paidAtInFuture ? (
						<p className="text-destructive mt-1.5 text-sm" role="alert">
							The payment date and time can&apos;t be in the future.
						</p>
					) : null}
					{draft.saveError ? (
						<p className="text-destructive mt-1.5 text-sm" role="alert">
							{draft.saveError}
						</p>
					) : null}
				</div>
			</div>

			{(() => {
				const paidAtLabel = formatCertificatePaidAt(draft.paidAt.date, draft.paidAt.time)
				const txn = draft.transactionNo.trim() || null
				const atc =
					atcShown !== EDST_EMPTY_PLACEHOLDER ? atcShown : null
				return (
					<div className="bg-muted/40 space-y-3 rounded-md border border-dashed p-3">
						<p className="text-muted-foreground text-xs font-medium">
							Notarial certificate eDST preview
							{multiStamp ? " — one stamp with total" : null}
						</p>
						<div className="flex flex-wrap gap-2">
							<EdstGraphicStamp
								index={0}
								amountPhp={certAmountPhp}
								atcCode={atc}
								transactionNo={txn}
								paidAt={paidAtLabel === "—" ? null : paidAtLabel}
							/>
						</div>
						<EdstTextStamp
							documentType={doc.documentType || label}
							amountPhp={certAmountPhp}
							atcCode={atc}
							transactionNo={txn}
							paidAt={paidAtLabel === "—" ? null : paidAtLabel}
						/>
					</div>
				)
			})()}

			{editable ? (
				<div className="flex justify-end">
					<Button type="button" onClick={onSave} disabled={!canSave || isPending}>
						{isPending
							? "Saving..."
							: edstReceiptIsSaved(doc)
								? "Update eDST details"
								: "Save eDST details"}
					</Button>
				</div>
			) : null}
		</section>
	)
}
