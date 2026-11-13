"use client"

import * as React from "react"
import {
	AvailabilityMonthCalendar,
	monthDateKeys,
	startOfMonth,
	type AvailabilityDays,
} from "@cla404/full-calendar-availability"
import "@cla404/full-calendar-availability/styles.css"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { GetMyEnpAvailabilityResult, UpdateMyEnpAvailability } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import {
	useMyEnpAvailabilityQuery,
	useUpdateMyEnpAvailabilityMutation,
} from "@/features/appointments/api/appointments.hooks"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

const DEFAULT_TIME_ZONE = "Asia/Manila"

function daysEqual(a: AvailabilityDays, b: AvailabilityDays): boolean {
	const keys = new Set([...Object.keys(a), ...Object.keys(b)])
	for (const key of keys) {
		const left = a[key] ?? null
		const right = b[key] ?? null
		if (left === null && right === null) continue
		if (left === null || right === null) return false
		if (left.length !== right.length) return false
		for (let i = 0; i < left.length; i++) {
			if (left[i] !== right[i]) return false
		}
	}
	return true
}

export function EnpAvailabilityCalendarCard({
	className,
	title = "Schedule & Availability",
	description,
	source,
}: {
	className?: string
	title?: string
	description?: string
	/** When set, edit another person's schedule instead of the signed-in ENP. */
	source?: {
		data: GetMyEnpAvailabilityResult | undefined
		isPending: boolean
		isSaving: boolean
		save: (input: UpdateMyEnpAvailability) => Promise<unknown>
		/** Keep query in sync when the visible month changes (secretary). */
		onMonthRangeChange?: (range: { fromDate: string; toDate: string }) => void
	}
}) {
	const [month, setMonth] = React.useState(() => startOfMonth(new Date()))
	const range = React.useMemo(() => monthDateKeys(month), [month])

	const selfQuery = useMyEnpAvailabilityQuery({
		fromDate: range.fromDate,
		toDate: range.toDate,
		enabled: !source,
	})
	const selfSave = useUpdateMyEnpAvailabilityMutation()

	const availability = source?.data ?? selfQuery.data
	const isPending = source ? source.isPending : selfQuery.isPending
	const isSaving = source ? source.isSaving : selfSave.isPending
	const timeZone = availability?.timeZone ?? DEFAULT_TIME_ZONE
	const timeZoneLabel = timeZone.replace(/_/g, " ")

	const savedDays = React.useMemo<AvailabilityDays>(
		() => availability?.days ?? {},
		[availability?.days]
	)
	const [draft, setDraft] = React.useState<AvailabilityDays | null>(null)
	const value = draft ?? savedDays
	const dirty = draft !== null && !daysEqual(draft, savedDays)

	React.useEffect(() => {
		setDraft(null)
	}, [range.fromDate, range.toDate])

	const onMonthRangeChange = source?.onMonthRangeChange
	React.useEffect(() => {
		onMonthRangeChange?.(range)
	}, [range.fromDate, range.toDate, onMonthRangeChange])

	function handleMonthChange(next: Date) {
		setMonth(startOfMonth(next))
	}

	async function handleSave() {
		if (!draft) return
		try {
			if (source) await source.save({ days: draft })
			else await selfSave.mutateAsync({ days: draft })
			toast.success("Availability saved — clients see these hours when booking")
			setDraft(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save schedule")
		}
	}

	return (
		<Card id={tourAnchors.profileScheduleAvailability} className={cn("scroll-mt-24", className)}>
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<HugeiconsIcon
						icon={Calendar03Icon}
						strokeWidth={1.75}
						className="text-primary size-4.5"
						aria-hidden
					/>
					{title}
				</CardTitle>
				<CardAction className="flex items-center gap-2">
					{dirty ? (
						<>
							<Button
								variant="ghost"
								size="xs"
								type="button"
								disabled={isSaving}
								onClick={() => setDraft(null)}
							>
								Discard
							</Button>
							<Button size="xs" type="button" disabled={isSaving} onClick={() => void handleSave()}>
								{isSaving ? "Saving…" : "Save schedule"}
							</Button>
						</>
					) : null}
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-3">
				<p className="text-muted-foreground text-xs">
					{description ??
						"Click a day to set open hours. Saved days override your weekly defaults for that date."}{" "}
					30-minute slots · {timeZoneLabel}
				</p>

				{isPending && !availability ? (
					<div className="space-y-2">
						<Skeleton className="h-8 w-48" />
						<Skeleton className="h-64 w-full rounded-xl" />
					</div>
				) : (
					<AvailabilityMonthCalendar
						value={value}
						onChange={setDraft}
						month={month}
						onMonthChange={handleMonthChange}
						timeZone={timeZone}
						disabled={isSaving}
					/>
				)}

				<p className="text-muted-foreground text-center text-[0.7rem]">
					{dirty
						? "Unsaved changes — press Save schedule."
						: "Green = open day · Rose = closed · Dash = not set (weekly/default applies)"}
				</p>
			</CardContent>
		</Card>
	)
}
