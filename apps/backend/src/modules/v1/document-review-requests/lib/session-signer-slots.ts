import {
	areSignerSchedulesShared,
	defaultSessionSignerRoles,
	earliestSessionSignerScheduledAt,
	nonEnpSessionSignerSlots,
	rolesFromSessionSignerSlots,
	sessionSignerSlotsFromRoles,
	validateSessionSignerSlots,
	type SessionSignerRole,
	type SessionSignerSlot,
	type SessionSigningMode,
} from "@repo/contracts"

export function resolveLineSessionSignerSlots(input: {
	sessionSignerSlots?: SessionSignerSlot[]
	sessionSignerRoles?: SessionSignerRole[]
	signingMode?: SessionSigningMode
	fallbackScheduledAt: string
}): SessionSignerSlot[] {
	const signingMode = input.signingMode ?? "live"
	if (input.sessionSignerSlots && input.sessionSignerSlots.length > 0) {
		const error = validateSessionSignerSlots(input.sessionSignerSlots, signingMode)
		if (error) throw new Error(error)
		return input.sessionSignerSlots
	}
	const roles = input.sessionSignerRoles?.length
		? input.sessionSignerRoles
		: defaultSessionSignerRoles()
	return sessionSignerSlotsFromRoles(roles, input.fallbackScheduledAt)
}

export function resolveReviewSessionSignerSlots(input: {
	sessionSignerSlots?: SessionSignerSlot[] | null
	sessionSignerRoles?: SessionSignerRole[] | null
	fallbackScheduledAt: string
}): SessionSignerSlot[] {
	if (input.sessionSignerSlots && input.sessionSignerSlots.length > 0) {
		return input.sessionSignerSlots
	}
	const roles = input.sessionSignerRoles?.length
		? input.sessionSignerRoles
		: defaultSessionSignerRoles()
	return sessionSignerSlotsFromRoles(roles, input.fallbackScheduledAt)
}

export function sharedOrEarliestSignerSchedule(slots: SessionSignerSlot[]): Date {
	if (areSignerSchedulesShared(slots) && slots[0]?.scheduledAt) {
		return new Date(slots[0].scheduledAt)
	}
	const earliest = earliestSessionSignerScheduledAt(slots)
	return earliest ? new Date(earliest) : new Date()
}

export {
	areSignerSchedulesShared,
	nonEnpSessionSignerSlots,
	rolesFromSessionSignerSlots,
	sessionSignerSlotsFromRoles,
}
