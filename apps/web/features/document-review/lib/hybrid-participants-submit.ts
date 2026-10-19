import {
	HybridParticipantSchema,
	validateHybridParticipants,
	type HybridParticipant,
} from "@repo/contracts"

export type PrepareHybridParticipantsResult =
	| { ok: true; participants: HybridParticipant[] }
	| { ok: false; message: string }

/**
 * Upload submit: drop rows left blank, normalize emails, and reject invalid or
 * duplicate emails (including the client's own) with a message for a toast.
 */
export function prepareHybridParticipantsForSubmit(
	rows: HybridParticipant[],
	reservedEmails: string[] = []
): PrepareHybridParticipantsResult {
	const participants: HybridParticipant[] = []
	for (const row of rows) {
		const email = row.email.trim()
		if (!email) continue
		const parsed = HybridParticipantSchema.safeParse({ ...row, email })
		if (!parsed.success) {
			return { ok: false, message: `${email} is not a valid participant email.` }
		}
		participants.push(parsed.data)
	}
	const conflict = validateHybridParticipants(
		participants,
		reservedEmails.filter(e => e.trim())
	)
	if (conflict) return { ok: false, message: conflict }
	return { ok: true, participants }
}
