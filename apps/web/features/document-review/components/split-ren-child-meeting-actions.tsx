"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useQueries, useQueryClient } from "@tanstack/react-query"

import type { Appointment, SessionSignerSlot } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

import {
	splitRenSignerMeetings,
	startRenSignerMeetingLabel,
} from "../lib/ren-signer-meeting-schedules"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function SplitRenChildMeetingActions({
	childAppointmentIds,
	slots,
}: {
	childAppointmentIds: string[]
	slots: SessionSignerSlot[]
}) {
	const queryClient = useQueryClient()
	const meetings = splitRenSignerMeetings({ slots, childAppointmentIds })
	const childQueries = useQueries({
		queries: childAppointmentIds.map(id => ({
			...api.appointment.get.queryOptions({
				input: { id },
			}),
			enabled: Boolean(id),
			staleTime: 15 * 1000,
		})),
	})
	const childIdsKey = childAppointmentIds.join(",")

	React.useEffect(() => {
		const ids = new Set(childAppointmentIds)
		return subscribeQlegalEvent("appointments:updated", payload => {
			if (!ids.has(payload.appointmentId)) return
			void queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: payload.appointmentId } }),
			})
		})
	}, [childIdsKey, queryClient, childAppointmentIds])

	return (
		<>
			{meetings.map((meeting, index) => {
				const appointment = childQueries[index]?.data as Appointment | undefined
				const started = appointment?.status === "in_session" && appointment.canRejoin
				const startWindowOpen = appointment?.canStart === true
				const lobbyHref = `/appointments/${meeting.childAppointmentId}/lobby` as Route
				const startLabel = startRenSignerMeetingLabel(meeting.label)

				if (started) {
					return (
						<Link
							key={meeting.childAppointmentId}
							href={lobbyHref}
							className={buttonVariants({ variant: index === 0 ? "default" : "outline" })}
						>
							Join {meeting.label} meeting
						</Link>
					)
				}

				if (startWindowOpen) {
					return (
						<Link
							key={meeting.childAppointmentId}
							href={lobbyHref}
							className={buttonVariants({ variant: index === 0 ? "default" : "outline" })}
						>
							{startLabel}
						</Link>
					)
				}

				return (
					<span
						key={meeting.childAppointmentId}
						className="inline-flex flex-wrap items-center gap-2"
					>
						<Button
							type="button"
							disabled
							variant={index === 0 ? "default" : "outline"}
							title="Start opens shortly before the scheduled signing time."
						>
							{startLabel}
						</Button>
						<Link href={lobbyHref} className={buttonVariants({ variant: "outline" })}>
							Prepare lobby
						</Link>
					</span>
				)
			})}
		</>
	)
}
