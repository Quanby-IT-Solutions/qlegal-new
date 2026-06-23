"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"

import { formatSlotIso } from "../lib/constants"
import {
	buildDefaultWeekdayQuoteSlots,
	QUOTE_PROPOSED_SLOT_COUNT,
	slotsFromClientProposals,
	spreadWeeklyFromFirst,
	type QuoteTimeSlotDraft,
} from "../lib/quote-time-slots"

interface QuoteTimeSlotsPickerProps {
	value: QuoteTimeSlotDraft[]
	onChange: (next: QuoteTimeSlotDraft[]) => void
	clientProposedIsos?: string[]
	scheduleLabel?: string
	className?: string
}

export function QuoteTimeSlotsPicker({
	value,
	onChange,
	clientProposedIsos = [],
	scheduleLabel = "notarization",
	className,
}: QuoteTimeSlotsPickerProps) {
	const filledCount = value.filter(s => s.date && s.time).length

	function patchSlot(index: number, patch: Partial<QuoteTimeSlotDraft>) {
		onChange(value.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)))
	}

	function applyClientSlots() {
		if (!clientProposedIsos.length) return
		onChange(slotsFromClientProposals(clientProposedIsos))
	}

	function applyWeekdayDefaults() {
		onChange(buildDefaultWeekdayQuoteSlots())
	}

	function applyWeeklySpread() {
		onChange(spreadWeeklyFromFirst(value))
	}

	return (
		<section className={cn("space-y-3", className)}>
			<div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
				<div>
					<Label className="text-sm font-medium">
						Proposed {scheduleLabel} times ({QUOTE_PROPOSED_SLOT_COUNT} required)
					</Label>
					<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
						Offer {QUOTE_PROPOSED_SLOT_COUNT} options — your client picks one when accepting the
						quote.
					</p>
				</div>
				<p className="text-muted-foreground shrink-0 text-xs tabular-nums">
					{filledCount}/{QUOTE_PROPOSED_SLOT_COUNT} filled
				</p>
			</div>

			<div className="flex flex-wrap gap-2">
				{clientProposedIsos.length > 0 ? (
					<Button type="button" size="sm" variant="outline" onClick={applyClientSlots}>
						Use client&apos;s times
					</Button>
				) : null}
				<Button type="button" size="sm" variant="outline" onClick={applyWeekdayDefaults}>
					Next 5 weekdays · 10:00 AM
				</Button>
				<Button
					type="button"
					size="sm"
					variant="outline"
					onClick={applyWeeklySpread}
					disabled={!value[0]?.date || !value[0]?.time}
				>
					Repeat weekly from option 1
				</Button>
			</div>

			{clientProposedIsos.length > 0 ? (
				<div className="flex flex-wrap gap-2">
					{clientProposedIsos.map(iso => (
						<Button
							key={iso}
							type="button"
							size="sm"
							variant="ghost"
							className="h-auto px-2 py-1 text-xs"
							onClick={() => {
								const slot = slotsFromClientProposals([iso])[0]
								if (!slot) return
								const emptyIndex = value.findIndex(s => !s.date || !s.time)
								const target = emptyIndex >= 0 ? emptyIndex : 0
								patchSlot(target, slot)
							}}
						>
							{formatSlotIso(iso)}
						</Button>
					))}
				</div>
			) : null}

			<div className="space-y-2">
				{value.map((slot, index) => (
					<div
						key={index}
						className="bg-muted/30 grid gap-3 rounded-lg border p-3 sm:grid-cols-[auto_1fr_1fr]"
					>
						<div className="text-muted-foreground flex size-8 items-center justify-center rounded-full border bg-background text-xs font-semibold">
							{index + 1}
						</div>
						<div className="space-y-1.5">
							<Label className="text-xs" htmlFor={`quote-slot-date-${index}`}>
								Date
							</Label>
							<Input
								id={`quote-slot-date-${index}`}
								type="date"
								className="w-full"
								value={slot.date}
								onChange={e => patchSlot(index, { date: e.target.value })}
							/>
						</div>
						<div className="space-y-1.5">
							<Label className="text-xs" htmlFor={`quote-slot-time-${index}`}>
								Time
							</Label>
							<Input
								id={`quote-slot-time-${index}`}
								type="time"
								className="w-full"
								value={slot.time}
								onChange={e => patchSlot(index, { time: e.target.value })}
							/>
						</div>
					</div>
				))}
			</div>
		</section>
	)
}
