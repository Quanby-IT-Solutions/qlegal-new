"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Appointment, DocumentReviewRequest, ListMeetingDocumentSignersResult } from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { appointmentLobbyPath } from "@/features/appointments/lib/appointment-lobby-routes"
import {
	clientAppointmentCancelledToastCopy,
	clientAppointmentRescheduledToastCopy,
	clientBookingQuoteSentToastCopy,
	clientRenSessionReadyToastCopy,
} from "@/features/appointments/lib/client-appointment-lifecycle-toast"
import { bookingClientIsRequesterOnly } from "@/features/appointments/lib/appointment-requester-only"
import { viewerSessionEntry } from "@/features/appointments/lib/viewer-session-entry"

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

/**
 * False when the viewer has nothing left to sign on this document (signed, finished, or not a
 * signer), so a "signing is open" prompt would only reopen a finished ceremony.
 */
async function viewerStillSigns(
	appointmentId: string,
	documentId: string,
	viewerUserId: string | null
): Promise<boolean> {
	if (!viewerUserId) return true
	try {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
		const result = (await (orpcClient as any).session.listMeetingDocumentSigners({
			meetingId: appointmentId,
			documentId,
		})) as ListMeetingDocumentSignersResult
		if (result.completed) return false
		const mine = result.signers.find(signer => signer.userId === viewerUserId)
		return Boolean(mine && mine.status !== "signed")
	} catch {
		return true
	}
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

async function fetchReviewRequests(): Promise<DocumentReviewRequest[]> {
	try {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
		return ((await (orpcClient as any).documentReviewRequest.list({})) ?? []) as DocumentReviewRequest[]
	} catch {
		return []
	}
}

/**
 * A booking client who ticked "I'm not a signer" on every document doesn't need the
 * "Join Session" prompt when the REN starts.
 */
async function skipJoinPromptForRequesterOnly(
	appointment: Appointment | null,
	viewerUserId: string | null | undefined
): Promise<boolean> {
	if (!appointment || !viewerUserId || appointment.clientId !== viewerUserId) return false
	return bookingClientIsRequesterOnly(await fetchReviewRequests(), appointment, viewerUserId)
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
	const { data: session } = authClient.useSession()
	const viewerUserId = session?.user?.id ?? null

	React.useEffect(() => {
		const openTransactions = () => {
			router.push("/transactions" as Route)
		}

		/**
		 * The viewer's own next step: `/ien-sign` for in-person (IEN) signers — booking client or
		 * invited guest — the lobby for video participants, the appointment page when neither applies.
		 */
		const sessionTarget = (appointmentId: string, appointment: Appointment | null) => {
			if (!appointment) {
				return { href: appointmentLobbyPath(appointmentId, "client"), ien: false }
			}
			const entry = viewerSessionEntry(appointment, { userId: viewerUserId, role: "client" })
			if (!entry) {
				return {
					href: `/appointments/${encodeURIComponent(appointmentId)}` as Route,
					ien: false,
				}
			}
			return { href: entry.href, ien: entry.kind === "sign" }
		}

		const onMeetingPath = (appointmentId: string) => {
			const path = pathname ?? ""
			return (
				path.includes(`/appointments/${appointmentId}/meeting`) ||
				path.includes(`/appointments/${appointmentId}/lobby`) ||
				path.includes(`/appointments/${appointmentId}/ien-sign`)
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

				void fetchAppointment(appointmentId).then(async appointment => {
					if (await skipJoinPromptForRequesterOnly(appointment, viewerUserId)) return
					const target = sessionTarget(appointmentId, appointment)
					const copy = clientRenSessionReadyToastCopy(
						appointment ?? {
							title: "Session",
							appointmentPurpose: "notarization",
							sessionMode: "remote",
						},
						target.ien ? "ien_signing" : "join"
					)
					toast.message(copy.title, {
						id: `appointment-join-${appointmentId}`,
						description: copy.description,
						duration: 14_000,
						action: {
							label: copy.actionLabel,
							onClick: () => router.push(target.href),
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

			const documentId = payload.documentFileObjectId?.trim() || null
			void fetchAppointment(appointmentId).then(async appointment => {
				if (await skipJoinPromptForRequesterOnly(appointment, viewerUserId)) return
				const target = sessionTarget(appointmentId, appointment)
				// Nothing left to open (finished, or not this viewer's session): no prompt.
				if (appointment && !target.ien && !target.href.endsWith("/lobby")) return
				// Every signature on the document fires this event. In-person signers who already
				// signed get no "signing is open" prompt back to a ceremony they finished.
				if (
					target.ien &&
					documentId &&
					!(await viewerStillSigns(appointmentId, documentId, viewerUserId))
				) {
					return
				}
				const copy = clientRenSessionReadyToastCopy(
					appointment ?? {
						title: "Session",
						appointmentPurpose: "notarization",
						sessionMode: "remote",
					},
					target.ien ? "ien_signing" : "signing"
				)
				toast.message(copy.title, {
					id: `appointment-signing-${appointmentId}`,
					description: copy.description,
					duration: 14_000,
					action: {
						label: copy.actionLabel,
						onClick: () => router.push(target.href),
					},
				})
			})
		})

		return () => {
			offUpdated()
			offSigning()
		}
	}, [pathname, queryClient, router, viewerUserId])

	return null
}
