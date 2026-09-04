"use client"

import * as React from "react"
import { format, startOfDay } from "date-fns"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { ScrollArea } from "@/core/components/ui/scroll-area"
import { cn } from "@/core/lib/utils"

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

const TIME_SLOTS = [
	"09:00",
	"09:30",
	"10:00",
	"10:30",
	"11:00",
	"11:30",
	"12:00",
	"12:30",
	"13:00",
	"13:30",
	"14:00",
	"14:30",
	"15:00",
	"15:30",
	"16:00",
	"16:30",
	"17:00",
	"17:30",
]

function toDatetimeLocalValue(date: Date, time: string): string {
	return `${format(date, "yyyy-MM-dd")}T${time}`
}

function formatSelectedSlot(value: string): string {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return value
	return format(date, "MMM d, h:mm a")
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
	const today = React.useMemo(() => startOfDay(new Date()), [])
	const [date, setDate] = React.useState<Date>(today)
	const selectedSlots = values.map(value => value.trim()).filter(Boolean)
	const selectedSet = new Set(selectedSlots)

	function emitSelected(nextSelected: string[]) {
		onChange([
			...nextSelected.slice(0, QUOTE_AVAILABILITY_SLOT_COUNT),
			...Array.from(
				{ length: Math.max(QUOTE_AVAILABILITY_SLOT_COUNT - nextSelected.length, 0) },
				() => ""
			),
		])
	}

	function toggleSlot(time: string) {
		const value = toDatetimeLocalValue(date, time)
		if (selectedSet.has(value)) {
			emitSelected(selectedSlots.filter(slot => slot !== value))
			return
		}
		if (selectedSlots.length >= QUOTE_AVAILABILITY_SLOT_COUNT) return
		emitSelected([...selectedSlots, value])
	}

	return (
		<section className="space-y-3">
			<div className="space-y-1">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h3 className="text-sm font-medium">ENP availability</h3>
					<span className="text-muted-foreground text-xs">
						{selectedSlots.length} of {QUOTE_AVAILABILITY_SLOT_COUNT} selected
					</span>
				</div>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Offer {QUOTE_AVAILABILITY_SLOT_COUNT} times the notary may be available. The client picks
					one when they accept the quote.
				</p>
			</div>
			<div className="rounded-lg border">
				<div className="flex max-sm:flex-col">
					<Calendar
						className="p-2 sm:pe-5"
						disabled={[{ before: today }]}
						mode="single"
						onSelect={newDate => {
							if (newDate) setDate(newDate)
						}}
						selected={date}
					/>
					<div className="relative w-full max-sm:h-48 sm:w-44">
						<div className="absolute inset-0 py-4 max-sm:border-t">
							<ScrollArea className="h-full sm:border-s">
								<div className="space-y-3">
									<div className="flex h-5 shrink-0 items-center px-5">
										<p className="text-sm font-medium">{format(date, "EEEE, d")}</p>
									</div>
									<div className="grid gap-1.5 px-5 max-sm:grid-cols-2">
										{TIME_SLOTS.map(time => {
											const value = toDatetimeLocalValue(date, time)
											const selected = selectedSet.has(value)
											const full = selectedSlots.length >= QUOTE_AVAILABILITY_SLOT_COUNT
											return (
												<Button
													key={time}
													type="button"
													className="w-full"
													disabled={disabled || (full && !selected)}
													onClick={() => toggleSlot(time)}
													size="sm"
													variant={selected ? "default" : "outline"}
												>
													{time}
												</Button>
											)
										})}
									</div>
								</div>
							</ScrollArea>
						</div>
					</div>
				</div>
			</div>
			{selectedSlots.length > 0 ? (
				<div className="flex flex-wrap gap-1.5">
					{selectedSlots.map(slot => (
						<button
							key={slot}
							type="button"
							disabled={disabled}
							onClick={() => emitSelected(selectedSlots.filter(value => value !== slot))}
							className={cn(
								"bg-secondary text-secondary-foreground hover:bg-secondary/80 rounded-md px-2 py-1 text-xs font-medium",
								disabled && "pointer-events-none opacity-50"
							)}
						>
							{formatSelectedSlot(slot)}
						</button>
					))}
				</div>
			) : null}
		</section>
	)
}
