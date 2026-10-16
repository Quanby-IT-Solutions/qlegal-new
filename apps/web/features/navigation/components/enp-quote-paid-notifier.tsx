"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	ensureNotificationServiceWorker,
	showDocumentUploadDesktopNotification,
} from "@/features/settings/lib/desktop-notifications"
import { loadNotificationPreferences } from "@/features/settings/lib/notification-preferences"
import {
	playQuotePaidNotificationSound,
	playQuotePaidNotificationVoice,
} from "@/features/settings/lib/play-notification-sound"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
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

function quotePaidCopy(appointment: Appointment): { title: string; description: string } {
	const clientLabel = appointment.clientName?.trim() || "A client"
	const title = appointment.title?.trim()
	if (appointment.bookingPaymentMethod === "cash") {
		return {
			title: "Quote accepted",
			description: title
				? `${clientLabel} accepted the quote for ${title} (cash).`
				: `${clientLabel} accepted your quote (cash) — the appointment is confirmed.`,
		}
	}
	if (appointment.bookingPaymentMethod === "billed") {
		return {
			title: "Quote accepted",
			description: title
				? `${clientLabel} accepted the quote for ${title} (billed to their account).`
				: `${clientLabel} accepted your quote (billed to their account) — the appointment is confirmed.`,
		}
	}
	return {
		title: "Quote paid",
		description: title
			? `${clientLabel} paid the quote for ${title}.`
			: `${clientLabel} paid your quote — the appointment is confirmed.`,
	}
}

function proofSubmittedCopy(appointment: Appointment): { title: string; description: string } {
	const clientLabel = appointment.clientName?.trim() || "A client"
	const title = appointment.title?.trim()
	return {
		title: "Proof of payment received",
		description: title
			? `${clientLabel} sent proof of payment for ${title}. Check it and confirm.`
			: `${clientLabel} sent proof of payment. Check it and confirm to book the appointment.`,
	}
}

function quotePaidAppointmentHref(appointmentId: string): Route {
	return `/appointments/${encodeURIComponent(appointmentId)}` as Route
}

/**
 * In-app toast + OS desktop notification (+ optional sound/voice) when a client
 * pays or accepts a booking quote. Respects Settings → Notifications preferences.
 */
export function EnpQuotePaidNotifier() {
	const router = useRouter()
	const queryClient = useQueryClient()
	const profileQ = useAuthProfileMeQuery()
	const viewerId = profileQ.data?.id
	const viewerIdRef = React.useRef<string | undefined>(viewerId)
	React.useEffect(() => {
		viewerIdRef.current = viewerId
	}, [viewerId])

	React.useEffect(() => {
		void ensureNotificationServiceWorker()
	}, [])

	React.useEffect(() => {
		if (!("serviceWorker" in navigator)) return

		const onMessage = (event: MessageEvent) => {
			const data = event.data as { type?: string; url?: string } | undefined
			if (data?.type !== "qlegal:notification-navigate" || !data.url) return
			router.push(data.url as Route)
		}

		navigator.serviceWorker.addEventListener("message", onMessage)
		return () => navigator.serviceWorker.removeEventListener("message", onMessage)
	}, [router])

	React.useEffect(() => {
		const alertQuotePaid = (appointmentId: string) => {
			const prefs = loadNotificationPreferences()
			if (!prefs.appointmentReminders) return

			void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
			void queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
			})
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })

			void fetchAppointment(appointmentId).then(appointment => {
				if (!appointment || appointment.status !== "confirmed") return
				// ENP confirming a pending (non-quote) booking has no payment method — skip.
				if (
					appointment.bookingPaymentMethod !== "online" &&
					appointment.bookingPaymentMethod !== "cash" &&
					appointment.bookingPaymentMethod !== "billed"
				) {
					return
				}
				if (!markAlerted(appointmentId)) return

				if (prefs.documentUploadAlert === "sound") {
					playQuotePaidNotificationSound()
				} else if (prefs.documentUploadAlert === "voice") {
					playQuotePaidNotificationVoice()
				}

				const copy = quotePaidCopy(appointment)
				const appointmentHref = quotePaidAppointmentHref(appointmentId)
				const toastId = `quote-paid-${appointmentId}`
				const goToAppointment = () => {
					router.push(appointmentHref)
				}

				toast.message(copy.title, {
					id: toastId,
					description: copy.description,
					duration: 12_000,
					action: {
						label: "Open",
						onClick: goToAppointment,
					},
				})

				void showDocumentUploadDesktopNotification({
					title: copy.title,
					body: copy.description,
					tag: toastId,
					href: appointmentHref,
					onClickNavigate: goToAppointment,
				})
			})
		}

		const alertProofSubmitted = (appointmentId: string) => {
			const prefs = loadNotificationPreferences()
			if (!prefs.appointmentReminders) return
			void fetchAppointment(appointmentId).then(appointment => {
				if (!appointment || appointment.status !== "quote_sent") return
				if (!viewerIdRef.current || appointment.enpId !== viewerIdRef.current) return
				const copy = proofSubmittedCopy(appointment)
				const appointmentHref = quotePaidAppointmentHref(appointmentId)
				const toastId = `quote-proof-${appointmentId}`
				const goToAppointment = () => {
					router.push(appointmentHref)
				}
				toast.message(copy.title, {
					id: toastId,
					description: copy.description,
					duration: 12_000,
					action: { label: "Open", onClick: goToAppointment },
				})
				void showDocumentUploadDesktopNotification({
					title: copy.title,
					body: copy.description,
					tag: toastId,
					href: appointmentHref,
					onClickNavigate: goToAppointment,
				})
			})
		}

		const offUpdated = subscribeQlegalEvent("appointments:updated", payload => {
			if (payload.status !== "confirmed") return
			alertQuotePaid(payload.appointmentId)
		})
		const offPayment = subscribeQlegalEvent("appointments:payment-updated", payload => {
			if (payload.status !== "external_proof_submitted") return
			alertProofSubmitted(payload.appointmentId)
		})

		return () => {
			offUpdated()
			offPayment()
		}
	}, [queryClient, router])

	return null
}
