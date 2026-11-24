"use client"

import * as React from "react"

import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { toDateKeyInZone } from "@/core/lib/to-date-key-in-zone"
import { cn } from "@/core/lib/utils"
import { useEnpOpenSlotsQuery } from "@/features/appointments/api/appointments.hooks"
import { formatFullDateLabel } from "@/features/profile/lib/enp-sample-schedule"

interface FindNotaryAvailabilityPanelProps {
	notaryId: string
	/** When false, time slots cannot be booked — dates remain browsable. */
	interactive?: boolean
	/**
	 * Poll for ENP schedule changes while this panel is mounted (booking dialog open).
	 * Defaults to true so clients see blocks without a full page refresh.
	 */
	live?: boolean
	className?: string
	onSelectedSlotChange?: (
		slot: { dateKey: string; time: string; date: Date; scheduledAtIso: string } | null
	) => void
}

function groupSlotsByDay(
	slots: string[],
	timeZone: string
): Map<string, { date: Date; isos: string[] }> {
	const groups = new Map<string, { date: Date; isos: string[] }>()
	for (const iso of slots) {
		const date = new Date(iso)
		if (Number.isNaN(date.getTime())) continue
		const key = toDateKeyInZone(date, timeZone)
		const existing = groups.get(key)
		if (existing) {
			existing.isos.push(iso)
		} else {
			groups.set(key, { date, isos: [iso] })
		}
	}
	return groups
}

function formatSlotTime(iso: string, timeZone: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return new Intl.DateTimeFormat("en-PH", {
		timeZone,
		hour: "numeric",
		minute: "2-digit",
	}).format(d)
}

export function FindNotaryAvailabilityPanel({
	notaryId,
	interactive = true,
	live = true,
	className,
	onSelectedSlotChange,
}: FindNotaryAvailabilityPanelProps) {
	const slotsQ = useEnpOpenSlotsQuery(notaryId, {
		enabled: Boolean(notaryId),
		live,
		purpose: "consultation",
	})
	const timeZone = slotsQ.data?.timeZone ?? "Asia/Manila"
	const slots = slotsQ.data?.slots ?? []
	const durationMinutes = slotsQ.data?.slotDurationMinutes ?? 30

	const [selectedIso, setSelectedIso] = React.useState<string | null>(null)
	const [focusedDateKey, setFocusedDateKey] = React.useState<string | null>(null)
	const onSelectedSlotChangeRef = React.useRef(onSelectedSlotChange)
	// eslint-disable-next-line react-hooks/refs
	onSelectedSlotChangeRef.current = onSelectedSlotChange

	React.useEffect(() => {
		setSelectedIso(null)
		setFocusedDateKey(null)
		onSelectedSlotChangeRef.current?.(null)
	}, [notaryId])

	React.useEffect(() => {
		if (!interactive) {
			setSelectedIso(null)
			onSelectedSlotChangeRef.current?.(null)
		}
	}, [interactive])

	const grouped = React.useMemo(() => groupSlotsByDay(slots, timeZone), [slots, timeZone])
	const dayKeys = React.useMemo(() => [...grouped.keys()].toSorted(), [grouped])
	const slotSet = React.useMemo(() => new Set(slots), [slots])

	React.useEffect(() => {
		if (dayKeys.length === 0) {
			setFocusedDateKey(null)
			return
		}
		setFocusedDateKey(prev => (prev && grouped.has(prev) ? prev : dayKeys[0]!))
	}, [dayKeys, grouped])

	/** Drop selection if ENP blocked that slot after we loaded it. */
	React.useEffect(() => {
		if (!selectedIso) return
		if (slotSet.has(selectedIso)) return
		setSelectedIso(null)
		onSelectedSlotChangeRef.current?.(null)
	}, [selectedIso, slotSet])

	const focused = focusedDateKey ? grouped.get(focusedDateKey) : undefined
	const focusedIsos = focused?.isos ?? []

	function selectSlot(iso: string) {
		if (!interactive) return
		const date = new Date(iso)
		if (Number.isNaN(date.getTime())) return
		const dateKey = toDateKeyInZone(date, timeZone)
		setSelectedIso(iso)
		setFocusedDateKey(dateKey)
		onSelectedSlotChangeRef.current?.({
			dateKey,
			time: formatSlotTime(iso, timeZone),
			date,
			scheduledAtIso: iso,
		})
	}

	if (slotsQ.isPending) {
		return (
			<div className={cn("space-y-3", className)}>
				<LoadingState message="Loading available times…" />
			</div>
		)
	}

	if (slotsQ.isError) {
		return (
			<div className={cn("space-y-3", className)}>
				<ErrorState
					message="Could not load available times."
					onRetry={() => void slotsQ.refetch()}
				/>
			</div>
		)
	}

	if (slots.length === 0) {
		return (
			<div className={cn("space-y-3", className)}>
				<p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
					No open slots in the next two weeks for this lawyer.
				</p>
			</div>
		)
	}

	return (
		<div className={cn("space-y-4", className)}>
			<div className="space-y-0.5">
				<p className="text-sm font-medium">Available times</p>
				<p className="text-muted-foreground text-xs">
					{slots.length} open slot{slots.length === 1 ? "" : "s"} · {durationMinutes}-minute
					sessions · {timeZone.replaceAll("_", " ")}
				</p>
			</div>

			<div className="flex gap-2 overflow-x-auto pb-1">
				{dayKeys.map(key => {
					const day = grouped.get(key)
					if (!day) return null
					const active = key === focusedDateKey
					return (
						<button
							key={key}
							type="button"
							onClick={() => setFocusedDateKey(key)}
							className={cn(
								"min-w-[4.5rem] shrink-0 rounded-lg border px-3 py-2 text-center transition-colors",
								"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
								active
									? "border-primary bg-primary/5 text-foreground"
									: "hover:bg-muted/50 text-muted-foreground"
							)}
						>
							<p className="text-[0.65rem] font-medium uppercase">
								{new Intl.DateTimeFormat("en-PH", {
									timeZone,
									weekday: "short",
								}).format(day.date)}
							</p>
							<p className="text-sm font-semibold tabular-nums">
								{new Intl.DateTimeFormat("en-PH", {
									timeZone,
									month: "short",
									day: "numeric",
								}).format(day.date)}
							</p>
							<p className="text-muted-foreground mt-0.5 text-[0.65rem]">
								{day.isos.length} slot{day.isos.length === 1 ? "" : "s"}
							</p>
						</button>
					)
				})}
			</div>

			{focused ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs">
						{formatFullDateLabel(focused.date)} · pick a time to continue
					</p>
					<div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-3 md:grid-cols-4">
						{focusedIsos.map(iso => {
							const selected = selectedIso === iso
							const label = formatSlotTime(iso, timeZone)
							return (
								<button
									key={iso}
									type="button"
									disabled={!interactive}
									aria-pressed={selected}
									onClick={() => selectSlot(iso)}
									className={cn(
										"rounded-lg border px-3 py-2 text-sm transition-colors",
										"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
										!interactive && "cursor-default opacity-80",
										selected
											? "border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40"
											: "hover:bg-muted/50"
									)}
								>
									{label}
								</button>
							)
						})}
					</div>
				</div>
			) : null}
		</div>
	)
}
