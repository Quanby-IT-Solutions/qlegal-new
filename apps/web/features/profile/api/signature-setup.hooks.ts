"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"

import type { MySignatureAndInitial, SignatureSetupIframeResult } from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- imperative client matches other authProfile mutations
const rpc = orpcClient as any

export const signatureSetupIframeQueryKey = ["authProfile", "signatureSetupIframe"] as const
export const mySignatureAndInitialQueryKey = ["authProfile", "mySignatureAndInitial"] as const

/**
 * Mints a DocOnChain signature-setup iframe URL for the signed-in user.
 * Re-fetches on remount/refresh so the embed stays open across profile page reloads.
 */
export function useSignatureSetupIframeQuery() {
	return useQuery({
		queryKey: signatureSetupIframeQueryKey,
		queryFn: async (): Promise<SignatureSetupIframeResult> => {
			return (await rpc.authProfile.generateSignatureSetupIframeUrl()) as SignatureSetupIframeResult
		},
		staleTime: 3 * 60 * 1000,
		gcTime: 10 * 60 * 1000,
		refetchOnWindowFocus: false,
		retry: 2,
		retryDelay: attempt => Math.min(1000 * 2 ** attempt, 4000),
	})
}

/** Saved DocOnChain default signature/initials for profile preview. */
export function useMySignatureAndInitialQuery() {
	return useQuery({
		queryKey: mySignatureAndInitialQueryKey,
		queryFn: async (): Promise<MySignatureAndInitial> => {
			return (await rpc.authProfile.getMySignatureAndInitial()) as MySignatureAndInitial
		},
		staleTime: 60 * 1000,
		gcTime: 5 * 60 * 1000,
		refetchOnWindowFocus: false,
		retry: 1,
	})
}

export function useInvalidateSignatureQueries() {
	const queryClient = useQueryClient()
	return () => {
		void queryClient.invalidateQueries({ queryKey: signatureSetupIframeQueryKey })
		void queryClient.invalidateQueries({ queryKey: mySignatureAndInitialQueryKey })
	}
}
