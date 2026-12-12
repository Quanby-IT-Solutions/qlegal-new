import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AdminEnpCommissionCertificate,
	AdminEnpCommissionCertificatesPage,
	AdminListEnpCommissionCertificatesInput,
	AdminRejectEnpCommissionCertificateInput,
	AdminRevokeEnpCommissionCertificateInput,
	AdminUploadEnpCommissionCertificateResult,
	AdminVerifyNpnCommissionInput,
	AdminVerifyNpnCommissionResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import {
	adminUploadEnpCommissionCertificate,
	uploadEnpCommissionCertificate,
	type AdminCertificateUploadError,
} from "@/features/enp-commission-certificate/lib/upload-enp-commission-certificate"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches other feature hooks
const api = orpc as any

/**
 * Drops the user's cached `/u` page after a review change (T-007). The server action is loaded on
 * use: this hooks module is also imported by the site nav, which must not pull the action's
 * server-only session read into every page (and its tests).
 */
function refreshPublicProfileSoon(userId: string) {
	void import("@/features/public-profile/server/refresh-public-profile")
		.then(({ refreshPublicProfile }) => refreshPublicProfile(userId))
		.catch(() => undefined)
}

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

/** Withdraw a pending certificate submission so the applicant can upload again. */
export function useCancelPendingEnpCommissionCertificateMutation() {
	const queryClient = useQueryClient()
	return useMutation(
		api.authProfile.cancelPendingEnpCommissionCertificate.mutationOptions({
			onSettled: () => {
				void queryClient.invalidateQueries({ queryKey: api.authProfile.me.queryOptions().queryKey })
				void queryClient.invalidateQueries({
					queryKey: api.onboarding.progress.queryOptions().queryKey,
				})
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
	return useMutation<
		AdminEnpCommissionCertificate,
		Error,
		{ userId: string; expectedRevision?: string }
	>(
		api.admin.approveEnpCommissionCertificate.mutationOptions({
			onSuccess: (row: AdminEnpCommissionCertificate) => {
				// A re-approval can bring notarization back to the public page.
				refreshPublicProfileSoon(row.userId)
			},
			onSettled: () => invalidate(),
		})
	)
}

/**
 * Reject with the revision the admin looked at: a stale one is a `CONFLICT` (T-007 review). The
 * list refreshes on success and on error, so a conflict shows the current state.
 */
export function useRejectEnpCommissionCertificateMutation() {
	const invalidate = useInvalidateCertificates()
	return useMutation<
		AdminEnpCommissionCertificate,
		Error,
		AdminRejectEnpCommissionCertificateInput
	>(
		api.admin.rejectEnpCommissionCertificate.mutationOptions({
			retry: false,
			onSettled: () => invalidate(),
		})
	)
}

/**
 * Superadmin revoke. One request per click (`retry: false`); the server's compare-and-swap makes
 * a duplicate harmless. The list (rows and every metric count) is refreshed on success and on
 * error, so a conflict always shows the current state. On success the public profile's server
 * cache is dropped too, so `/u` stops offering notarization right away.
 */
export function useRevokeEnpCommissionCertificateMutation() {
	const invalidate = useInvalidateCertificates()
	return useMutation<
		AdminEnpCommissionCertificate,
		Error,
		AdminRevokeEnpCommissionCertificateInput
	>(
		api.admin.revokeEnpCommissionCertificate.mutationOptions({
			retry: false,
			onSuccess: (row: AdminEnpCommissionCertificate) => {
				refreshPublicProfileSoon(row.userId)
			},
			onSettled: () => invalidate(),
		})
	)
}

/**
 * Superadmin upload on behalf, approved at once (T-007 scope addition). One request per click; the
 * list and metrics refresh on success and on error (a 409 shows the current state), and the
 * user's public profile cache is dropped on success.
 */
export function useAdminUploadEnpCommissionCertificateMutation() {
	const invalidate = useInvalidateCertificates()
	return useMutation<
		AdminUploadEnpCommissionCertificateResult,
		AdminCertificateUploadError | Error,
		{
			userId: string
			file: File
			replace: boolean
			clearRevocation?: boolean
			expectedRevision?: string
		}
	>({
		mutationFn: input => adminUploadEnpCommissionCertificate(input),
		retry: false,
		onSuccess: result => {
			refreshPublicProfileSoon(result.certificate.userId)
		},
		onSettled: () => invalidate(),
	})
}

/**
 * Read-only SC lookup. A mutation, so React Query never caches or refetches it. The caller passes
 * an `AbortSignal`, so editing the NPN or Roll cancels the request in flight.
 */
export function useVerifyNpnCommissionMutation() {
	return useMutation<
		AdminVerifyNpnCommissionResult,
		Error,
		{ input: AdminVerifyNpnCommissionInput; signal?: AbortSignal }
	>({
		mutationFn: ({ input, signal }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches other feature hooks
			(orpcClient as any).admin.verifyNpnCommission(input, { signal }),
		retry: false,
	})
}
