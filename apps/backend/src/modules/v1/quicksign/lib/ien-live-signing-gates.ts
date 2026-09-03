import { isDoconchainSignerFinished } from "@/services/doconchain/doconchain-project-details"

export type IenPartySignerSnapshot = {
	email: string
	role: "principal" | "witness" | "notary"
	signedAt: Date | null
}

export type IenMeetingSignerRow = {
	signerRole: string
	status: string
	signerEmail: string
}

export type IenDoconchainSignerSnapshot = {
	email: string
	status?: string | null
	signedAt?: Date | string | null
}

function normalizeEmail(email: string): string {
	return email.trim().toLowerCase()
}

/** Party signers on a live IEN document — principals, witnesses, and additional ENPs (not session ENP). */
export function ienLivePartySignersFromQuicksign(
	signers: IenPartySignerSnapshot[],
	sessionEnpEmailNorm: string
): IenPartySignerSnapshot[] {
	return signers.filter(s => {
		const emailNorm = normalizeEmail(s.email)
		if (!emailNorm) return false
		if (s.role === "witness") return true
		if (s.role === "principal") return true
		if (s.role === "notary" && emailNorm !== sessionEnpEmailNorm) return true
		return false
	})
}

export function signedEmailSetFromMeetingRows(rows: IenMeetingSignerRow[]): Set<string> {
	const signed = new Set<string>()
	for (const row of rows) {
		if (row.signerRole === "notary") continue
		if (row.status !== "signed") continue
		const email = row.signerEmail.trim()
		if (email) signed.add(normalizeEmail(email))
	}
	return signed
}

export function isIenPartySignedLocally(
	party: IenPartySignerSnapshot,
	signedMeetingEmails: Set<string>
): boolean {
	if (party.signedAt) return true
	return signedMeetingEmails.has(normalizeEmail(party.email))
}

export function isIenPartySignedOnDoconchain(
	party: IenPartySignerSnapshot,
	dcSigners: IenDoconchainSignerSnapshot[] | undefined
): boolean {
	if (!dcSigners?.length) return false
	const dcSigner = dcSigners.find(s => normalizeEmail(s.email) === normalizeEmail(party.email))
	if (!dcSigner) return false
	const signedAt =
		dcSigner.signedAt instanceof Date
			? dcSigner.signedAt
			: dcSigner.signedAt
				? new Date(dcSigner.signedAt)
				: null
	return isDoconchainSignerFinished({
		status: dcSigner.status,
		signedAt: signedAt && !Number.isNaN(signedAt.getTime()) ? signedAt : null,
	})
}

/** Returns party signers that still need to finish before the session ENP may seal. */
export function listPendingIenLivePartySigners(args: {
	partySigners: IenPartySignerSnapshot[]
	meetingRows: IenMeetingSignerRow[]
	dcSigners?: IenDoconchainSignerSnapshot[]
}): IenPartySignerSnapshot[] {
	const signedMeetingEmails = signedEmailSetFromMeetingRows(args.meetingRows)
	return args.partySigners.filter(party => {
		if (isIenPartySignedLocally(party, signedMeetingEmails)) return false
		if (isIenPartySignedOnDoconchain(party, args.dcSigners)) return false
		return true
	})
}

export function areIenLiveNonNotaryPartiesComplete(args: {
	partySigners: IenPartySignerSnapshot[]
	meetingRows: IenMeetingSignerRow[]
	dcSigners?: IenDoconchainSignerSnapshot[]
}): boolean {
	return listPendingIenLivePartySigners(args).length === 0
}
