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
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { EdstGraphicStamp, EdstTextStamp } from "@/features/edst/components/edst-stamp"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function EdstQuoteAttach({
	count,
	amountPhp = null,
	atcCode = "",
	onCountChange,
	onAmountChange,
	onAtcCodeChange,
	documentType,
	editable = false,
	/** When the notarial fee is ₱0, stamps stay attached but are not added to the fee. */
	feeWaived = false,
	/** Floor for the stamp stepper (e.g. 1 for acknowledgment / jurat). */
	minCount = EDST_COUNT_MIN,
}: {
	count: number
	/** Whole pesos, or the in-progress text while the ENP is typing. */
	amountPhp?: number | string | null
	atcCode?: string | null
	onCountChange?: (count: number) => void
	onAmountChange?: (amountPhp: string) => void
	onAtcCodeChange?: (atcCode: string) => void
	documentType?: string | null
	editable?: boolean
	feeWaived?: boolean
	minCount?: number
}) {
	const amountFieldId = React.useId()
	const atcFieldId = React.useId()
	const floor = Math.max(EDST_COUNT_MIN, Math.min(EDST_COUNT_MAX, Math.floor(minCount)))
	const edstCount = Math.max(floor, normalizeEdstCount(count))
	const enteredAmount = parseEdstAmountPhp(amountPhp)
	const displayAmount = enteredAmount > 0 ? enteredAmount : null
	const displayAtc = atcCode?.trim() ? atcCode.trim().toUpperCase() : null
	const amountInput = typeof amountPhp === "number" ? String(amountPhp) : (amountPhp ?? "")

	function setCount(next: number) {
		onCountChange?.(Math.max(floor, normalizeEdstCount(next)))
	}

	const stampHint =
		edstCount === 0
			? "No documentary stamp attached yet."
			: feeWaived
				? `${edstCount} DST stamp${edstCount === 1 ? "" : "s"} attached. Not charged because the notarial fee is ₱0.`
				: displayAmount
					? `Includes ${formatPhp(displayAmount)} DST in the notarial fee.`
					: "Enter the amount paid and ATC code for this document."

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
							value={amountInput}
							placeholder="Amount paid"
							onChange={event => onAmountChange?.(event.target.value)}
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
							value={atcCode ?? ""}
							placeholder="e.g. DS2114"
							maxLength={EDST_ATC_CODE_MAX_LENGTH}
							onChange={event =>
								onAtcCodeChange?.(event.target.value.replace(/[^a-z0-9]/gi, "").toUpperCase())
							}
						/>
						<p className="text-muted-foreground text-xs">
							Letters and numbers only; no spaces or special characters.
						</p>
					</div>
				</div>
			) : null}

			{edstCount > 0 ? (
				<div className="space-y-3">
					<div className="flex flex-wrap gap-2">
						{Array.from({ length: edstCount }, (_, index) => (
							<EdstGraphicStamp
								key={index}
								index={index}
								amountPhp={displayAmount}
								atcCode={displayAtc}
							/>
						))}
					</div>
					<EdstTextStamp
						documentType={documentType}
						amountPhp={displayAmount}
						atcCode={displayAtc}
					/>
				</div>
			) : editable ? (
				<p className="text-muted-foreground text-xs">
					Use + to attach a documentary stamp for this document.
				</p>
			) : null}
		</div>
	)
}
