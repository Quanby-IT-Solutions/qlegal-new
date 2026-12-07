import type { SavedSignatures } from "@repo/contracts"

import { useSavedSignaturesQuery } from "@/features/qsign-signing/api/saved-signature.hooks"

import type { NotarialSignatureValue } from "../components/notarial-signature-field"

/**
 * The signed-in user's saved signature (QSign "Save for next time"), as a pad default. Only an
 * image signature is offered; a saved typed name is not an image for the letter.
 */
export function savedSignatureAsDefault(
	saved: SavedSignatures | undefined
): NotarialSignatureValue | null {
	const mark = saved?.signature
	if (!mark || !mark.value.startsWith("data:image/")) return null
	return { imageDataUrl: mark.value, signatureType: mark.signatureType }
}

export function useSavedSignatureDefault(enabled: boolean): NotarialSignatureValue | null {
	const q = useSavedSignaturesQuery({ enabled })
	return savedSignatureAsDefault(q.data)
}
