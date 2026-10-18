import type { HybridParticipant } from "@repo/contracts"

import { prepareHybridParticipantsForSubmit } from "./hybrid-participants-submit"

export type ResolveResumeHybridParticipantsResult =
	| { ok: true; participants: HybridParticipant[]; removedOwnEmail: boolean }
	| { ok: false; message: string }

/**
 * Landing-upload resume: the guest form could not know the account's email, so a
 * participant matching it is dropped (not an error) and the resume continues.
 * Other problems (invalid/duplicate emails) are returned for the caller to clear the draft.
 */
export function resolveResumeHybridParticipants(
	rows: HybridParticipant[],
	profileEmail: string | undefined
): ResolveResumeHybridParticipantsResult {
	const own = profileEmail?.trim().toLowerCase() ?? ""
	const kept = own ? rows.filter(r => r.email.trim().toLowerCase() !== own) : rows
	const removedOwnEmail = kept.length !== rows.length
	const prepared = prepareHybridParticipantsForSubmit(kept)
	if (!prepared.ok) return prepared
	return { ok: true, participants: prepared.participants, removedOwnEmail }
}
