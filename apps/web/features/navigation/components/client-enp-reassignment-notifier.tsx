"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

const RECENT_ALERT_TTL_MS = 60_000
const recentAlertIds = new Set<string>()

function markAlerted(appointmentId: string) {
	if (recentAlertIds.has(appointmentId)) return false
	recentAlertIds.add(appointmentId)
	window.setTimeout(() => recentAlertIds.delete(appointmentId), RECENT_ALERT_TTL_MS)
	return true
}

async function fetchAppointment(appointmentId: string): Promise<Appointment | null> {
	try {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
		return (await (orpcClient as any).appointment.get({
			id: appointmentId,
		})) as Appointment
	} catch {
		return null
	}
}

export function ClientEnpReassignmentNotifier() {
	const router = useRouter()
	const queryClient = useQueryClient()

	React.useEffect(() => {
		const openAppointments = () => {
			router.push("/appointments" as Route)
		}

		const offRequested = subscribeQlegalEvent("appointment-reassignment:requested", payload => {
			const appointmentId = payload.appointmentId
			if (!markAlerted(appointmentId)) return

			void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
			void queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
			})

			void fetchAppointment(appointmentId).then(appointment => {
				const title = appointment?.title?.trim()
				toast.message("ENP change requested", {
					id: `enp-reassignment-${appointmentId}`,
					description: title
						? `${title} has a proposed replacement ENP.`
						: "Your appointment has a proposed replacement ENP.",
					duration: 12_000,
					action: {
						label: "Review",
						onClick: openAppointments,
					},
				})
			})
		})

		return () => {
			offRequested()
		}
	}, [queryClient, router])

	return null
}
