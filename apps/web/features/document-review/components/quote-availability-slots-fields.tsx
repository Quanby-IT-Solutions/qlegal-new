"use client"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

/** Keep in sync with backend `QUOTE_PROPOSED_SLOT_COUNT`. */
export const QUOTE_AVAILABILITY_SLOT_COUNT = 5

export function emptyQuoteAvailabilitySlotValues(): string[] {
	return Array.from({ length: QUOTE_AVAILABILITY_SLOT_COUNT }, () => "")
}

export function isoFromDatetimeLocal(value: string): string {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) {
		throw new Error("Each offered time must be a valid date and time")
	}
	return date.toISOString()
}

export function parseRequiredQuoteAvailabilitySlots(values: string[]): string[] {
	const filled = values.map(value => value.trim()).filter(Boolean)
	if (filled.length !== QUOTE_AVAILABILITY_SLOT_COUNT) {
		throw new Error(`Offer exactly ${QUOTE_AVAILABILITY_SLOT_COUNT} available times`)
	}
	return filled.map(isoFromDatetimeLocal)
}

export function QuoteAvailabilitySlotsFields({
	values,
	onChange,
	disabled = false,
}: {
	values: string[]
	onChange: (values: string[]) => void
	disabled?: boolean
}) {
	return (
		<section className="space-y-3">
			<div className="space-y-1">
				<h3 className="text-sm font-medium">ENP availability</h3>
				<p className="text-muted-foreground text-xs">
					Offer {QUOTE_AVAILABILITY_SLOT_COUNT} times the notary may be available. The client picks one
					when they accept the quote.
				</p>
			</div>
			<div className="grid gap-3 sm:grid-cols-2">
				{values.map((value, index) => (
					<div key={index} className="space-y-1.5">
						<Label htmlFor={`quote-slot-${index}`}>Time {index + 1}</Label>
						<Input
							id={`quote-slot-${index}`}
							type="datetime-local"
							required
							disabled={disabled}
							value={value}
							onChange={event => {
								const next = [...values]
								next[index] = event.target.value
								onChange(next)
							}}
						/>
					</div>
				))}
			</div>
		</section>
	)
}
