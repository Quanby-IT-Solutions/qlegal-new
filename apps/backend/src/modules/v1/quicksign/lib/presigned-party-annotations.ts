import { isStaleAllUnsignedUnderPreSignedMode } from "@repo/contracts"

type ReviewSigningParty = {
	partyIndex?: number
	email?: string | null
	signingStatus?: string | null
	signedAt?: string | null
	signedLocation?: string | null
}

export type PresignedPartyAnnotation = {
	signingStatus: "pre_signed" | "to_sign"
	signedAt: string | null
	signedLocation: string | null
}

/**
 * Per-user annotations for the Add Signer picker, from this document's upload
 * signing details. Party 0 is the booking client when they have no email.
 */
export function presignedAnnotationsFromSigningDetails(
	details: unknown,
	args: { clientUserId: string | null; emailByUserId: Map<string, string> }
): Map<string, PresignedPartyAnnotation> {
	const out = new Map<string, PresignedPartyAnnotation>()
	const parties = (details as { parties?: ReviewSigningParty[] } | null)?.parties
	if (!Array.isArray(parties)) return out

	const staleAllUnsigned = isStaleAllUnsignedUnderPreSignedMode(details)
	const userIdByEmail = new Map<string, string>()
	for (const [userId, email] of args.emailByUserId) {
		userIdByEmail.set(email.trim().toLowerCase(), userId)
	}

	parties.forEach((party, index) => {
		const partyIndex = typeof party?.partyIndex === "number" ? party.partyIndex : index
		const rawStatus = staleAllUnsigned
			? "pre_signed"
			: party?.signingStatus === "to_sign"
				? "to_sign"
				: party?.signingStatus === "pre_signed"
					? "pre_signed"
					: null
		if (!rawStatus) return
		const annotation: PresignedPartyAnnotation = {
			signingStatus: rawStatus,
			signedAt: rawStatus === "pre_signed" ? party?.signedAt?.trim() || null : null,
			signedLocation: rawStatus === "pre_signed" ? party?.signedLocation?.trim() || null : null,
		}
		if (partyIndex === 0 && args.clientUserId) {
			out.set(args.clientUserId, annotation)
		}
		const email = party?.email?.trim().toLowerCase()
		const userId = email ? userIdByEmail.get(email) : undefined
		if (userId) out.set(userId, annotation)
	})
	return out
}

/**
 * Who is already signed when a pre-signed file is assigned.
 * QSign uses the parties on the uploaded PDF. Other pre-signed files use viewer rules.
 */
export function preSignedAssignmentAlreadySigned(args: {
	qsignPartyIds: ReadonlySet<string> | null
	isPreSigned: boolean
	role: string
	userId: string
	enpUserId: string
	isToSign: boolean
	participationRole?: "signer" | "viewer" | null
}): boolean {
	// Explicit viewers (auto-enrolled invited pre_signed) are already signed on the upload.
	if (
		args.participationRole === "viewer" &&
		args.isPreSigned &&
		args.role !== "notary" &&
		args.userId !== args.enpUserId &&
		!args.isToSign
	) {
		return true
	}
	if (args.qsignPartyIds) {
		return (
			args.isPreSigned &&
			args.role !== "notary" &&
			args.userId !== args.enpUserId &&
			args.qsignPartyIds.has(args.userId)
		)
	}
	return isViewerAssignment({
		isEnp: args.userId === args.enpUserId || args.role === "notary",
		isPreSignedDocument: args.isPreSigned,
		isToSign: args.isToSign,
		participationRole: args.participationRole,
	})
}

export function isViewerAssignment(args: {
	isEnp: boolean
	isPreSignedDocument: boolean
	isToSign: boolean
	participationRole?: "signer" | "viewer" | null
}): boolean {
	if (args.isEnp) return false
	if (args.isToSign) return false
	if (args.participationRole === "viewer") return true
	if (args.participationRole === "signer") {
		return args.isPreSignedDocument
	}
	return args.isPreSignedDocument
}
