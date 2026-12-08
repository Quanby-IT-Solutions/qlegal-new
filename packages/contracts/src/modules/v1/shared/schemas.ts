import { z } from "zod"

/** Client-declared session signers (includes ENP + principal + co-signers). */
export const EXPECTED_SESSION_SIGNER_COUNT_MIN = 2 as const
/** Hybrid sessions mix IEN and REN signers, so the notary and client need at least one more signer. */
export const HYBRID_MIN_SESSION_SIGNERS = 3 as const

/**
 * Session-level hybrid minimum. Per-document signer lists are not padded to this count.
 * Returns null when the session already has enough seats.
 */
export function hybridSessionSignerMinimumMessage(signerCount: number): string | null {
	if (signerCount >= HYBRID_MIN_SESSION_SIGNERS) return null
	return `Hybrid sessions need at least ${HYBRID_MIN_SESSION_SIGNERS} signers (the notary, the client, and at least one more). Add a witness or another principal, or use a remote or in-person session.`
}
/**
 * Soft ceiling for signer-count dropdown options only.
 * Not a hard product / API / DocOnChain limit — party and seat counts are uncapped.
 */
export const EXPECTED_SESSION_SIGNER_COUNT_MAX = 100 as const
export const EXPECTED_SESSION_SIGNER_COUNT_DEFAULT = 2 as const

/** Pre-signed IEN: principal already signed; session may only need ENP (+ witnesses). */
export const PRE_SIGNED_SESSION_SIGNER_COUNT_MIN = 1 as const

export type SessionSigningMode = "live" | "pre_signed"

function signingPartyRoleFromUnknown(party: unknown): "client" | "witness" | null {
	if (!party || typeof party !== "object" || !("role" in party)) return null
	const role = (party as { role?: unknown }).role
	if (role === "client") return "client"
	// Legacy party role `enp` is a witness. The session notary is a separate seat.
	if (role === "witness" || role === "enp") return "witness"
	return null
}

/**
 * Session seats implied by the client's party list.
 * Live: the quoting ENP, the booking client, then each added client or witness.
 * A legacy party role of `enp` takes a witness seat.
 * Pre-signed: the principal (and any added client) already signed. Witnesses still
 * attend. A missing role stays a witness so older rows keep the same seats.
 *
 * Mixed pre-signed files (some parties still `to_sign`) count the ENP plus every
 * live `to_sign` party, including party 0 when they still need to sign, and
 * exclude `pre_signed` parties. Pure pre-signed (no live `to_sign`) and live
 * mode stay on {@link quotedSessionSignerRolesFromDocumentSigning}.
 */
/** Party 0 tagged as the requester who does not sign (see `requesterOnly` on signing parties). */
export function isRequesterOnlyParty(party: unknown): boolean {
	return Boolean(
		party && typeof party === "object" && (party as { requesterOnly?: unknown }).requesterOnly === true
	)
}

function signingStatusFromUnknown(party: unknown): "pre_signed" | "to_sign" | null {
	if (!party || typeof party !== "object" || !("signingStatus" in party)) return null
	const status = (party as { signingStatus?: unknown }).signingStatus
	if (status === "pre_signed" || status === "to_sign") return status
	return null
}

/**
 * True when a pre_signed file has a real mix of live (`to_sign`) and pre-signed
 * parties. A stale all-unsigned flip (mode pre_signed, every party still unsigned
 * or missing a status) is treated as pure pre-signed so older rows keep the same
 * seats.
 */
function preSignedHasMixedLiveToSignParties(details: {
	mode: SessionSigningMode
	parties: readonly unknown[]
}): boolean {
	if (details.mode !== "pre_signed" || details.parties.length === 0) return false
	const statuses = details.parties.map(signingStatusFromUnknown)
	const staleAllUnsigned = statuses.every(status => status === "to_sign" || status === null)
	if (staleAllUnsigned) return false
	return statuses.some(status => status === "to_sign")
}

function roleForMixedToSignParty(party: unknown, partyIndex: number): SessionSignerRole {
	if (partyIndex === 0) return "principal"
	if (party && typeof party === "object" && "role" in party) {
		const role = (party as { role?: unknown }).role
		if (role === "principal" || role === "client") return "principal"
	}
	const mapped = signingPartyRoleFromUnknown(party)
	return mapped === "client" ? "principal" : "witness"
}

function mixedPreSignedLiveSignerRoles(details: {
	parties: readonly unknown[]
}): SessionSignerRole[] {
	const roles: SessionSignerRole[] = ["enp"]
	details.parties.forEach((party, index) => {
		if (signingStatusFromUnknown(party) !== "to_sign") return
		if (index === 0 && isRequesterOnlyParty(party)) return
		const partyIndex =
			party &&
			typeof party === "object" &&
			"partyIndex" in party &&
			typeof (party as { partyIndex?: unknown }).partyIndex === "number"
				? (party as { partyIndex: number }).partyIndex
				: index
		roles.push(roleForMixedToSignParty(party, partyIndex))
	})
	return roles
}

function sessionSignerCountFromRoles(roles: SessionSignerRole[], mode: SessionSigningMode): number {
	const minimum =
		mode === "pre_signed" ? PRE_SIGNED_SESSION_SIGNER_COUNT_MIN : EXPECTED_SESSION_SIGNER_COUNT_MIN
	return Math.max(minimum, roles.length)
}

/**
 * Historical quote/Qredit seat derivation. Live is identical to
 * {@link sessionSignerRolesFromDocumentSigning}. Pre-signed (including mixed)
 * still uses ENP + later witness seats only, and does not count `to_sign`
 * principals. Pricing and stored quote persistence should keep calling this so
 * mixed-file assignment caps can change without rewriting billed Qredit totals.
 */
export function quotedSessionSignerRolesFromDocumentSigning(details: {
	mode: SessionSigningMode
	parties: readonly unknown[]
}): SessionSignerRole[] {
	const added = details.parties.slice(1)
	if (details.mode === "pre_signed") {
		const roles: SessionSignerRole[] = ["enp"]
		for (const party of added) {
			const role = signingPartyRoleFromUnknown(party) ?? "witness"
			if (role === "witness") roles.push("witness")
		}
		return roles
	}
	// A requester-only uploader (party 0) takes no principal seat.
	const roles: SessionSignerRole[] = isRequesterOnlyParty(details.parties[0])
		? ["enp"]
		: ["enp", "principal"]
	for (const party of added) {
		const role = signingPartyRoleFromUnknown(party) ?? "witness"
		if (role === "client") roles.push("principal")
		else if (role === "witness") roles.push("witness")
	}
	return roles
}

export function quotedSessionSignerCountForDocumentSigning(details: {
	mode: SessionSigningMode
	parties: readonly unknown[]
}): number {
	return sessionSignerCountFromRoles(
		quotedSessionSignerRolesFromDocumentSigning(details),
		details.mode
	)
}

export function sessionSignerRolesFromDocumentSigning(details: {
	mode: SessionSigningMode
	parties: readonly unknown[]
}): SessionSignerRole[] {
	if (preSignedHasMixedLiveToSignParties(details)) {
		return mixedPreSignedLiveSignerRoles(details)
	}
	return quotedSessionSignerRolesFromDocumentSigning(details)
}

/**
 * Derive session seats from the client's signing-party list.
 * Counts follow {@link sessionSignerRolesFromDocumentSigning}.
 */
export function expectedSessionSignerCountForDocumentSigning(details: {
	mode: SessionSigningMode
	parties: readonly unknown[]
}): number {
	return sessionSignerCountFromRoles(sessionSignerRolesFromDocumentSigning(details), details.mode)
}

/** Parse stored client signing details for assignment-time cap recomputation. */
export function documentSigningInputFromUnknown(details: unknown): {
	mode: SessionSigningMode
	parties: readonly unknown[]
} | null {
	if (!details || typeof details !== "object" || Array.isArray(details)) return null
	const record = details as { mode?: unknown; parties?: unknown }
	const parties = Array.isArray(record.parties) ? record.parties : null
	if (!parties) return null
	const mode: SessionSigningMode = record.mode === "pre_signed" ? "pre_signed" : "live"
	return { mode, parties }
}
/** Allows 1 for pre-signed IEN; live quotes still require ≥2 via validateSessionSignerRoles. */
export const ExpectedSessionSignerCountSchema = z
	.number()
	.int()
	.min(PRE_SIGNED_SESSION_SIGNER_COUNT_MIN)

/** Session participant role chosen by the ENP when sending a quote. */
export const SessionSignerRoleSchema = z.enum(["enp", "principal", "witness"])
export type SessionSignerRole = z.infer<typeof SessionSignerRoleSchema>

/**
 * Display names for quote signer slots (ENP + client parties / hybrid seats).
 * When added parties name a role, each seat takes the next name of that role.
 * Otherwise names follow party order: live includes the booking client, and
 * pre-signed maps later parties onto witnesses. Hybrid extras fill remaining
 * non-ENP seats after the booking client.
 *
 * The principal is always the first party (or an added client). A legacy party
 * role of `enp` is not the session notary, so that seat keeps `enpName` and
 * never replaces the principal.
 */
export function sessionSignerDisplayNames(args: {
	slots: ReadonlyArray<{ role: SessionSignerRole }>
	signingMode: SessionSigningMode
	enpName?: string | null
	clientName?: string | null
	parties?: ReadonlyArray<{
		name?: string | null
		role?: string | null
		requesterOnly?: boolean | null
	}> | null
	/** Labels for hybrid participants after the booking client (often emails). */
	hybridParticipantLabels?: ReadonlyArray<string | null | undefined> | null
}): Array<string | null> {
	const enpName = args.enpName?.trim() || null
	const clientName = args.clientName?.trim() || null
	const parties = args.parties ?? []
	const requesterOnlyUploader = isRequesterOnlyParty(parties[0])
	const hybridLabels = (args.hybridParticipantLabels ?? [])
		.map(label => label?.trim() || null)
		.filter((label): label is string => Boolean(label))
	const hasExplicitRoles = parties.some(
		(party, index) => index > 0 && signingPartyRoleFromUnknown(party)
	)

	if (hasExplicitRoles) {
		const principalNames: string[] = []
		const witnessNames: string[] = []
		parties.forEach((party, index) => {
			const name = party.name?.trim() || null
			if (!name) return
			// Requester-only party 0 does not sign — skip so the principal seat
			// names the real signing client.
			if (index === 0 && requesterOnlyUploader) return
			const role = index === 0 ? null : signingPartyRoleFromUnknown(party)
			// Index 0 stays the principal on pre-signed quotes too. A stored role of
			// `enp` is ignored here so the ENP user record cannot take this name.
			if (index === 0 || role === "client") {
				principalNames.push(name)
				return
			}
			if (role === "witness") witnessNames.push(name)
		})
		if (principalNames.length === 0 && clientName) principalNames.push(clientName)
		let principalIndex = 0
		let witnessIndex = 0
		let hybridIndex = 0
		return args.slots.map(slot => {
			if (slot.role === "enp") return enpName
			if (slot.role === "witness") {
				return witnessNames[witnessIndex++] ?? hybridLabels[hybridIndex++] ?? null
			}
			return principalNames[principalIndex++] ?? hybridLabels[hybridIndex++] ?? clientName
		})
	}

	const signingParties = requesterOnlyUploader ? parties.slice(1) : parties
	const partyNames = signingParties
		.map(party => party.name?.trim() || null)
		.filter((name): name is string => Boolean(name))

	const nonEnpPool: string[] = []
	if (args.signingMode === "pre_signed") {
		// Witness seats use later signing parties; principal is handled below.
		nonEnpPool.push(...partyNames.slice(1))
	} else if (partyNames.length > 0) {
		nonEnpPool.push(...partyNames)
	} else if (clientName) {
		nonEnpPool.push(clientName)
	}

	// Hybrid participants are seats after the booking-client principal.
	if (hybridLabels.length > 0) {
		if (nonEnpPool.length === 0 && clientName) nonEnpPool.push(clientName)
		nonEnpPool.push(...hybridLabels)
	}

	const principalFromParties = partyNames[0] ?? null
	let nonEnpIndex = 0
	let usedPrincipalFromParties = false
	return args.slots.map(slot => {
		if (slot.role === "enp") return enpName
		// Pre-signed witness seats still use later parties. The principal seat
		// uses the first signing party (skipping a requester-only uploader).
		if (args.signingMode === "pre_signed" && slot.role === "principal") {
			if (!usedPrincipalFromParties) {
				usedPrincipalFromParties = true
				if (principalFromParties) return principalFromParties
			}
			return clientName
		}
		const fromPool = nonEnpPool[nonEnpIndex++] ?? null
		if (fromPool) return fromPool
		if (slot.role === "principal") return clientName
		return null
	})
}

export const SessionSignerRolesSchema = z
	.array(SessionSignerRoleSchema)
	.min(PRE_SIGNED_SESSION_SIGNER_COUNT_MIN)

/** Per-signer role + when that person is scheduled to sign. */
export const SessionSignerSlotSchema = z.object({
	role: SessionSignerRoleSchema,
	/** ISO datetime when this signer is expected to sign / join. */
	scheduledAt: z.string().min(1),
})
export type SessionSignerSlot = z.infer<typeof SessionSignerSlotSchema>

export const SessionSignerSlotsSchema = z.array(SessionSignerSlotSchema)

/** Quote payloads require at least one scheduled signer slot. */
export const RequiredSessionSignerSlotsSchema = SessionSignerSlotsSchema.min(
	PRE_SIGNED_SESSION_SIGNER_COUNT_MIN
)

/** Truncate to minute for shared-vs-split schedule comparison. */
export function normalizeSignerScheduleMinuteKey(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso.trim()
	return date.toISOString().slice(0, 16)
}

/** True when every slot shares the same scheduled minute. */
export function areSignerSchedulesShared(slots: SessionSignerSlot[]): boolean {
	if (slots.length === 0) return true
	const first = normalizeSignerScheduleMinuteKey(slots[0]!.scheduledAt)
	return slots.every(slot => normalizeSignerScheduleMinuteKey(slot.scheduledAt) === first)
}

export function rolesFromSessionSignerSlots(slots: SessionSignerSlot[]): SessionSignerRole[] {
	return slots.map(slot => slot.role)
}

export function earliestSessionSignerScheduledAt(slots: SessionSignerSlot[]): string | null {
	if (slots.length === 0) return null
	let earliest = slots[0]!
	for (const slot of slots) {
		if (new Date(slot.scheduledAt).getTime() < new Date(earliest.scheduledAt).getTime()) {
			earliest = slot
		}
	}
	return earliest.scheduledAt
}

export function latestSessionSignerScheduledAt(slots: SessionSignerSlot[]): string | null {
	if (slots.length === 0) return null
	let latest = slots[0]!
	for (const slot of slots) {
		if (new Date(slot.scheduledAt).getTime() > new Date(latest.scheduledAt).getTime()) {
			latest = slot
		}
	}
	return latest.scheduledAt
}

/** Non-ENP slots used when splitting REN into ENP+signer child meetings. */
export function nonEnpSessionSignerSlots(slots: SessionSignerSlot[]): SessionSignerSlot[] {
	return slots.filter(slot => slot.role !== "enp")
}

/**
 * Split REN: the booking client is the first principal signer, so they belong only to that
 * child meeting. Other principal children are for invited clients. Null when no child matches
 * (e.g. the caller only passed still-open children and the booking child already ended).
 */
export function resolveSplitBookingClientChildId(
	parentSlots: SessionSignerSlot[],
	children: { id: string; sessionSignerSlots?: SessionSignerSlot[] | null }[]
): string | null {
	const firstPrincipal = nonEnpSessionSignerSlots(parentSlots).find(s => s.role === "principal")
	if (!firstPrincipal) return null
	const principalChildren = children
		.map(child => ({
			id: child.id,
			slot: nonEnpSessionSignerSlots(child.sessionSignerSlots ?? [])[0],
		}))
		.filter((c): c is { id: string; slot: SessionSignerSlot } => c.slot?.role === "principal")
		.toSorted(
			(a, b) =>
				Date.parse(a.slot.scheduledAt) - Date.parse(b.slot.scheduledAt) || a.id.localeCompare(b.id)
		)
	const key = normalizeSignerScheduleMinuteKey(firstPrincipal.scheduledAt)
	return (
		principalChildren.find(c => normalizeSignerScheduleMinuteKey(c.slot.scheduledAt) === key)?.id ??
		null
	)
}

/** True when REN should create one child meeting per non-ENP signer (distinct schedules). */
export function shouldSplitRenIntoChildMeetings(slots: SessionSignerSlot[]): boolean {
	return !areSignerSchedulesShared(slots) && nonEnpSessionSignerSlots(slots).length > 0
}

/**
 * ENP signs last and does not pick their own time — mirror the latest non-ENP
 * signer schedule onto every ENP slot (REN split meetings and IEN).
 */
export function syncEnpScheduledAtFromNonEnpSigners(
	slots: SessionSignerSlot[]
): SessionSignerSlot[] {
	const nonEnp = nonEnpSessionSignerSlots(slots)
	const latest = latestSessionSignerScheduledAt(nonEnp)
	if (!latest) return slots
	return slots.map(slot => (slot.role === "enp" ? { ...slot, scheduledAt: latest } : slot))
}

function signerScheduleTime(iso: string): number {
	const time = Date.parse(iso)
	return Number.isFinite(time) ? time : Number.MAX_SAFE_INTEGER
}

/**
 * Original slot indexes in queued signing order.
 * Non-ENP slots go by `scheduledAt` ascending, then original index.
 * ENP indexes stay last, even when their time matches the latest client or witness.
 */
export function queuedSigningOrderIndexes(slots: SessionSignerSlot[]): number[] {
	const nonEnp: number[] = []
	const enp: number[] = []
	slots.forEach((slot, index) => {
		if (slot.role === "enp") enp.push(index)
		else nonEnp.push(index)
	})
	nonEnp.sort((a, b) => {
		const diff =
			signerScheduleTime(slots[a]!.scheduledAt) - signerScheduleTime(slots[b]!.scheduledAt)
		return diff !== 0 ? diff : a - b
	})
	return [...nonEnp, ...enp]
}

/**
 * Queued admission: pair people to quote seats, then sort by those seat times.
 * `signers` is seat order (selection order), not the signing sequence.
 * The same role consumes the next matching non-ENP slot. The ENP is omitted;
 * callers append them last. Re-running this on the sorted result is not valid.
 */
export function orderQueuedSignersBySchedule<T extends { userId: string; role: string }>(
	signers: T[],
	slots: SessionSignerSlot[],
	enpUserId: string
): T[] {
	const seats = slots
		.map((slot, index) => ({ slot, index }))
		.filter(entry => entry.slot.role !== "enp")
	const used = new Set<number>()
	const matched: { signer: T; time: number; index: number }[] = []
	const unmatched: T[] = []

	for (const signer of signers) {
		const normalized = signer.role.trim().toLowerCase()
		// The notary is not queued. A client party is another principal.
		if (signer.userId === enpUserId || normalized === "notary" || normalized === "enp") continue
		const role = normalized === "witness" ? "witness" : "principal"
		const seatIndex = seats.findIndex(
			(entry, index) => !used.has(index) && entry.slot.role === role
		)
		if (seatIndex < 0) {
			unmatched.push(signer)
			continue
		}
		used.add(seatIndex)
		const seat = seats[seatIndex]!
		matched.push({
			signer,
			time: signerScheduleTime(seat.slot.scheduledAt),
			index: seat.index,
		})
	}

	matched.sort((a, b) => a.time - b.time || a.index - b.index)
	return [...matched.map(entry => entry.signer), ...unmatched]
}

export function sessionSignerSlotsFromRoles(
	roles: SessionSignerRole[],
	scheduledAt: string
): SessionSignerSlot[] {
	return roles.map(role => ({ role, scheduledAt }))
}

export function resizeSessionSignerSlots(
	current: SessionSignerSlot[] | undefined,
	count: number,
	fallbackScheduledAt: string
): SessionSignerSlot[] {
	const roles = resizeSessionSignerRoles(
		current?.map(slot => slot.role),
		count
	)
	return roles.map((role, index) => ({
		role,
		scheduledAt: current?.[index]?.scheduledAt?.trim() || fallbackScheduledAt,
	}))
}

export function migrateSessionSignerSlotsToSigningMode(
	current: SessionSignerSlot[] | undefined,
	signingMode: SessionSigningMode,
	fallbackScheduledAt: string
): SessionSignerSlot[] {
	const roles = migrateSessionSignerRolesToSigningMode(
		current?.map(slot => slot.role),
		signingMode
	)
	const byRoleQueue = new Map<SessionSignerRole, string[]>()
	for (const slot of current ?? []) {
		const queue = byRoleQueue.get(slot.role) ?? []
		queue.push(slot.scheduledAt)
		byRoleQueue.set(slot.role, queue)
	}
	return roles.map(role => {
		const queue = byRoleQueue.get(role)
		const scheduledAt = queue?.shift()?.trim() || fallbackScheduledAt
		return { role, scheduledAt }
	})
}

/** Copy when a quote/booking schedule is already past (create path; reschedule allows past windows). */
export function sessionSignerScheduleInPastMessage(
	signerIndex: number,
	opts?: { sharedSchedule?: boolean }
): string {
	if (opts?.sharedSchedule) {
		return "This schedule is in the past. Choose a new date and time in the future — once the original appointment time has passed, that slot can no longer be used."
	}
	return `Signer ${signerIndex + 1}: that scheduled time has already passed. Choose a new date and time in the future — once the original appointment time has passed, that slot can no longer be used.`
}

export function validateSessionSignerSlots(
	slots: SessionSignerSlot[],
	signingMode: SessionSigningMode = "live",
	opts?: { sharedSchedule?: boolean }
): string | null {
	const roleError = validateSessionSignerRolesForSigningMode(
		rolesFromSessionSignerSlots(slots),
		signingMode
	)
	if (roleError) return roleError
	/** Allow ~1 minute of clock skew so "now" picks don't fail validation. */
	const earliestAllowedMs = Date.now() - 60_000
	for (const [index, slot] of slots.entries()) {
		if (!slot.scheduledAt.trim()) {
			return `Signer ${index + 1} needs a schedule.`
		}
		const scheduledMs = new Date(slot.scheduledAt).getTime()
		if (Number.isNaN(scheduledMs)) {
			return `Signer ${index + 1} has an invalid schedule.`
		}
		if (scheduledMs < earliestAllowedMs) {
			return sessionSignerScheduleInPastMessage(index, opts)
		}
	}
	return null
}

/**
 * Reschedule may keep windows that already opened (past scheduledAt).
 * Only roles + parseable non-empty datetimes are required at the contract layer.
 */
export function validateSessionSignerSlotsForReschedule(
	slots: SessionSignerSlot[],
	signingMode: SessionSigningMode = "live"
): string | null {
	const roleError = validateSessionSignerRolesForSigningMode(
		rolesFromSessionSignerSlots(slots),
		signingMode
	)
	if (roleError) return roleError
	for (const [index, slot] of slots.entries()) {
		if (!slot.scheduledAt.trim()) {
			return `Signer ${index + 1} needs a schedule.`
		}
		const scheduledMs = new Date(slot.scheduledAt).getTime()
		if (Number.isNaN(scheduledMs)) {
			return `Signer ${index + 1} has an invalid schedule.`
		}
	}
	return null
}

/** Pre-signed sessions never include the client as a signer; live sessions always do. */
export function inferSessionSigningModeFromRoles(roles: SessionSignerRole[]): SessionSigningMode {
	return roles.includes("principal") ? "live" : "pre_signed"
}

export function clampExpectedSessionSignerCount(value: number | undefined): number {
	const parsed = Math.floor(Number(value) || EXPECTED_SESSION_SIGNER_COUNT_DEFAULT)
	return Math.max(EXPECTED_SESSION_SIGNER_COUNT_MIN, parsed)
}

/** Default roles: ENP + principal, then witnesses for additional signers. */
export function defaultSessionSignerRoles(
	count: number = EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
): SessionSignerRole[] {
	const target = clampExpectedSessionSignerCount(count)
	const roles: SessionSignerRole[] = ["enp", "principal"]
	while (roles.length < target) roles.push("witness")
	return roles
}

export function clampPreSignedSessionSignerCount(value: number | undefined): number {
	const parsed = Math.floor(Number(value) || PRE_SIGNED_SESSION_SIGNER_COUNT_MIN)
	return Math.max(PRE_SIGNED_SESSION_SIGNER_COUNT_MIN, parsed)
}

/** Pre-signed: ENP only, then witnesses for additional session signers. */
export function defaultPreSignedSessionSignerRoles(
	count: number = PRE_SIGNED_SESSION_SIGNER_COUNT_MIN
): SessionSignerRole[] {
	const target = clampPreSignedSessionSignerCount(count)
	const roles: SessionSignerRole[] = ["enp"]
	while (roles.length < target) roles.push("witness")
	return roles
}

export function defaultSessionSignerRolesForSigningMode(
	signingMode: SessionSigningMode,
	count?: number
): SessionSignerRole[] {
	return signingMode === "pre_signed"
		? defaultPreSignedSessionSignerRoles(count)
		: defaultSessionSignerRoles(count)
}

export function normalizePreSignedSessionSignerRoles(
	input: SessionSignerRole[] | undefined,
	count?: number
): SessionSignerRole[] {
	const stripped = (input ?? []).filter(role => role !== "principal")
	const target = clampPreSignedSessionSignerCount(
		count ?? (stripped.length || PRE_SIGNED_SESSION_SIGNER_COUNT_MIN)
	)
	const base =
		stripped.length >= PRE_SIGNED_SESSION_SIGNER_COUNT_MIN && stripped[0] === "enp"
			? stripped
			: defaultPreSignedSessionSignerRoles(target)
	if (base.length === target) return base
	if (base.length < target) {
		return [
			...base,
			...Array.from({ length: target - base.length }, () => "witness" as SessionSignerRole),
		]
	}
	return base.slice(0, target)
}

export function normalizeSessionSignerRolesForSigningMode(
	input: SessionSignerRole[] | undefined,
	signingMode: SessionSigningMode,
	count?: number
): SessionSignerRole[] {
	return signingMode === "pre_signed"
		? normalizePreSignedSessionSignerRoles(input, count)
		: normalizeSessionSignerRoles(input, count)
}

/** Preserve witnesses when toggling signing status on a quote line. */
export function migrateSessionSignerRolesToSigningMode(
	current: SessionSignerRole[] | undefined,
	signingMode: SessionSigningMode
): SessionSignerRole[] {
	if (signingMode === "pre_signed") {
		const witnesses = (current ?? []).filter(role => role === "witness")
		return normalizePreSignedSessionSignerRoles(["enp", ...witnesses])
	}
	const witnesses = (current ?? []).filter(role => role === "witness")
	if ((current ?? []).some(role => role === "principal")) {
		return normalizeSessionSignerRoles(current)
	}
	return normalizeSessionSignerRoles(["enp", "principal", ...witnesses])
}

export function resizeSessionSignerRoles(
	current: SessionSignerRole[] | undefined,
	count: number
): SessionSignerRole[] {
	const target = clampExpectedSessionSignerCount(count)
	const base =
		current?.length && current.length >= EXPECTED_SESSION_SIGNER_COUNT_MIN
			? [...current]
			: defaultSessionSignerRoles(target)
	if (base.length === target) return base
	if (base.length < target) {
		return [
			...base,
			...Array.from({ length: target - base.length }, () => "witness" as SessionSignerRole),
		]
	}
	return base.slice(0, target)
}

export function normalizeSessionSignerRoles(
	input: SessionSignerRole[] | undefined,
	count?: number
): SessionSignerRole[] {
	return resizeSessionSignerRoles(
		input,
		count ?? input?.length ?? EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	)
}

export function validateSessionSignerRoles(roles: SessionSignerRole[]): string | null {
	if (roles.length < EXPECTED_SESSION_SIGNER_COUNT_MIN) {
		return `At least ${EXPECTED_SESSION_SIGNER_COUNT_MIN} signers are required.`
	}
	const enpCount = roles.filter(role => role === "enp").length
	const principalCount = roles.filter(role => role === "principal").length
	if (enpCount !== 1) return "Exactly one ENP is required."
	if (principalCount < 1) return "At least one client (principal) is required."
	return null
}

export function validatePreSignedSessionSignerRoles(roles: SessionSignerRole[]): string | null {
	if (roles.length < PRE_SIGNED_SESSION_SIGNER_COUNT_MIN) {
		return `At least ${PRE_SIGNED_SESSION_SIGNER_COUNT_MIN} signer is required.`
	}
	const enpCount = roles.filter(role => role === "enp").length
	const principalCount = roles.filter(role => role === "principal").length
	if (enpCount !== 1) return "Exactly one ENP is required."
	if (principalCount > 0) {
		return "Pre-signed documents do not include the client as a session signer."
	}
	return null
}

export function validateSessionSignerRolesForSigningMode(
	roles: SessionSignerRole[],
	signingMode: SessionSigningMode
): string | null {
	return signingMode === "pre_signed"
		? validatePreSignedSessionSignerRoles(roles)
		: validateSessionSignerRoles(roles)
}

export function sessionParticipantRolesFromSignerRoles(roles: SessionSignerRole[]): {
	principalCount: number
	witnessCount: number
	enpCount: number
} {
	return {
		enpCount: roles.filter(role => role === "enp").length,
		principalCount: roles.filter(role => role === "principal").length,
		witnessCount: roles.filter(role => role === "witness").length,
	}
}

function clampSessionSignerCountForMode(
	count: number | undefined,
	signingMode: SessionSigningMode = "live"
): number {
	const fromRoles = count
	return signingMode === "pre_signed"
		? clampPreSignedSessionSignerCount(fromRoles)
		: clampExpectedSessionSignerCount(fromRoles)
}

export function pickSessionSignerRolesForEstimate(
	lines: {
		expectedSessionSignerCount?: number
		sessionSignerRoles?: SessionSignerRole[]
		signingMode?: SessionSigningMode
	}[]
): SessionSignerRole[] {
	if (!lines.length) return defaultSessionSignerRoles()
	let best = lines[0]!
	let bestMode: SessionSigningMode = best.signingMode ?? "live"
	let bestCount = clampSessionSignerCountForMode(
		best.sessionSignerRoles?.length ?? best.expectedSessionSignerCount,
		bestMode
	)
	for (const line of lines) {
		const mode = line.signingMode ?? "live"
		const count = clampSessionSignerCountForMode(
			line.sessionSignerRoles?.length ?? line.expectedSessionSignerCount,
			mode
		)
		if (count > bestCount) {
			best = line
			bestMode = mode
			bestCount = count
		}
	}
	return normalizeSessionSignerRolesForSigningMode(best.sessionSignerRoles, bestMode, bestCount)
}

/**
 * Qredit and client quote totals use the longest signer list.
 * A session aggregate stored on the review wins only when it is longer than every document,
 * so an extra real session witness is billed and a shorter document cannot pad the others.
 */
export function preferredQuotedSessionSignerRoles(args: {
	lines: {
		expectedSessionSignerCount?: number
		sessionSignerRoles?: SessionSignerRole[]
		signingMode?: SessionSigningMode
	}[]
	requestExpectedSessionSignerCount?: number | null
	requestSessionSignerRoles?: SessionSignerRole[] | null
}): SessionSignerRole[] {
	const fromLines = args.lines.length > 0 ? pickSessionSignerRolesForEstimate(args.lines) : []
	const requestRoles = args.requestSessionSignerRoles ?? []
	const requestCount = Math.max(
		requestRoles.length,
		Math.floor(Number(args.requestExpectedSessionSignerCount) || 0)
	)
	if (requestCount > fromLines.length) {
		if (requestRoles.length > 0) {
			return requestRoles.length >= requestCount
				? requestRoles
				: normalizeSessionSignerRoles(requestRoles, requestCount)
		}
		return defaultSessionSignerRoles(Math.max(EXPECTED_SESSION_SIGNER_COUNT_MIN, requestCount))
	}
	if (fromLines.length > 0) return fromLines
	if (requestRoles.length > 0) return requestRoles
	return defaultSessionSignerRoles(
		Math.max(
			EXPECTED_SESSION_SIGNER_COUNT_MIN,
			requestCount || EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
		)
	)
}

/** `YYYY-MM-DD` calendar date string pattern */
export const CALENDAR_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/

/** True when `value` is a real calendar date in `YYYY-MM-DD` form (UTC). */
export function isCalendarYmd(value: string): boolean {
	if (!CALENDAR_YMD_REGEX.test(value)) return false
	const [year, month, day] = value.split("-").map(part => Number(part))
	if (!year || !month || !day) return false
	const utc = new Date(Date.UTC(year, month - 1, day))
	return (
		utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
	)
}

/** Lexicographic compare for `YYYY-MM-DD` strings. */
export function compareCalendarYmd(left: string, right: string): number {
	return left.localeCompare(right)
}

export const CalendarYmdStringSchema = z
	.string()
	.regex(CALENDAR_YMD_REGEX, "Use YYYY-MM-DD format")
	.refine(isCalendarYmd, "Enter a valid calendar date")

/**
 * Philippine mobile digits after stripping spaces/dashes/parentheses.
 * Accepts `09XXXXXXXXX`, `9XXXXXXXXX`, `639XXXXXXXXX`, or `+639XXXXXXXXX`.
 */
export const PHILIPPINE_MOBILE_DIGITS_REGEX = /^(?:0|63)?9\d{9}$/

/**
 * Normalize a Philippine mobile input to E.164 (`+639XXXXXXXXX`), or `null` if invalid.
 */
export function normalizePhilippineMobile(value: string): string | null {
	const trimmed = value.trim()
	if (!trimmed) return null
	if (!/^\+?[\d\s\-()]+$/.test(trimmed)) return null
	const digits = trimmed.replace(/\D/g, "")
	if (!PHILIPPINE_MOBILE_DIGITS_REGEX.test(digits)) return null
	if (digits.startsWith("0")) return `+63${digits.slice(1)}`
	if (digits.startsWith("63")) return `+${digits}`
	return `+63${digits}`
}

/** Required Philippine mobile number for sign-up / contact fields. */
export const PhilippinePhoneSchema = z
	.string()
	.min(1, "Contact number is required")
	.max(32)
	.refine(value => normalizePhilippineMobile(value) !== null, {
		message: "Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)",
	})

/**
 * Optional phone for profile updates. Empty is allowed; non-empty values must be
 * a Philippine mobile number (local or E.164), with optional formatting (` `, `-`, `()`,).
 */
export const OptionalPhoneSchema = z
	.string()
	.max(32)
	.refine(
		value => {
			const trimmed = value.trim()
			if (!trimmed) return true
			return normalizePhilippineMobile(trimmed) !== null
		},
		{
			message: "Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)",
		}
	)

export const BOUNDED_JSON_RECORD_MAX_KEYS = 200
export const BOUNDED_JSON_RECORD_KEY_MAX_LENGTH = 120
export const BOUNDED_JSON_STRING_MAX_LENGTH = 5000
export const BOUNDED_JSON_ARRAY_MAX_ITEMS = 100
export const BOUNDED_JSON_MAX_DEPTH = 5

export type BoundedJsonValue =
	| string
	| number
	| boolean
	| null
	| BoundedJsonValue[]
	| { [key: string]: BoundedJsonValue }

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false
	const prototype = Object.getPrototypeOf(value)
	return prototype === Object.prototype || prototype === null
}

function isBoundedJsonRecord(value: unknown, depth = 0): value is Record<string, unknown> {
	if (!isPlainRecord(value)) return false
	if (depth > BOUNDED_JSON_MAX_DEPTH) return false

	const entries = Object.entries(value)
	if (entries.length > BOUNDED_JSON_RECORD_MAX_KEYS) return false

	return entries.every(
		([key, entryValue]) =>
			key.length > 0 &&
			key.length <= BOUNDED_JSON_RECORD_KEY_MAX_LENGTH &&
			isBoundedJsonValue(entryValue, depth + 1)
	)
}

function isBoundedJsonValue(value: unknown, depth: number): value is BoundedJsonValue {
	if (value === null) return true
	if (typeof value === "string") return value.length <= BOUNDED_JSON_STRING_MAX_LENGTH
	if (typeof value === "number") return Number.isFinite(value)
	if (typeof value === "boolean") return true

	if (Array.isArray(value)) {
		return (
			value.length <= BOUNDED_JSON_ARRAY_MAX_ITEMS &&
			value.every(entry => isBoundedJsonValue(entry, depth + 1))
		)
	}

	return isBoundedJsonRecord(value, depth)
}

export const BoundedJsonRecordSchema = z.custom<Record<string, unknown>>(isBoundedJsonRecord, {
	message: `Expected a JSON object with at most ${BOUNDED_JSON_RECORD_MAX_KEYS} keys and bounded JSON values`,
})

export const IdParamSchema = z.object({
	id: z.coerce.string(),
})

export const NumericIdParamSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const TimestampFields = {
	createdAt: z
		.union([z.date(), z.string()])
		.transform(val => (typeof val === "string" ? new Date(val) : val)),
	updatedAt: z
		.union([z.date(), z.string()])
		.transform(val => (typeof val === "string" ? new Date(val) : val)),
}

export const PaginationInputSchema = z.object({
	page: z.coerce.number().int().min(1).default(1),
	limit: z.coerce.number().int().min(1).max(100).default(20),
})

export const PaginatedResponseMeta = z.object({
	page: z.number(),
	limit: z.number(),
	total: z.number(),
	totalPages: z.number(),
})

/** Firm branding color (`#RRGGBB`). */
export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/

export const HexColorSchema = z.string().regex(HEX_COLOR_REGEX, "Color must be #RRGGBB")
