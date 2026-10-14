"use client"

import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { getApiUrl } from "@/core/lib/utils"
import {
	useDisconnectGoogleCalendarMutation,
	useGoogleCalendarStatusQuery,
} from "@/features/settings/api/settings.hooks"

export function GoogleCalendarCard() {
	const statusQuery = useGoogleCalendarStatusQuery()
	const status = statusQuery.data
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
					Sync confirmed {brand.shortName} appointments to the calendar owned by this account.
					Calendar access can be revoked at any time.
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
						<p className="text-muted-foreground text-sm">
							Confirmed appointments will be added automatically to this account&apos;s primary
							Google Calendar.
						</p>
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
