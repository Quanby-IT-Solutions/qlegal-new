"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { appointmentLobbyPath } from "@/features/appointments/lib/appointment-lobby-routes"
import {
	clientAppointmentCancelledToastCopy,
	clientAppointmentRescheduledToastCopy,
	clientBookingQuoteSentToastCopy,
	clientRenSessionReadyToastCopy,
} from "@/features/appointments/lib/client-appointment-lifecycle-toast"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

const RECENT_ALERT_TTL_MS = 60_000
const recentAlertKeys = new Set<string>()

function markAlerted(key: string): boolean {
	if (recentAlertKeys.has(key)) return false
	recentAlertKeys.add(key)
	window.setTimeout(() => recentAlertKeys.delete(key), RECENT_ALERT_TTL_MS)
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

function invalidateAppointment(
	queryClient: ReturnType<typeof useQueryClient>,
	appointmentId: string
) {
	void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
	void queryClient.invalidateQueries({
		queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
	})
	void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
}

/**
 * Client-only global listener: toast when an ENP cancels a booking, sends a quote,
 * reschedules a meeting, starts a REN session, or initiates document signing — even
 * if the client is not on the detail page. Never mounts for ENP roles (see site-nav).
 */
export function ClientAppointmentLifecycleNotifier() {
	const router = useRouter()
	const pathname = usePathname()
	const queryClient = useQueryClient()

	React.useEffect(() => {
		const openTransactions = () => {
			router.push("/transactions" as Route)
		}

		const openLobby = (appointmentId: string) => {
			router.push(appointmentLobbyPath(appointmentId, "client"))
		}

		const onMeetingPath = (appointmentId: string) => {
			const path = pathname ?? ""
			return (
				path.includes(`/appointments/${appointmentId}/meeting`) ||
				path.includes(`/appointments/${appointmentId}/lobby`)
			)
		}

		const offUpdated = subscribeQlegalEvent("appointments:updated", payload => {
			const appointmentId = payload.appointmentId
			if (!appointmentId) return

			if (payload.status === "cancelled") {
				const key = `cancel:${appointmentId}`
				if (!markAlerted(key)) return
				invalidateAppointment(queryClient, appointmentId)

				void fetchAppointment(appointmentId).then(appointment => {
					if (!appointment) {
						toast.message("Appointment cancelled", {
							id: `appointment-cancelled-${appointmentId}`,
							description: "Open Transactions for details and payment status.",
							duration: 12_000,
							action: { label: "View Transactions", onClick: openTransactions },
						})
						return
					}
					const copy = clientAppointmentCancelledToastCopy(appointment)
					toast.message(copy.title, {
						id: `appointment-cancelled-${appointmentId}`,
						description: copy.description,
						duration: 14_000,
						action: { label: copy.actionLabel, onClick: openTransactions },
					})
				})
				return
			}

			if (payload.status === "quote_sent") {
				const key = `quote:${appointmentId}`
				if (!markAlerted(key)) return
				invalidateAppointment(queryClient, appointmentId)

				void fetchAppointment(appointmentId).then(appointment => {
					const copy = clientBookingQuoteSentToastCopy(appointment)
					const href = `/appointments/${encodeURIComponent(appointmentId)}` as Route
					toast.message(copy.title, {
						id: `appointment-quote-${appointmentId}`,
						description: copy.description,
						duration: 12_000,
						action: {
							label: copy.actionLabel,
							onClick: () => router.push(href),
						},
					})
				})
				return
			}

			if (payload.reason === "rescheduled") {
				const key = `reschedule:${appointmentId}`
				if (!markAlerted(key)) return
				invalidateAppointment(queryClient, appointmentId)

				void fetchAppointment(appointmentId).then(appointment => {
					const copy = clientAppointmentRescheduledToastCopy(
						appointment ?? {
							title: "Appointment",
							appointmentPurpose: "notarization",
							scheduledAt: "",
							sessionSignerSlots: [],
						}
					)
					const href = `/appointments/${encodeURIComponent(appointmentId)}` as Route
					toast.message(copy.title, {
						id: `appointment-rescheduled-${appointmentId}`,
						description: copy.description,
						duration: 12_000,
						action: {
							label: copy.actionLabel,
							onClick: () => router.push(href),
						},
					})
				})
				return
			}

			if (payload.status === "in_session") {
				const key = `join:${appointmentId}`
				if (!markAlerted(key)) return
				if (onMeetingPath(appointmentId)) return
				invalidateAppointment(queryClient, appointmentId)

				void fetchAppointment(appointmentId).then(appointment => {
					const copy = clientRenSessionReadyToastCopy(
						appointment ?? {
							title: "Session",
							appointmentPurpose: "notarization",
							sessionMode: "remote",
						},
						"join"
					)
					toast.message(copy.title, {
						id: `appointment-join-${appointmentId}`,
						description: copy.description,
						duration: 14_000,
						action: {
							label: copy.actionLabel,
							onClick: () => openLobby(appointmentId),
						},
					})
				})
			}
		})

		const offSigning = subscribeQlegalEvent("session:meeting-signing-updated", payload => {
			const appointmentId = payload.appointmentId
			if (!appointmentId) return
			const key = `signing:${appointmentId}`
			if (!markAlerted(key)) return
			if (onMeetingPath(appointmentId)) return
			invalidateAppointment(queryClient, appointmentId)

			void fetchAppointment(appointmentId).then(appointment => {
				const copy = clientRenSessionReadyToastCopy(
					appointment ?? {
						title: "Session",
						appointmentPurpose: "notarization",
						sessionMode: "remote",
					},
					"signing"
				)
				toast.message(copy.title, {
					id: `appointment-signing-${appointmentId}`,
					description: copy.description,
					duration: 14_000,
					action: {
						label: copy.actionLabel,
						onClick: () => openLobby(appointmentId),
					},
				})
			})
		})

		return () => {
			offUpdated()
			offSigning()
		}
	}, [pathname, queryClient, router])

	return null
}
