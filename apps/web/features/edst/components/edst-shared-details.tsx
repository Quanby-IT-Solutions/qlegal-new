"use client"

import { Button } from "@/core/components/ui/button"
import { DateTimePicker } from "@/core/components/ui/date-time-picker"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { manilaTodayKey } from "@/core/lib/manila-date-bounds"
import type { EdstSharedReceiptFields } from "@/features/edst/lib/edst-receipt-draft"

export function EdstSharedDetails({
	value,
	onChange,
	editable,
	documentCount,
	selectedCount,
	onApplyToAll,
	onApplyToSelected,
	onClearSelection,
}: {
	value: EdstSharedReceiptFields
	onChange: (value: EdstSharedReceiptFields) => void
	editable: boolean
	documentCount: number
	selectedCount: number
	onApplyToAll: () => void
	onApplyToSelected: () => void
	onClearSelection: () => void
}) {
	const canApply =
		editable &&
		(value.transactionNo.trim().length > 0 || Boolean(value.paidAt.date || value.paidAt.time))

	return (
		<section
			className="bg-muted/20 min-w-0 space-y-3 rounded-lg border p-4"
			aria-label="Shared eDST transaction details"
		>
			<div className="space-y-1">
				<h3 className="text-sm font-semibold">
					Shared eDST transaction details{" "}
					<span className="text-muted-foreground font-normal">(for multiple documents)</span>
				</h3>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Use this section if multiple documents have the same eDST transaction number. Enter the
					transaction number once and apply it to the selected documents. Amount paid, ATC code, and
					entry number always stay per document on the right.
				</p>
			</div>
			<div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
				<div className="min-w-0 space-y-2 sm:col-span-2 lg:col-span-3">
					<DateTimePicker
						id="edst-shared-paid-at"
						date={value.paidAt.date}
						time={value.paidAt.time}
						onChange={paidAt => onChange({ ...value, paidAt })}
						maxDate={manilaTodayKey()}
						dateLabel="BIR payment date"
						timeLabel="Payment time (PHT)"
						disabled={!editable}
					/>
				</div>
				<div className="min-w-0 space-y-2 sm:col-span-2 lg:col-span-3">
					<Label htmlFor="edst-shared-txn">eDST transaction no.</Label>
					<Input
						id="edst-shared-txn"
						placeholder="25-0000184-0000417"
						value={value.transactionNo}
						onChange={e => onChange({ ...value, transactionNo: e.target.value })}
						maxLength={64}
						disabled={!editable}
					/>
				</div>
			</div>
			{editable ? (
				<div className="flex flex-wrap gap-2">
					<Button type="button" size="sm" onClick={onApplyToAll} disabled={!canApply}>
						Apply to all {documentCount}
					</Button>
					<Button
						type="button"
						size="sm"
						variant="outline"
						onClick={onApplyToSelected}
						disabled={!canApply || selectedCount === 0}
					>
						Apply to selected{selectedCount > 0 ? ` (${selectedCount})` : ""}
					</Button>
					{selectedCount > 0 ? (
						<Button type="button" size="sm" variant="ghost" onClick={onClearSelection}>
							Clear selection
						</Button>
					) : null}
				</div>
			) : null}
		</section>
	)
}
