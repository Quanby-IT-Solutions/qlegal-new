import type { SignedDocument } from "@repo/contracts"

export type NotarizedListTab = "owner" | "invited_signer"

export const NOTARIZED_LIST_TABS: { key: NotarizedListTab; label: string }[] = [
	{ key: "owner", label: "My documents" },
	{ key: "invited_signer", label: "Signed as invitee" },
]

export const NOTARIZED_OWNER_EMPTY_COPY =
	"Documents from bookings you made will appear here after notarization is complete."

export const NOTARIZED_INVITEE_EMPTY_COPY =
	"Documents you were invited to sign will appear here after the notary finishes."

export function partitionSignedDocuments(docs: readonly SignedDocument[]): {
	owner: SignedDocument[]
	invitedSigner: SignedDocument[]
} {
	const owner: SignedDocument[] = []
	const invitedSigner: SignedDocument[] = []
	for (const doc of docs) {
		if (doc.viewerRelation === "invited_signer") invitedSigner.push(doc)
		else owner.push(doc)
	}
	return { owner, invitedSigner }
}

/**
 * Default to My documents. Open Signed as invitee only when that tab has
 * documents and My documents is empty, or when a deep link points at an
 * invited-signer row.
 */
export function defaultNotarizedListTab(input: {
	ownerCount: number
	invitedSignerCount: number
	highlightedRelation?: NotarizedListTab | null
}): NotarizedListTab {
	if (input.highlightedRelation === "owner" || input.highlightedRelation === "invited_signer") {
		return input.highlightedRelation
	}
	if (input.ownerCount === 0 && input.invitedSignerCount > 0) return "invited_signer"
	return "owner"
}
