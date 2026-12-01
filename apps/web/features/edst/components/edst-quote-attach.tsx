"use client"

import * as React from "react"
import { Add01Icon, MinusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	EDST_ATC_CODE_MAX_LENGTH,
	EDST_COUNT_MAX,
	EDST_COUNT_MIN,
	normalizeEdstCount,
	parseEdstAmountPhp,
	sumEdstStampsAmountPhp,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { EdstGraphicStamp, EdstTextStamp } from "@/features/edst/components/edst-stamp"

export type EdstQuoteStampDraft = {
	amountPhp: string
	atcCode: string
}

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function emptyStamp(): EdstQuoteStampDraft {
	return { amountPhp: "", atcCode: "" }
}

/** Copy the last stamp so adding quantity keeps amount/ATC totals summing up. */
function stampFromTemplate(template: EdstQuoteStampDraft | undefined): EdstQuoteStampDraft {
	if (!template) return emptyStamp()
	return { amountPhp: template.amountPhp, atcCode: template.atcCode }
}

/** Resize stamp drafts when the ENP changes the stepper count. */
export function resizeEdstStampDrafts(
	stamps: EdstQuoteStampDraft[],
	nextCount: number
): EdstQuoteStampDraft[] {
	const count = Math.max(EDST_COUNT_MIN, Math.min(EDST_COUNT_MAX, Math.floor(nextCount)))
	if (count <= 0) return []
	if (stamps.length === count) return stamps
	if (stamps.length > count) return stamps.slice(0, count)
	const template = stamps[stamps.length - 1]
	return [
		...stamps,
		...Array.from({ length: count - stamps.length }, () => stampFromTemplate(template)),
	]
}

export function EdstQuoteAttach({
	count,
	stamps,
	onCountChange,
	onStampsChange,
	documentType,
	editable = false,
	/** When the notarial fee is ₱0, stamps stay attached but are not added to the fee. */
	feeWaived = false,
	/** Floor for the stamp stepper (e.g. 1 for acknowledgment / jurat). */
	minCount = EDST_COUNT_MIN,
}: {
	count: number
	stamps: EdstQuoteStampDraft[]
	onCountChange?: (count: number) => void
	onStampsChange?: (stamps: EdstQuoteStampDraft[]) => void
	documentType?: string | null
	editable?: boolean
	feeWaived?: boolean
	minCount?: number
}) {
	const floor = Math.max(EDST_COUNT_MIN, Math.min(EDST_COUNT_MAX, Math.floor(minCount)))
	const edstCount = Math.max(floor, normalizeEdstCount(count))
	const rows = resizeEdstStampDrafts(stamps, edstCount)
	const totalAmount = sumEdstStampsAmountPhp(rows.map(row => ({ amountPhp: row.amountPhp })))
	const displayTotal = totalAmount > 0 ? totalAmount : null

	function setCount(next: number) {
		const normalized = Math.max(floor, normalizeEdstCount(next))
		onCountChange?.(normalized)
		onStampsChange?.(resizeEdstStampDrafts(rows, normalized))
	}

	function patchStamp(index: number, patch: Partial<EdstQuoteStampDraft>) {
		const next = rows.map((row, i) => (i === index ? { ...row, ...patch } : row))
		onStampsChange?.(next)
	}

	const stampHint =
		edstCount === 0
			? "No documentary stamp attached yet."
			: feeWaived
				? `${edstCount} DST stamp${edstCount === 1 ? "" : "s"} attached. Not charged because the notarial fee is ₱0.`
				: displayTotal
					? `Includes ${formatPhp(displayTotal)} DST in the notarial fee (sum of each stamp).`
					: edstCount === 1
						? "Enter the amount paid and ATC code for this stamp."
						: "Enter the amount paid and ATC code for each stamp — they can differ."

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="space-y-0.5">
					<Label className="text-xs">eDST stamps</Label>
					<p className="text-muted-foreground text-xs leading-snug">{stampHint}</p>
				</div>
				{editable ? (
					<div className="flex items-center gap-1.5">
						<Button
							type="button"
							variant="outline"
							size="icon-xs"
							aria-label="Remove eDST stamp"
							disabled={edstCount <= floor}
							onClick={() => setCount(edstCount - 1)}
						>
							<HugeiconsIcon icon={MinusSignIcon} className="size-3.5" strokeWidth={2} />
						</Button>
						<span className="min-w-6 text-center text-sm font-semibold tabular-nums">
							{edstCount}
						</span>
						<Button
							type="button"
							variant="outline"
							size="icon-xs"
							aria-label="Add eDST stamp"
							disabled={edstCount >= EDST_COUNT_MAX}
							onClick={() => setCount(edstCount + 1)}
						>
							<HugeiconsIcon icon={Add01Icon} className="size-3.5" strokeWidth={2} />
						</Button>
					</div>
				) : edstCount > 0 ? (
					<p className="text-xs font-medium tabular-nums">
						{edstCount} stamp{edstCount === 1 ? "" : "s"}
					</p>
				) : null}
			</div>

			{editable && edstCount > 0
				? rows.map((stamp, index) => {
						const amountFieldId = `edst-amount-${index}`
						const atcFieldId = `edst-atc-${index}`
						return (
							<div key={index} className="border-border/60 space-y-3 rounded-lg border p-3">
								<p className="text-xs font-medium">
									Stamp {index + 1}
									{edstCount > 1 ? (
										<span className="text-muted-foreground font-normal"> of {edstCount}</span>
									) : null}
								</p>
								<div className="grid gap-3 sm:grid-cols-2">
									<div className="space-y-1.5">
										<Label htmlFor={amountFieldId} className="text-xs">
											Amount paid (PHP)
										</Label>
										<Input
											id={amountFieldId}
											type="number"
											inputMode="numeric"
											min={1}
											step={1}
											value={stamp.amountPhp}
											placeholder="Amount paid"
											onChange={event => patchStamp(index, { amountPhp: event.target.value })}
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor={atcFieldId} className="text-xs">
											ATC code
										</Label>
										<Input
											id={atcFieldId}
											inputMode="text"
											pattern="[A-Za-z0-9]*"
											value={stamp.atcCode}
											placeholder="e.g. DS2114"
											maxLength={EDST_ATC_CODE_MAX_LENGTH}
											onChange={event =>
												patchStamp(index, {
													atcCode: event.target.value.replace(/[^a-z0-9]/gi, "").toUpperCase(),
												})
											}
										/>
										<p className="text-muted-foreground text-xs">
											Letters and numbers only; no spaces or special characters.
										</p>
									</div>
								</div>
							</div>
						)
					})
				: null}

			{edstCount > 0 ? (
				<div className="space-y-3">
					<div className="flex flex-wrap gap-2">
						{rows.map((stamp, index) => {
							const amount = parseEdstAmountPhp(stamp.amountPhp)
							return (
								<EdstGraphicStamp
									key={index}
									index={index}
									amountPhp={amount > 0 ? amount : null}
									atcCode={stamp.atcCode.trim() ? stamp.atcCode.trim().toUpperCase() : null}
								/>
							)
						})}
					</div>
					<div className="space-y-2">
						{rows.map((stamp, index) => {
							const amount = parseEdstAmountPhp(stamp.amountPhp)
							return (
								<EdstTextStamp
									key={index}
									documentType={documentType}
									amountPhp={amount > 0 ? amount : null}
									atcCode={stamp.atcCode.trim() ? stamp.atcCode.trim().toUpperCase() : null}
								/>
							)
						})}
					</div>
				</div>
			) : editable ? (
				<p className="text-muted-foreground text-xs">
					Use + to attach a documentary stamp for this document.
				</p>
			) : null}
		</div>
	)
}
