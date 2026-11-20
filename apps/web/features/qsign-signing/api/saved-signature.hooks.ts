"use client"

import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query"

import type {
	DeleteSavedSignatureInput,
	DeleteSavedSignatureResult,
	SavedSignature,
	SavedSignatureKind,
	SavedSignatures,
	SaveSavedSignatureInput,
} from "@repo/contracts"
import type { SigningUiField } from "@repo/signing-ui"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type SavedSignatureClient = {
	qsignSigning: {
		saveSavedSignature: (input: SaveSavedSignatureInput) => Promise<SavedSignature>
		deleteSavedSignature: (input: DeleteSavedSignatureInput) => Promise<DeleteSavedSignatureResult>
	}
}

export function savedSignaturesKey() {
	return api.qsignSigning.getSavedSignatures.key()
}

/** The signed-in user's saved signature and initials ("Save for next time"). */
export function useSavedSignaturesQuery(options?: { enabled?: boolean }) {
	return useQuery({
		...api.qsignSigning.getSavedSignatures.queryOptions(),
		enabled: options?.enabled ?? true,
		staleTime: 60_000,
	}) as UseQueryResult<SavedSignatures>
}

export function useSaveSavedSignatureMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: SaveSavedSignatureInput) =>
			(orpcClient as unknown as SavedSignatureClient).qsignSigning.saveSavedSignature(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: savedSignaturesKey() })
		},
	})
}

export function useDeleteSavedSignatureMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: DeleteSavedSignatureInput) =>
			(orpcClient as unknown as SavedSignatureClient).qsignSigning.deleteSavedSignature(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: savedSignaturesKey() })
		},
	})
}

/** Which saved mark a field uses: initials fields use initials, signature fields the signature. */
export function savedSignatureKindForField(
	field: Pick<SigningUiField, "type"> | null
): SavedSignatureKind | null {
	if (field?.type === "SIGNATURE") return "signature"
	if (field?.type === "INITIAL") return "initials"
	return null
}

/**
 * The saved image the signature pad can offer on its saved tab.
 * Typed marks are returned separately by {@link savedTypedText}.
 */
export function savedPadImage(saved: SavedSignature | null | undefined): string | null {
	if (!saved || saved.signatureType === "typed") return null
	return saved.value.startsWith("data:image") ? saved.value : null
}

/** The saved typed name, when the stored mark is a typed signature. */
export function savedTypedText(saved: SavedSignature | null | undefined): string | null {
	if (!saved || saved.signatureType !== "typed") return null
	const text = saved.value.trim()
	if (!text || text.startsWith("data:image") || text.startsWith("data:")) return null
	return text
}
