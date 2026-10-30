"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import {
	useScpEnbSubmitScheduleQuery,
	useSetScpEnbSubmitScheduleMutation,
} from "@/features/admin/api/admin-scp-submit-date.hooks"

function calendarDayKey(date: Date): string {
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, "0")
	const day = String(date.getDate()).padStart(2, "0")
	return `${year}-${month}-${day}`
}

function parseCalendarDay(value: string): Date {
	const [year = 1970, month = 1, day = 1] = value
		.split("-")
		.map(part => Number.parseInt(part, 10))
	return new Date(year, month - 1, day)
}

function formatCalendarDay(value: string): string {
	return parseCalendarDay(value).toLocaleDateString("en-PH", {
		day: "numeric",
		month: "long",
		year: "numeric",
	})
}

export function AdminScpSubmitDateContent() {
	const scheduleQ = useScpEnbSubmitScheduleQuery()
	const save = useSetScpEnbSubmitScheduleMutation()
	const [selected, setSelected] = React.useState<Date | undefined>(undefined)
	const savedOn = scheduleQ.data?.enabledOn ?? null

	React.useEffect(() => {
		setSelected(savedOn ? parseCalendarDay(savedOn) : undefined)
	}, [savedOn])

	const selectedKey = selected ? calendarDayKey(selected) : null
	const dirty = selectedKey !== savedOn

	async function persist(enabledOn: string | null) {
		try {
			await save.mutateAsync({ enabledOn })
			toast.success(
				enabledOn
					? `SCP upload for that month opens on ${formatCalendarDay(enabledOn)}.`
					: "Cleared. Books open again only after the month ends."
			)
		} catch (error) {
			const message = error instanceof Error ? error.message : "Could not save the date"
			toast.error(message)
		}
	}

	return (
		<div className="space-y-4">
			{scheduleQ.isError ? (
				<p className="text-destructive text-sm">
					Could not load the SCP submit date.
					{scheduleQ.error instanceof Error && scheduleQ.error.message
						? ` ${scheduleQ.error.message}`
						: ""}
				</p>
			) : null}

			<p className="text-muted-foreground max-w-xl text-sm">
				{savedOn
					? `That month's book can be uploaded to the Supreme Court on or after ${formatCalendarDay(savedOn)}.`
					: "No early date is set. A monthly book can be uploaded only after that month has ended."}
			</p>

			<div className="w-fit rounded-lg border p-2">
				<Calendar
					mode="single"
					selected={selected}
					onSelect={setSelected}
					disabled={scheduleQ.isLoading || save.isPending}
				/>
			</div>

			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					onClick={() => persist(selectedKey)}
					disabled={!selectedKey || !dirty || save.isPending}
				>
					Save date
				</Button>
				<Button
					type="button"
					variant="outline"
					onClick={() => persist(null)}
					disabled={!savedOn || save.isPending}
				>
					Use month end
				</Button>
			</div>
		</div>
	)
}
