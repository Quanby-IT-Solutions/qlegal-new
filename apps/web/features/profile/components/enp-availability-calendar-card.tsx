"use client"

import * as React from "react"
import {
	AvailabilityMonthCalendar,
	monthDateKeys,
	startOfMonth,
	type AvailabilityDays,
	type AvailabilitySchedule,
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

type AvailabilityPurpose = "notarization" | "consultation"

type AvailabilityDaysPatch = Record<string, string[] | null>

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

function timesEqual(left: string[] | undefined, right: string[] | undefined): boolean {
	const a = left ?? null
	const b = right ?? null
	if (a === null && b === null) return true
	if (a === null || b === null) return false
	if (a.length !== b.length) return false
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) return false
	}
	return true
}

/**
 * Build an update patch: null clears a saved override; arrays set Open/Off.
 * Unchanged keys are omitted.
 */
function buildAvailabilityPatch(
	saved: AvailabilityDays,
	draft: AvailabilityDays
): AvailabilityDaysPatch | null {
	const patch: AvailabilityDaysPatch = {}
	const keys = new Set([...Object.keys(saved), ...Object.keys(draft)])
	for (const key of keys) {
		const inDraft = Object.prototype.hasOwnProperty.call(draft, key)
		const inSaved = Object.prototype.hasOwnProperty.call(saved, key)
		if (!inDraft && inSaved) {
			patch[key] = null
			continue
		}
		if (inDraft && !timesEqual(draft[key], saved[key])) {
			patch[key] = draft[key] ?? []
		}
	}
	return Object.keys(patch).length > 0 ? patch : null
}

/** Overlay explicit draft patches onto effective (booking) hours for display. */
function mergeDisplayDays(
	effective: AvailabilityDays,
	explicit: AvailabilityDays
): AvailabilityDays {
	return { ...effective, ...explicit }
}

export function EnpAvailabilityCalendarCard({
	className,
	title = "Schedule & Availability",
	description,
	purposes = ["notarization", "consultation"],
	source,
}: {
	className?: string
	title?: string
	description?: string
	/** Lawyers only set consultation hours. ENPs/secretary get both on one calendar. */
	purposes?: AvailabilityPurpose[]
	/** When set, edit another person's schedule instead of the signed-in ENP. */
	source?: {
		data: GetMyEnpAvailabilityResult | undefined
		isPending: boolean
		isSaving: boolean
		save: (input: UpdateMyEnpAvailability) => Promise<unknown>
		onMonthRangeChange?: (range: { fromDate: string; toDate: string }) => void
	}
}) {
	const [month, setMonth] = React.useState(() => startOfMonth(new Date()))
	const range = React.useMemo(() => monthDateKeys(month), [month])
	const showNotarization = purposes.includes("notarization")
	const showConsultation = purposes.includes("consultation")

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

	const savedExplicitNotarization = React.useMemo<AvailabilityDays>(
		() => availability?.days ?? {},
		[availability?.days]
	)
	const savedExplicitConsultation = React.useMemo<AvailabilityDays>(
		() => availability?.consultationDays ?? {},
		[availability?.consultationDays]
	)
	const effectiveNotarization = React.useMemo<AvailabilityDays>(
		() => availability?.effectiveDays ?? {},
		[availability?.effectiveDays]
	)
	const effectiveConsultation = React.useMemo<AvailabilityDays>(
		() => availability?.effectiveConsultationDays ?? {},
		[availability?.effectiveConsultationDays]
	)

	/** Drafts are explicit-only maps (what we display as overrides). */
	const [draftNotarization, setDraftNotarization] = React.useState<AvailabilityDays | null>(null)
	const [draftConsultation, setDraftConsultation] = React.useState<AvailabilityDays | null>(null)

	const explicitNotarization = draftNotarization ?? savedExplicitNotarization
	const explicitConsultation = draftConsultation ?? savedExplicitConsultation
	const displayNotarization = mergeDisplayDays(effectiveNotarization, explicitNotarization)
	const displayConsultation = mergeDisplayDays(effectiveConsultation, explicitConsultation)

	const notarizationDirty =
		draftNotarization !== null && !daysEqual(draftNotarization, savedExplicitNotarization)
	const consultationDirty =
		draftConsultation !== null && !daysEqual(draftConsultation, savedExplicitConsultation)
	const dirty = notarizationDirty || consultationDirty

	React.useEffect(() => {
		setDraftNotarization(null)
		setDraftConsultation(null)
	}, [range.fromDate, range.toDate])

	const onMonthRangeChange = source?.onMonthRangeChange
	React.useEffect(() => {
		onMonthRangeChange?.(range)
	}, [range.fromDate, range.toDate, onMonthRangeChange])

	const schedules = React.useMemo(() => {
		const next: AvailabilitySchedule[] = []
		if (showNotarization) {
			next.push({
				id: "notarization",
				shortLabel: "N",
				label: "Notarization",
				tone: "green",
				days: displayNotarization,
				explicitDays: explicitNotarization,
			})
		}
		if (showConsultation) {
			next.push({
				id: "consultation",
				shortLabel: "C",
				label: "Consultation",
				tone: "blue",
				days: displayConsultation,
				explicitDays: explicitConsultation,
			})
		}
		return next
	}, [
		showNotarization,
		showConsultation,
		displayNotarization,
		displayConsultation,
		explicitNotarization,
		explicitConsultation,
	])

	function handleSchedulesChange(next: AvailabilitySchedule[]) {
		for (const schedule of next) {
			if (schedule.id === "notarization") {
				setDraftNotarization(schedule.explicitDays ?? {})
			}
			if (schedule.id === "consultation") {
				setDraftConsultation(schedule.explicitDays ?? {})
			}
		}
	}

	function handleMonthChange(next: Date) {
		setMonth(startOfMonth(next))
	}

	async function handleSave() {
		const payload: UpdateMyEnpAvailability = {}
		if (notarizationDirty && draftNotarization) {
			const patch = buildAvailabilityPatch(savedExplicitNotarization, draftNotarization)
			if (patch) payload.days = patch
		}
		if (consultationDirty && draftConsultation) {
			const patch = buildAvailabilityPatch(savedExplicitConsultation, draftConsultation)
			if (patch) payload.consultationDays = patch
		}
		if (!payload.days && !payload.consultationDays) return
		try {
			if (source) await source.save(payload)
			else await selfSave.mutateAsync(payload)
			toast.success("Availability saved — clients see these hours when booking")
			setDraftNotarization(null)
			setDraftConsultation(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save schedule")
		}
	}

	const defaultDescription =
		showNotarization && showConsultation
			? "One calendar for both services. Blank days are not bookable — click a day to open hours, or Clear to remove Off/Open."
			: showConsultation
				? "Blank days are not bookable — click a day to set hours, or Clear to remove Off/Open."
				: "Blank days are not bookable — click a day to set hours, or Clear to remove Off/Open."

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
								onClick={() => {
									setDraftNotarization(null)
									setDraftConsultation(null)
								}}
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
					{description ?? defaultDescription} 30-minute slots · {timeZoneLabel}
				</p>

				{isPending && !availability ? (
					<div className="space-y-2">
						<Skeleton className="h-8 w-48" />
						<Skeleton className="h-64 w-full rounded-xl" />
					</div>
				) : (
					<AvailabilityMonthCalendar
						className="[&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:border-input! [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:bg-background! [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button:hover]:bg-accent! [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button:focus-visible]:outline-ring [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:h-9! [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:shrink-0 [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:rounded-lg [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:border! [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:px-3! [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:py-2! [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:text-sm! [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:leading-5! [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:font-medium [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button]:shadow-xs [&_:is(.fca-day-panel__header,.fca-day-editor__header)>button:focus-visible]:outline-2 [&_:is(.fca-day-panel__header,.fca-day-editor__header)>div]:min-w-0 [&_:is(.fca-day-panel__header,.fca-day-editor__header)>div]:flex-1"
						schedules={schedules}
						onSchedulesChange={handleSchedulesChange}
						month={month}
						onMonthChange={handleMonthChange}
						timeZone={timeZone}
						disabled={isSaving}
					/>
				)}

				<p className="text-muted-foreground text-center text-[0.7rem]">
					{dirty
						? "Unsaved changes — press Save schedule."
						: "Open = bookable · Off = closed override · Blank = no override (use Clear)"}
				</p>
			</CardContent>
		</Card>
	)
}
