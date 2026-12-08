import { isRequesterOnlyParty } from "@repo/contracts"

type ReviewFileRequesterOnlyInput = {
	removedAt?: string | null
	removedReason?: string | null
	clientSigningDetails?: { parties?: ReadonlyArray<unknown> } | null
}

/**
 * "I'm not a signer" is ticked per document. `all`: the uploader is not a signer on any active
 * document, so they don't need to join. `some`: mixed, the uploader still signs at least one
 * document. `none`: the uploader signs every document.
 */
export type UploaderRequesterOnlyScope = "none" | "some" | "all"

export function uploaderRequesterOnlyScope(
	files: ReadonlyArray<ReviewFileRequesterOnlyInput> | null | undefined
): UploaderRequesterOnlyScope {
	const active = (files ?? []).filter(file => !file.removedAt && !file.removedReason?.trim())
	if (active.length === 0) return "none"
	const tagged = active.map(file =>
		isRequesterOnlyParty(file.clientSigningDetails?.parties?.[0])
	)
	if (tagged.every(Boolean)) return "all"
	return tagged.some(Boolean) ? "some" : "none"
}

export const REQUESTER_ONLY_CLIENT_INSTRUCTION =
	"You're not a signer on this session, so you don't need to join. The ENP will let you know when it's done."

export const MIXED_REQUESTER_ONLY_CLIENT_NOTE =
	"You ticked \"I'm not a signer\" on some documents only. You still sign the others, so you need to join this session."
