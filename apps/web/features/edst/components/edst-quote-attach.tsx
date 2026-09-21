"use client"

import { Add01Icon, MinusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	EDST_AMOUNT_PHP,
	EDST_COUNT_MAX,
	EDST_COUNT_MIN,
	edstInclusiveFeePhp,
	normalizeEdstCount,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { EdstGraphicStamp, EdstTextStamp } from "@/features/edst/components/edst-stamp"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function EdstQuoteAttach({
	count,
	onCountChange,
	documentType,
	editable = false,
	/** When the notarial fee is ₱0, stamps stay attached but are not charged to the client. */
	feeWaived = false,
}: {
	count: number
	onCountChange?: (count: number) => void
	documentType?: string | null
	editable?: boolean
	feeWaived?: boolean
}) {
	const edstCount = normalizeEdstCount(count)
	const dstPhp = edstInclusiveFeePhp(edstCount)

	function setCount(next: number) {
		onCountChange?.(normalizeEdstCount(next))
	}

	const displayAmountPhp = feeWaived ? 0 : EDST_AMOUNT_PHP
	const stampHint =
		edstCount === 0
			? "No documentary stamp attached yet."
			: feeWaived
				? `${edstCount} DST stamp${edstCount === 1 ? "" : "s"} attached. Not charged because the notarial fee is ₱0.`
				: `Includes ${edstCount} × ${formatPhp(EDST_AMOUNT_PHP)} DST (${formatPhp(dstPhp)}) in the notarial fee.`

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
							disabled={edstCount <= EDST_COUNT_MIN}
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

			{edstCount > 0 ? (
				<div className="space-y-3">
					<div className="flex flex-wrap gap-2">
						{Array.from({ length: edstCount }, (_, index) => (
							<EdstGraphicStamp key={index} index={index} amountPhp={displayAmountPhp} />
						))}
					</div>
					<EdstTextStamp documentType={documentType} amountPhp={displayAmountPhp} />
				</div>
			) : editable ? (
				<p className="text-muted-foreground text-xs">
					Use + to attach a documentary stamp for this document.
				</p>
			) : null}
		</div>
	)
}
