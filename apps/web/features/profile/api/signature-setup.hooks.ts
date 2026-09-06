"use client"

import { useQuery } from "@tanstack/react-query"

import type { SignatureSetupIframeResult } from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- imperative client matches other authProfile mutations
const rpc = orpcClient as any

export const signatureSetupIframeQueryKey = ["authProfile", "signatureSetupIframe"] as const

/**
 * Mints a DocOnChain signature-setup iframe URL for the signed-in user.
 * Re-fetches on remount/refresh so the embed stays open across profile page reloads.
 * Iframe URLs are time-limited — keep staleTime short and skip refetch-on-focus
 * so focus alone does not remount the iframe mid-draw.
 */
export function useSignatureSetupIframeQuery() {
	return useQuery({
		queryKey: signatureSetupIframeQueryKey,
		queryFn: async (): Promise<SignatureSetupIframeResult> => {
			return (await rpc.authProfile.generateSignatureSetupIframeUrl()) as SignatureSetupIframeResult
		},
		staleTime: 2 * 60 * 1000,
		gcTime: 5 * 60 * 1000,
		refetchOnWindowFocus: false,
		retry: 1,
	})
}
