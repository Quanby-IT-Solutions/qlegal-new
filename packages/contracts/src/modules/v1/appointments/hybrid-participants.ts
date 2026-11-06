import { z } from "zod"

import {
	defaultSessionSignerRoles,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	pickSessionSignerRolesForEstimate,
	rolesFromSessionSignerSlots,
	sessionSignerSlotsFromRoles,
	type SessionSignerRole,
	type SessionSignerSlot,
	type SessionSigningMode,
} from "../shared/schemas.js"
import type { SignerAppearanceMode } from "./session-mode.js"

/** ENP + principal + one slot per participant must fit the session signer cap. */
export const MAX_HYBRID_PARTICIPANTS = EXPECTED_SESSION_SIGNER_COUNT_MAX - 2

export const HYBRID_MODE_LABEL: Record<SignerAppearanceMode, string> = {
	in_person: "Hybrid - IEN",
	remote: "Hybrid - REN",
}

export const HybridParticipantSchema = z.object({
	role: z.enum(["principal", "witness"]),
	email: z.string().trim().toLowerCase().email(),
	appearanceMode: z.enum(["in_person", "remote"]),
	/** True once a person changed this row's mode by hand; auto-flip skips it. */
	modeEdited: z.boolean().default(false),
})
export type HybridParticipant = z.infer<typeof HybridParticipantSchema>

export const HybridParticipantsSchema = z
	.array(HybridParticipantSchema)
	.max(MAX_HYBRID_PARTICIPANTS)

export function oppositeAppearance(mode: SignerAppearanceMode): SignerAppearanceMode {
	return mode === "in_person" ? "remote" : "in_person"
}

export function newHybridParticipant(args: {
	role: "principal" | "witness"
	email: string
	clientMode: SignerAppearanceMode
}): HybridParticipant {
	return {
		role: args.role,
		email: args.email.trim().toLowerCase(),
		appearanceMode: oppositeAppearance(args.clientMode),
		modeEdited: false,
	}
}

export function syncParticipantsToClientMode(
	participants: HybridParticipant[],
	clientMode: SignerAppearanceMode
): HybridParticipant[] {
	return participants.map(p =>
		p.modeEdited ? p : { ...p, appearanceMode: oppositeAppearance(clientMode) }
	)
}

export function validateHybridParticipants(
	participants: HybridParticipant[],
	reservedEmails: string[] = []
): string | null {
	if (participants.length > MAX_HYBRID_PARTICIPANTS) {
		return `You can add at most ${MAX_HYBRID_PARTICIPANTS} participants.`
	}
	const reserved = new Set(reservedEmails.map(e => e.trim().toLowerCase()))
	const seen = new Set<string>()
	for (const p of participants) {
		const email = p.email.trim().toLowerCase()
		if (seen.has(email)) return `${p.email} is listed more than once.`
		seen.add(email)
		if (reserved.has(email)) return `${p.email} is already the client or notary on this request.`
	}
	return null
}

export function participantSeatRoles(
	participants: HybridParticipant[]
): Array<"principal" | "witness"> {
	return participants.map(p => p.role)
}

/**
 * Quote signer slots = ENP + booking-client principal + one seat per participant.
 * Existing slot times are kept by position; new seats use the fallback time.
 */
export function alignSlotsWithParticipants(
	slots: SessionSignerSlot[],
	participants: HybridParticipant[],
	fallbackScheduledAt: string
): SessionSignerSlot[] {
	const wanted: SessionSignerSlot["role"][] = [
		"enp",
		"principal",
		...participantSeatRoles(participants),
	]
	return wanted.map((role, index) => ({
		role,
		scheduledAt: slots[index]?.scheduledAt ?? fallbackScheduledAt,
	}))
}

type QuotedSignerLine = {
	expectedSessionSignerCount?: number
	sessionSignerRoles?: SessionSignerRole[]
	signingMode?: SessionSigningMode
	sessionSignerSlots?: SessionSignerSlot[]
}

/**
 * Session seats for a quote. Each document keeps its own slots.
 * Hybrid guests expand the session only when they add seats beyond the largest document,
 * and they never rewrite a document that already has as many seats (two principals stay two principals).
 */
export function resolveQuotedSessionSignerSeats(args: {
	lines: readonly QuotedSignerLine[]
	participants?: readonly HybridParticipant[] | null
	fallbackScheduledAt: string
	/** Remote, in-person, consultation, and all-pre-signed quotes ignore hybrid guests. */
	includeHybridParticipants?: boolean
}): { roles: SessionSignerRole[]; slots: SessionSignerSlot[] } {
	const lines = args.lines.map(line => {
		const slotRoles = line.sessionSignerSlots?.length
			? rolesFromSessionSignerSlots(line.sessionSignerSlots)
			: undefined
		const sessionSignerRoles = line.sessionSignerRoles?.length ? line.sessionSignerRoles : slotRoles
		return {
			...line,
			sessionSignerRoles,
			expectedSessionSignerCount:
				line.sessionSignerSlots?.length ??
				sessionSignerRoles?.length ??
				line.expectedSessionSignerCount,
		}
	})
	const rolesFromLines = lines.length
		? pickSessionSignerRolesForEstimate(lines)
		: defaultSessionSignerRoles()
	let best = lines[0]
	let bestCount = -1
	for (const line of lines) {
		const count = line.sessionSignerRoles?.length ?? line.expectedSessionSignerCount ?? 0
		if (count > bestCount) {
			best = line
			bestCount = count
		}
	}
	const bestSlots = best?.sessionSignerSlots ?? []
	const lineSlots =
		bestSlots.length === rolesFromLines.length
			? bestSlots
			: sessionSignerSlotsFromRoles(rolesFromLines, args.fallbackScheduledAt)
	const participants = args.participants ?? []
	const includeParticipants = args.includeHybridParticipants !== false && participants.length > 0
	if (!includeParticipants || participants.length === 0) {
		return { roles: rolesFromLines, slots: lineSlots }
	}
	const aligned = alignSlotsWithParticipants(lineSlots, [...participants], args.fallbackScheduledAt)
	if (aligned.length > rolesFromLines.length) {
		const extra = aligned.slice(rolesFromLines.length)
		return {
			roles: [...rolesFromLines, ...extra.map(slot => slot.role)],
			slots: [...lineSlots, ...extra],
		}
	}
	return { roles: rolesFromLines, slots: lineSlots }
}
