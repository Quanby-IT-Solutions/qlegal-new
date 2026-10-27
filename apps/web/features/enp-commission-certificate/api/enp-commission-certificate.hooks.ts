import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AdminEnpCommissionCertificate,
	AdminEnpCommissionCertificatesPage,
	AdminListEnpCommissionCertificatesInput,
	AdminRejectEnpCommissionCertificateInput,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"
import { uploadEnpCommissionCertificate } from "@/features/enp-commission-certificate/lib/upload-enp-commission-certificate"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches other feature hooks
const api = orpc as any

export function useUploadEnpCommissionCertificateMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (file: File) => uploadEnpCommissionCertificate(file),
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: api.authProfile.me.queryOptions().queryKey })
		},
	})
}

export function useDismissEnpCommissionCertificateNoticeMutation() {
	const queryClient = useQueryClient()
	return useMutation(
		api.authProfile.dismissEnpCommissionCertificateNotice.mutationOptions({
			onSettled: () => {
				void queryClient.invalidateQueries({ queryKey: api.authProfile.me.queryOptions().queryKey })
			},
		})
	)
}

export function useAdminEnpCommissionCertificatesQuery(
	input: Pick<AdminListEnpCommissionCertificatesInput, "status" | "search" | "page" | "pageSize">
) {
	return useQuery<AdminEnpCommissionCertificatesPage>({
		...api.admin.listEnpCommissionCertificates.queryOptions({ input }),
		placeholderData: keepPreviousData,
	})
}

function useInvalidateCertificates() {
	const queryClient = useQueryClient()
	return () =>
		queryClient.invalidateQueries({ queryKey: api.admin.listEnpCommissionCertificates.key() })
}

export function useApproveEnpCommissionCertificateMutation() {
	const invalidate = useInvalidateCertificates()
	return useMutation<AdminEnpCommissionCertificate, Error, { userId: string }>(
		api.admin.approveEnpCommissionCertificate.mutationOptions({
			onSuccess: () => invalidate(),
		})
	)
}

export function useRejectEnpCommissionCertificateMutation() {
	const invalidate = useInvalidateCertificates()
	return useMutation<
		AdminEnpCommissionCertificate,
		Error,
		AdminRejectEnpCommissionCertificateInput
	>(
		api.admin.rejectEnpCommissionCertificate.mutationOptions({
			onSuccess: () => invalidate(),
		})
	)
}
