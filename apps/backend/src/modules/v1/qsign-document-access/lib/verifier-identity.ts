import { BadRequestException } from "@nestjs/common"

import {
	verifierIdentityIssues,
	type DeclaredVerifierIdentity,
	type VerifierIdentityInput,
} from "@repo/contracts"
import type { QsignVerifierIdentityDetails } from "@repo/db/schema"

import type { QsignVerifierIdentity } from "./record-qsign-verification-event"
import { normalizeVerifierEmail } from "./verifier-email-code"

const VERIFIER_TYPES = new Set(["private_individual", "company", "government_agency"])

/** Collapse runs of whitespace and drop control characters from a declared name part. */
function clean(value: string | null | undefined, max: number): string | null {
	const text = (value ?? "")
		.replace(/\p{Cc}/gu, " ")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, max)
	return text || null
}

/** `Given Middle Surname`, skipping an empty middle name. */
export function verifierFullName(parts: {
	givenName: string
	middleName: string | null
	surname: string
}): string {
	return [parts.givenName, parts.middleName, parts.surname].filter(Boolean).join(" ")
}

/**
 * The "Verify Your Identity" form as the backend keeps it. The zod schema already
 * rejected a missing or malformed identity; this re-checks the organization / agency rule
 * and the attestation (so a caller that skipped the schema still cannot store a half
 * identity) and normalizes the values. Throws 400 on anything missing.
 */
export function declaredVerifierIdentity(
	input: VerifierIdentityInput,
	now: Date
): QsignVerifierIdentity & { details: QsignVerifierIdentityDetails } {
	const issue = verifierIdentityIssues(input)
	const givenName = clean(input.givenName, 80)
	const surname = clean(input.surname, 80)
	const email = normalizeVerifierEmail(input.email)
	if (
		issue ||
		input.attest !== true ||
		!VERIFIER_TYPES.has(input.verifierType) ||
		!givenName ||
		!surname ||
		!email.includes("@")
	) {
		throw new BadRequestException(
			issue ??
				"Tell us who you are: choose how you are accessing the document, enter your given name, surname and email, and confirm the information is accurate."
		)
	}
	const details: QsignVerifierIdentityDetails = {
		organizationName:
			input.verifierType === "private_individual" ? null : clean(input.organizationName, 160),
		givenName,
		middleName: clean(input.middleName, 80),
		surname,
		confirmedAt: now.toISOString(),
	}
	return {
		type: input.verifierType,
		name: verifierFullName(details),
		email,
		details,
	}
}

function text(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null
}

/** `metadata.identity` for an access or verification event. */
export function identityMetadata(identity: QsignVerifierIdentity): Record<string, unknown> {
	return {
		type: identity.type,
		email: identity.email,
		...(identity.details ?? {}),
	}
}

/**
 * Reads `metadata.identity` back for History. Rows written before the identity form (or
 * by signed-in readers without one) have none.
 */
export function declaredIdentityFromMetadata(
	metadata: Record<string, unknown> | null | undefined
): DeclaredVerifierIdentity | null {
	const raw = metadata?.["identity"]
	if (!raw || typeof raw !== "object") return null
	const value = raw as Record<string, unknown>
	const type = text(value["type"])
	const givenName = text(value["givenName"])
	const surname = text(value["surname"])
	const email = text(value["email"])
	const confirmedAt = text(value["confirmedAt"])
	if (!type || !VERIFIER_TYPES.has(type) || !givenName || !surname || !email || !confirmedAt) {
		return null
	}
	const middleName = text(value["middleName"])
	return {
		type: type as DeclaredVerifierIdentity["type"],
		organizationName: text(value["organizationName"]),
		givenName,
		middleName,
		surname,
		fullName: verifierFullName({ givenName, middleName, surname }),
		email,
		confirmedAt,
	}
}
