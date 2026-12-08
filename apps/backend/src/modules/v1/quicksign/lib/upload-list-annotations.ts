import { isRequesterOnlyParty } from "@repo/contracts"

type UploadListParty = {
	partyIndex?: number
	name?: string | null
	firstName?: string | null
	lastName?: string | null
	email?: string | null
	role?: string | null
	requesterOnly?: boolean | null
}

export type UploadListAnnotation = {
	uploadName: string | null
	uploadRole: "principal" | "witness"
}

function uploadPartyName(party: UploadListParty): string | null {
	const name = party.name?.trim()
	if (name) return name
	const joined = [party.firstName, party.lastName]
		.map(part => part?.trim())
		.filter(Boolean)
		.join(" ")
	return joined || null
}

/**
 * Who the uploader listed as signers on this document, for the Add Signers prefill.
 * Party 0 is the booking client unless they ticked "I'm not a signer". Other parties match a
 * participant by email. `onlyMe` is true when the uploader is this document's only signer.
 */
export function uploadListAnnotationsFromSigningDetails(
	details: unknown,
	args: { clientUserId: string | null; emailByUserId: Map<string, string> }
): { byUserId: Map<string, UploadListAnnotation>; onlyMe: boolean; requesterOnly: boolean } {
	const byUserId = new Map<string, UploadListAnnotation>()
	const value = details as { partyStructure?: string | null; parties?: UploadListParty[] } | null
	const parties = Array.isArray(value?.parties) ? value.parties : []
	if (parties.length === 0) return { byUserId, onlyMe: false, requesterOnly: false }
	const requesterOnly = isRequesterOnlyParty(parties[0])
	const individual = value?.partyStructure === "individual" || parties.length === 1
	const onlyMe = individual && !requesterOnly

	const userIdByEmail = new Map<string, string>()
	for (const [userId, email] of args.emailByUserId) {
		userIdByEmail.set(email.trim().toLowerCase(), userId)
	}
	const scoped = individual ? parties.slice(0, 1) : parties
	scoped.forEach((party, index) => {
		const partyIndex = typeof party?.partyIndex === "number" ? party.partyIndex : index
		if (partyIndex === 0) {
			if (requesterOnly || !args.clientUserId) return
			byUserId.set(args.clientUserId, {
				uploadName: uploadPartyName(party),
				uploadRole: "principal",
			})
			return
		}
		const email = party?.email?.trim().toLowerCase()
		const userId = email ? userIdByEmail.get(email) : undefined
		if (!userId) return
		byUserId.set(userId, {
			uploadName: uploadPartyName(party),
			uploadRole: party.role === "witness" || party.role === "enp" ? "witness" : "principal",
		})
	})
	return { byUserId, onlyMe, requesterOnly }
}
