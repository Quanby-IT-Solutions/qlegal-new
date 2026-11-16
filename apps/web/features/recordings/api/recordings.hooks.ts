"use client"

import { useEffect } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AdminListRecordingAccessExtensionsResult,
	AdminRecordingAccessExtension,
	AdminRecordingAccessExtensionFilter,
	ListMyRecordingAccessExtensionsResult,
	RecordingAccessExtension,
	RecordingAccessExtensionProofUrl,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const appointmentApi = () => orpcClient as any

export function useAllMeetingRecordingsQuery() {
	const queryClient = useQueryClient()

	useEffect(() => {
		const invalidate = () => {
			void queryClient.invalidateQueries({
				queryKey: api.appointment.listAllMeetingRecordings.key({ input: {} }),
			})
		}
		const offAdded = subscribeQlegalEvent("appointments:meeting-recording-added", invalidate)
		const offRemoved = subscribeQlegalEvent("appointments:meeting-recording-removed", invalidate)
		return () => {
			offAdded()
			offRemoved()
		}
	}, [queryClient])

	return useQuery({
		...api.appointment.listAllMeetingRecordings.queryOptions({ input: {} }),
		staleTime: 15 * 1000,
		retry: 1,
	})
}

export function useDeleteMeetingRecordingGlobalMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { appointmentId: string; fileObjectId: string }) =>
			appointmentApi().appointment.deleteMeetingRecording({
				id: input.appointmentId,
				fileObjectId: input.fileObjectId,
			}) as Promise<{ ok: boolean }>,
		onSuccess: async (_data, variables) => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listMeetingRecordings.key({
					input: { id: variables.appointmentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAllMeetingRecordings.key({ input: {} }),
			})
		},
	})
}

function invalidateRecordingExtensions(queryClient: ReturnType<typeof useQueryClient>) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: ["recordings", "access-extensions"] }),
		queryClient.invalidateQueries({
			queryKey: api.appointment.listAllMeetingRecordings.key({ input: {} }),
		}),
	])
}

export function useMyRecordingAccessExtensionsQuery(enabled = true) {
	return useQuery({
		queryKey: ["recordings", "access-extensions", "mine"],
		enabled,
		refetchInterval: 30_000,
		queryFn: async () =>
			appointmentApi().appointment.listMyRecordingAccessExtensions(
				{}
			) as Promise<ListMyRecordingAccessExtensionsResult>,
	})
}

export function useCreateRecordingAccessExtensionMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { appointmentId: string; fileObjectId: string }) =>
			appointmentApi().appointment.createRecordingAccessExtension(
				input
			) as Promise<RecordingAccessExtension>,
		onSuccess: async () => {
			await invalidateRecordingExtensions(queryClient)
		},
	})
}

export function useSubmitRecordingAccessExtensionProofMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			paymentIntentId: string
			proofFileObjectId: string
			referenceNo: string
		}) =>
			appointmentApi().appointment.submitRecordingAccessExtensionProof(
				input
			) as Promise<RecordingAccessExtension>,
		onSuccess: async () => {
			await invalidateRecordingExtensions(queryClient)
		},
	})
}

export function useCancelRecordingAccessExtensionMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (paymentIntentId: string) =>
			appointmentApi().appointment.cancelRecordingAccessExtension({
				paymentIntentId,
			}) as Promise<RecordingAccessExtension>,
		onSuccess: async () => {
			await invalidateRecordingExtensions(queryClient)
		},
	})
}

export function useRecordingAccessExtensionProofUrlMutation() {
	return useMutation({
		mutationFn: async (paymentIntentId: string) =>
			appointmentApi().appointment.getRecordingAccessExtensionProofUrl({
				paymentIntentId,
			}) as Promise<RecordingAccessExtensionProofUrl>,
	})
}

export function adminRecordingAccessExtensionsQueryKey(
	status: AdminRecordingAccessExtensionFilter,
	page: number
): unknown[] {
	return ["recordings", "admin", "access-extensions", status, page]
}

export function useAdminRecordingAccessExtensionsQuery(
	status: AdminRecordingAccessExtensionFilter,
	page: number
) {
	return useQuery({
		queryKey: adminRecordingAccessExtensionsQueryKey(status, page),
		refetchInterval: 30_000,
		queryFn: async () =>
			appointmentApi().appointment.adminListRecordingAccessExtensions({
				status,
				page,
			}) as Promise<AdminListRecordingAccessExtensionsResult>,
	})
}

function invalidateAdminRecordingExtensions(queryClient: ReturnType<typeof useQueryClient>) {
	return queryClient.invalidateQueries({ queryKey: ["recordings", "admin", "access-extensions"] })
}

export function useAdminConfirmRecordingAccessExtensionMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (paymentIntentId: string) =>
			appointmentApi().appointment.adminConfirmRecordingAccessExtension({
				paymentIntentId,
			}) as Promise<AdminRecordingAccessExtension>,
		onSuccess: async () => {
			await invalidateAdminRecordingExtensions(queryClient)
			await invalidateRecordingExtensions(queryClient)
		},
	})
}

export function useAdminMarkRecordingAccessExtensionRefundedMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (paymentIntentId: string) =>
			appointmentApi().appointment.adminMarkRecordingAccessExtensionRefunded({
				paymentIntentId,
			}) as Promise<AdminRecordingAccessExtension>,
		onSuccess: async () => {
			await invalidateAdminRecordingExtensions(queryClient)
			await invalidateRecordingExtensions(queryClient)
		},
	})
}

export function useAdminRejectRecordingAccessExtensionMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { paymentIntentId: string; reason: string }) =>
			appointmentApi().appointment.adminRejectRecordingAccessExtension(
				input
			) as Promise<AdminRecordingAccessExtension>,
		onSuccess: async () => {
			await invalidateAdminRecordingExtensions(queryClient)
			await invalidateRecordingExtensions(queryClient)
		},
	})
}
