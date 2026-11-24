"use client"

import { useMutation, useQuery } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useStaffConsultationClientsQuery(search: string) {
	const trimmed = search.trim()
	return useQuery({
		queryKey: ["staff-consultations", "clients", trimmed],
		enabled: trimmed.length >= 2,
		queryFn: async () =>
			(await api.staffConsultations.searchClients.call({ search: trimmed, limit: 10 })) as Array<{
				userId: string
				name: string
				email: string | null
				image: string | null
			}>,
	})
}

export function useStaffConsultationProfessionalsQuery(search: string) {
	const trimmed = search.trim()
	return useQuery({
		queryKey: ["staff-consultations", "professionals", trimmed],
		enabled: trimmed.length >= 2,
		queryFn: async () =>
			(await api.staffConsultations.searchProfessionals.call({
				search: trimmed,
				limit: 10,
			})) as Array<{
				userId: string
				name: string
				email: string | null
				image: string | null
				isEnp: boolean
			}>,
	})
}

export function useStaffConsultationOpenSlotsQuery(enpId: string | null) {
	return useQuery({
		queryKey: ["staff-consultations", "open-slots", enpId],
		enabled: Boolean(enpId),
		queryFn: async () =>
			(await api.staffConsultations.listOpenSlots.call({ enpId: enpId! })) as {
				slots: string[]
				timeZone: string | null
				slotDurationMinutes: number
			},
	})
}

export function useCreateStaffOfwConsultationMutation() {
	return useMutation({
		mutationFn: async (input: {
			clientUserId: string
			enpUserId: string
			scheduledAt: string
		}) =>
			(await api.staffConsultations.create.call(input)) as {
				appointmentId: string
				scheduledAt: string
				durationMinutes: 30
				clientFeePhp: 0
				enpQredits: number
				bookingSource: "sales_ofw_international"
			},
	})
}
