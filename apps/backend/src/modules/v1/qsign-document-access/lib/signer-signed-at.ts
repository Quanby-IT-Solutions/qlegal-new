/**
 * When each party signed, for the verify page's Users tab and the Certificate of Completion.
 *
 * A live-meeting (IEN) signer completes through the meeting scope, which stamps
 * `meeting_signature_requests.signed_at` but historically not `quicksign_signers.signed_at`.
 * Reading only the QuickSign row then showed a party who did sign as "Not signed", so the
 * meeting stamp for the same appointment and document is used as the fallback.
 */

export type MeetingSignedRow = {
	email: string | null
	role: string
	status: string
	signedAt: Date | null
}

export type MeetingSignedIndex = {
	byRoleAndEmail: Map<string, Date>
	byEmail: Map<string, Date>
}

function normalEmail(email: string | null | undefined): string {
	return email?.trim().toLowerCase() ?? ""
}

/** Signed meeting rows keyed by `role:email` and by email alone (earliest stamp wins). */
export function indexMeetingSignedAt(rows: MeetingSignedRow[]): MeetingSignedIndex {
	const byRoleAndEmail = new Map<string, Date>()
	const byEmail = new Map<string, Date>()
	const keep = (map: Map<string, Date>, key: string, at: Date) => {
		const current = map.get(key)
		if (!current || at < current) map.set(key, at)
	}
	for (const row of rows) {
		const email = normalEmail(row.email)
		if (!email || row.status !== "signed" || !(row.signedAt instanceof Date)) continue
		keep(byRoleAndEmail, `${row.role}:${email}`, row.signedAt)
		keep(byEmail, email, row.signedAt)
	}
	return { byRoleAndEmail, byEmail }
}

/**
 * The QuickSign stamp when present; otherwise the meeting stamp for the same party,
 * matched on role and email first, then on email alone.
 */
export function resolveSignerSignedAt(
	signer: { email: string | null; role: string; signedAt: Date | null },
	meeting: MeetingSignedIndex
): Date | null {
	if (signer.signedAt instanceof Date) return signer.signedAt
	const email = normalEmail(signer.email)
	if (!email) return null
	return meeting.byRoleAndEmail.get(`${signer.role}:${email}`) ?? meeting.byEmail.get(email) ?? null
}
