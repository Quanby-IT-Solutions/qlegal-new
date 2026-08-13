import type { enpProfiles, users } from "@repo/db/schema"

import type { LmsKycStatus, LmsUpsertUserInput } from "./lms.client"

type UserRow = Pick<typeof users.$inferSelect, "id" | "email" | "name">
type EnpRow = Pick<
	typeof enpProfiles.$inferSelect,
	| "firstName"
	| "middleName"
	| "lastName"
	| "phoneE164"
	| "notaryAddress"
	| "homeStreet"
	| "barangay"
	| "cityProvince"
	| "identityStatus"
	| "identityVerifiedAt"
>

function mapKycStatus(identityStatus: EnpRow["identityStatus"]): LmsKycStatus {
	switch (identityStatus) {
		case "verified":
			return "VERIFIED"
		case "pending":
			return "PENDING"
		case "failed":
			return "REJECTED"
		case "unverified":
		default:
			return "UNVERIFIED"
	}
}

function composeAddress(parts: Array<string | null | undefined>): string | null {
	const cleaned = parts.map(p => p?.trim()).filter((p): p is string => !!p)
	return cleaned.length ? cleaned.join(", ") : null
}

/** Canonical full name QLearn stores as `users.name` (certificates / reissues). */
export function composeLmsCanonicalName(parts: {
	firstName: string
	middleName?: string | null
	lastName: string
}): string {
	return [parts.firstName, parts.middleName?.trim() ?? "", parts.lastName]
		.map(p => p.trim())
		.filter(Boolean)
		.join(" ")
}

function splitName(full: string): { firstName: string; middleName: string; lastName: string } {
	const trimmed = full.trim()
	if (!trimmed) return { firstName: "", middleName: "", lastName: "" }
	const parts = trimmed.split(/\s+/)
	if (parts.length === 1) return { firstName: parts[0]!, middleName: "", lastName: "" }
	if (parts.length === 2) return { firstName: parts[0]!, middleName: "", lastName: parts[1]! }
	return {
		firstName: parts[0]!,
		middleName: parts.slice(1, -1).join(" "),
		lastName: parts[parts.length - 1]!,
	}
}

/**
 * Build draft §1 upsert body from QLegal user + ENP profile rows.
 *
 * **Role:** We send an integration marker role for LMS **audit only**. QLearn must
 * persist the user as a **student** learner and must not create teacher/admin/dean roles from
 * this integration (see product rules for `/integration/users/upsert`).
 *
 * **Name:** Always send canonical `name` (QLearn certificate source) plus first/middle/last.
 */
export function buildLmsUpsertInput(user: UserRow, enp: EnpRow): LmsUpsertUserInput {
	const fallback = splitName(user.name ?? "")
	const firstName = enp.firstName?.trim() || fallback.firstName
	const middleName = enp.middleName?.trim() || fallback.middleName || ""
	const lastName = enp.lastName?.trim() || fallback.lastName
	const name =
		user.name?.trim() || composeLmsCanonicalName({ firstName, middleName, lastName })

	return {
		id: user.id,
		email: user.email,
		name,
		firstName,
		middleName,
		lastName,
		phoneNumber: enp.phoneE164?.trim() ?? null,
		address:
			composeAddress([enp.notaryAddress, enp.homeStreet, enp.barangay, enp.cityProvince]) ??
			enp.notaryAddress?.trim() ??
			null,
		homeStreet: enp.homeStreet?.trim() ?? null,
		barangay: enp.barangay?.trim() ?? null,
		cityProvince: enp.cityProvince?.trim() ?? null,
		// QLearn's current integration sample accepts "PRINCIPAL" for this flow.
		role: "PRINCIPAL",
		kycStatus: mapKycStatus(enp.identityStatus),
		kycVerifiedAt: enp.identityVerifiedAt ? new Date(enp.identityVerifiedAt).toISOString() : null,
	}
}
