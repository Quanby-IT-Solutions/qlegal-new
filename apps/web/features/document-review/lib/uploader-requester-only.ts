import { isRequesterOnlyParty } from "@repo/contracts"

type ReviewFileRequesterOnlyInput = {
	removedAt?: string | null
	removedReason?: string | null
	clientSigningDetails?: { parties?: ReadonlyArray<unknown> } | null
}

/**
 * "I'm not a signer" is ticked per document. `all`: the uploader is not a signer on any active
 * document (they may still join the live room to observe). `some`: mixed, the uploader still
 * signs at least one document. `none`: the uploader signs every document.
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
	"You're not a signer on this session. You can still join the live meeting to observe — you will not be asked to sign."

export const MIXED_REQUESTER_ONLY_CLIENT_NOTE =
	"You ticked \"I'm not a signer\" on some documents only. You still sign the others, so you need to join this session."
