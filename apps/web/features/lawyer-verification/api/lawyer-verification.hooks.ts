import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AdminLawyerVerification,
	AdminListLawyerVerificationsInput,
	AdminRejectLawyerVerificationInput,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"
import {
	type LawyerDocumentPurpose,
	submitLawyerVerification,
	uploadLawyerDocument,
} from "@/features/lawyer-verification/lib/upload-lawyer-document"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches other feature hooks
const api = orpc as any

export function useUploadLawyerDocumentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: ({ file, purpose }: { file: File; purpose: LawyerDocumentPurpose }) =>
			uploadLawyerDocument(file, purpose),
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: api.authProfile.me.queryOptions().queryKey })
		},
	})
}

export function useSubmitLawyerVerificationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: () => submitLawyerVerification(),
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: api.authProfile.me.queryOptions().queryKey })
		},
	})
}

export function useAdminLawyerVerificationsQuery(
	status: AdminListLawyerVerificationsInput["status"]
) {
	return useQuery<AdminLawyerVerification[]>(
		api.admin.listLawyerVerifications.queryOptions({ input: { status } })
	)
}

function useInvalidateVerifications() {
	const queryClient = useQueryClient()
	return () =>
		queryClient.invalidateQueries({ queryKey: api.admin.listLawyerVerifications.key() })
}

export function useApproveLawyerVerificationMutation() {
	const invalidate = useInvalidateVerifications()
	return useMutation<AdminLawyerVerification, Error, { userId: string }>(
		api.admin.approveLawyerVerification.mutationOptions({
			onSuccess: () => invalidate(),
		})
	)
}

export function useRejectLawyerVerificationMutation() {
	const invalidate = useInvalidateVerifications()
	return useMutation<AdminLawyerVerification, Error, AdminRejectLawyerVerificationInput>(
		api.admin.rejectLawyerVerification.mutationOptions({
			onSuccess: () => invalidate(),
		})
	)
}
