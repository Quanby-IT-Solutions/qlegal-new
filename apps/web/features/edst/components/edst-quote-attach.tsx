"use client"

import * as React from "react"
import { Add01Icon, MinusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	EDST_ATC_CODE_MAX_LENGTH,
	EDST_COUNT_MAX,
	EDST_COUNT_MIN,
	edstQuotedAmountPhp,
	normalizeEdstCount,
	parseEdstAmountPhp,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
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

function stampFromTemplate(template: EdstQuoteStampDraft | undefined): EdstQuoteStampDraft {
	if (!template) return emptyStamp()
	return { amountPhp: template.amountPhp, atcCode: template.atcCode }
}

/**
 * Stamp quantity can be N, but the amount/ATC draft is always one shared per-stamp row.
 */
export function resizeEdstStampDrafts(
	stamps: EdstQuoteStampDraft[],
	nextCount: number
): EdstQuoteStampDraft[] {
	const count = Math.max(EDST_COUNT_MIN, Math.min(EDST_COUNT_MAX, Math.floor(nextCount)))
	if (count <= 0) return []
	const amountPhp = stamps[0]?.amountPhp ?? ""
	const atcCode = stamps.find(row => row.atcCode.trim())?.atcCode ?? stamps[0]?.atcCode ?? ""
	if (stamps.length === 1 && amountPhp === stamps[0]?.amountPhp && atcCode === stamps[0]?.atcCode) {
		return stamps
	}
	return [stampFromTemplate({ amountPhp, atcCode })]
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
	flat = false,
	/**
	 * RON-223: the eDST is its own quote line added on top of the notarial fee (Certified True
	 * Copy), instead of being included in the notarial fee.
	 */
	chargedSeparately = false,
}: {
	count: number
	stamps: EdstQuoteStampDraft[]
	onCountChange?: (count: number) => void
	onStampsChange?: (stamps: EdstQuoteStampDraft[]) => void
	documentType?: string | null
	editable?: boolean
	feeWaived?: boolean
	minCount?: number
	/** Mobile quote sheet: EDST PAID gets its own separated section with no white card. */
	flat?: boolean
	chargedSeparately?: boolean
}) {
	const floor = Math.max(EDST_COUNT_MIN, Math.min(EDST_COUNT_MAX, Math.floor(minCount)))
	const edstCount = Math.max(floor, normalizeEdstCount(count))
	const rows = resizeEdstStampDrafts(stamps, edstCount)
	const shared = rows[0] ?? emptyStamp()
	const unitAmount = parseEdstAmountPhp(shared.amountPhp)
	// Editable drafts store a per-stamp unit; read-only quote review already has the document total.
	const displayTotal = editable
		? edstQuotedAmountPhp(rows, edstCount)
		: unitAmount > 0
			? unitAmount
			: 0
	const chargedTotal = displayTotal > 0 ? displayTotal : null

	function setCount(next: number) {
		// Quantity only — parents resize drafts in onCountChange. Calling onStampsChange
		// here races with a stale edstCount and undoes the unit × quantity fee update.
		onCountChange?.(Math.max(floor, normalizeEdstCount(next)))
	}

	function patchShared(patch: Partial<EdstQuoteStampDraft>) {
		onStampsChange?.([{ ...shared, ...patch }])
	}

	const stampHint =
		edstCount === 0
			? "No documentary stamp attached yet."
			: feeWaived
				? `${edstCount} DST stamp${edstCount === 1 ? "" : "s"} attached. Not charged because the notarial fee is ₱0.`
				: chargedTotal && chargedSeparately
					? editable && edstCount > 1 && unitAmount > 0
						? `Adds ${formatPhp(chargedTotal)} DST to the quote total (${formatPhp(unitAmount)} × ${edstCount} stamps).`
						: `Adds ${formatPhp(chargedTotal)} DST to the quote total.`
					: chargedTotal
						? editable && edstCount > 1 && unitAmount > 0
							? `Includes ${formatPhp(chargedTotal)} DST in the notarial fee (${formatPhp(unitAmount)} × ${edstCount} stamps).`
							: `Includes ${formatPhp(chargedTotal)} DST in the notarial fee (one BIR amount for ${edstCount} stamp${edstCount === 1 ? "" : "s"}).`
						: editable
							? "Enter the amount per stamp and ATC code — total DST is amount × quantity."
							: "Enter the BIR amount paid and ATC code once — shared for every stamp on this document."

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

			{editable && edstCount > 0 ? (
				<div className="border-border/60 space-y-3 rounded-lg border p-3">
					<div className="grid gap-3 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label htmlFor="edst-amount" className="text-xs">
								Amount per stamp (PHP)
							</Label>
							<Input
								id="edst-amount"
								type="number"
								inputMode="numeric"
								min={1}
								step={1}
								value={shared.amountPhp}
								placeholder="Amount per stamp"
								onChange={event => patchShared({ amountPhp: event.target.value })}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="edst-atc" className="text-xs">
								ATC code
							</Label>
							<Input
								id="edst-atc"
								inputMode="text"
								pattern="[A-Za-z0-9]*"
								value={shared.atcCode}
								placeholder="e.g. DS2114"
								maxLength={EDST_ATC_CODE_MAX_LENGTH}
								onChange={event =>
									patchShared({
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
			) : null}

			{edstCount > 0 ? (
				<div className="space-y-3">
					<div className="flex flex-wrap gap-2">
						<EdstGraphicStamp
							index={0}
							amountPhp={chargedTotal}
							atcCode={shared.atcCode.trim() ? shared.atcCode.trim().toUpperCase() : null}
						/>
					</div>
					<div className={cn("space-y-2", flat && "border-t pt-5")}>
						<EdstTextStamp
							className={flat ? "text-foreground bg-transparent px-0 py-0" : undefined}
							documentType={documentType}
							amountPhp={chargedTotal}
							atcCode={shared.atcCode.trim() ? shared.atcCode.trim().toUpperCase() : null}
						/>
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
