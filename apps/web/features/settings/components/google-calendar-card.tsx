"use client"

import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { getApiUrl } from "@/core/lib/utils"
import {
	useDisconnectGoogleCalendarMutation,
	useGoogleCalendarCalendarsQuery,
	useGoogleCalendarStatusQuery,
	useSelectGoogleCalendarMutation,
} from "@/features/settings/api/settings.hooks"

export function GoogleCalendarCard() {
	const statusQuery = useGoogleCalendarStatusQuery()
	const status = statusQuery.data
	const connected = status?.status === "connected" || status?.status === "reauthorize_required"
	const calendarsQuery = useGoogleCalendarCalendarsQuery(connected)
	const selectCalendar = useSelectGoogleCalendarMutation()
	const disconnect = useDisconnectGoogleCalendarMutation()

	function connect() {
		window.location.assign(
			`${getApiUrl()}/integrations/google-calendar/connect?returnPath=/settings`
		)
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<HugeiconsIcon icon={Calendar03Icon} className="size-5" strokeWidth={2} />
					Google Calendar
				</CardTitle>
				<CardDescription>
					Sync confirmed QLegal appointments to the calendar owned by this account. Calendar access
					can be revoked at any time.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				{statusQuery.isLoading ? (
					<p className="text-muted-foreground text-sm">Checking connection…</p>
				) : null}
				{statusQuery.isError ? (
					<p className="text-destructive text-sm">Could not load Calendar status.</p>
				) : null}
				{status && status.status === "not_connected" ? (
					<Button onClick={connect}>Connect Google Calendar</Button>
				) : null}
				{status && status.status !== "not_connected" ? (
					<>
						<div className="flex flex-wrap items-center gap-2">
							<Badge variant={status.status === "connected" ? "default" : "destructive"}>
								{status.status === "connected" ? "Connected" : "Reauthorization needed"}
							</Badge>
							{status.googleEmail ? (
								<span className="text-muted-foreground text-sm">{status.googleEmail}</span>
							) : null}
						</div>
						{status.status === "reauthorize_required" ? (
							<Button variant="outline" onClick={connect}>
								Reconnect Google Calendar
							</Button>
						) : null}
						<div className="space-y-2">
							<label htmlFor="google-calendar-select" className="text-sm font-medium">
								Calendar for appointments
							</label>
							<Select
								value={status.selectedCalendarId ?? undefined}
								disabled={calendarsQuery.isLoading || selectCalendar.isPending}
								onValueChange={calendarId => {
									if (!calendarId) return
									selectCalendar.mutate(
										{ calendarId },
										{
											onSuccess: () => toast.success("Appointment calendar updated"),
											onError: () => toast.error("Could not select that calendar"),
										}
									)
								}}
							>
								<SelectTrigger id="google-calendar-select" className="w-full sm:w-96">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{(calendarsQuery.data ?? []).map(calendar => (
										<SelectItem key={calendar.id} value={calendar.id}>
											{calendar.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{calendarsQuery.isError ? (
								<p className="text-destructive text-xs">Could not load writable calendars.</p>
							) : null}
						</div>
						<Button
							variant="outline"
							disabled={disconnect.isPending}
							onClick={() =>
								disconnect.mutate(undefined, {
									onSuccess: () => toast.success("Google Calendar disconnected"),
									onError: () => toast.error("Could not disconnect Google Calendar"),
								})
							}
						>
							{disconnect.isPending ? "Disconnecting…" : "Disconnect"}
						</Button>
					</>
				) : null}
			</CardContent>
		</Card>
	)
}
