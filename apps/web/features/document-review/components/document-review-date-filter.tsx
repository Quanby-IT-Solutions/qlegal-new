"use client"

import * as React from "react"
import type { DateRange } from "react-day-picker"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { cn } from "@/core/lib/utils"

import {
	DOCUMENT_REVIEW_DATE_FILTERS,
	formatDocumentReviewDateRange,
	isDocumentReviewDateRange,
	type DocumentReviewDateFilter,
} from "../lib/document-review-date-filter"
import { DocumentReviewFilterTrigger } from "./document-review-filter-trigger"

interface DocumentReviewDateFilterMenuProps {
	value: DocumentReviewDateFilter
	onChange: (value: DocumentReviewDateFilter) => void
}

function dateFilterLabel(value: DocumentReviewDateFilter): string {
	if (isDocumentReviewDateRange(value)) return formatDocumentReviewDateRange(value)
	return DOCUMENT_REVIEW_DATE_FILTERS.find(f => f.key === value)?.label ?? "All time"
}

/** Upload date, folded into one button: quick presets on the left, any day or span on the right. */
export function DocumentReviewDateFilterMenu({
	value,
	onChange,
}: DocumentReviewDateFilterMenuProps) {
	const isMobile = useIsMobile()
	const [open, setOpen] = React.useState(false)
	const [draft, setDraft] = React.useState<DateRange | undefined>(undefined)

	function handleOpenChange(next: boolean) {
		if (next) {
			setDraft(isDocumentReviewDateRange(value) ? { from: value.from, to: value.to } : undefined)
		}
		setOpen(next)
	}

	function choose(next: DocumentReviewDateFilter) {
		onChange(next)
		setOpen(false)
	}

	const draftLabel = draft?.from
		? formatDocumentReviewDateRange({ from: draft.from, to: draft.to ?? draft.from })
		: "Pick a day, or a first and last day"

	return (
		<Popover open={open} onOpenChange={handleOpenChange}>
			<PopoverTrigger
				render={
					<DocumentReviewFilterTrigger
						label="Uploaded"
						value={dateFilterLabel(value)}
						active={value !== "all"}
					/>
				}
			/>
			<PopoverContent align="start" className="w-auto max-w-[calc(100vw-2rem)] p-0">
				<div className="flex flex-col sm:flex-row">
					<div className="border-border flex gap-1 overflow-x-auto border-b p-2 sm:w-36 sm:flex-col sm:border-r sm:border-b-0">
						{DOCUMENT_REVIEW_DATE_FILTERS.map(option => {
							const active = value === option.key
							return (
								<button
									key={option.key}
									type="button"
									aria-pressed={active}
									onClick={() => choose(option.key)}
									className={cn(
										"focus-visible:ring-ring/50 h-8 shrink-0 rounded-lg px-3 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-[3px]",
										active
											? "bg-primary/10 text-primary"
											: "text-muted-foreground hover:bg-muted hover:text-foreground"
									)}
								>
									{option.label}
								</button>
							)
						})}
					</div>
					<div>
						<Calendar
							mode="range"
							numberOfMonths={isMobile ? 1 : 2}
							defaultMonth={draft?.from ?? new Date()}
							selected={draft}
							onSelect={setDraft}
							disabled={{ after: new Date() }}
						/>
						<div className="border-border flex items-center justify-between gap-3 border-t p-2.5">
							<p className="text-muted-foreground text-xs tabular-nums">{draftLabel}</p>
							<div className="flex gap-1.5">
								<Button variant="ghost" size="sm" onClick={() => setDraft(undefined)}>
									Reset
								</Button>
								<Button
									size="sm"
									disabled={!draft?.from}
									onClick={() =>
										draft?.from && choose({ from: draft.from, to: draft.to ?? draft.from })
									}
								>
									Apply
								</Button>
							</div>
						</div>
					</div>
				</div>
			</PopoverContent>
		</Popover>
	)
}
