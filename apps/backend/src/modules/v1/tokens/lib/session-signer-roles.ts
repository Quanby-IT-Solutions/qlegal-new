/** Keep in sync with @repo/contracts shared session signer role helpers. */

export type SessionSignerRole = "enp" | "principal" | "witness"

const EXPECTED_SESSION_SIGNER_COUNT_MIN = 2 as const
const EXPECTED_SESSION_SIGNER_COUNT_DEFAULT = 2 as const
const EXPECTED_SESSION_SIGNER_COUNT_MAX = 100 as const
const PRE_SIGNED_SESSION_SIGNER_COUNT_MIN = 1 as const

type SessionSigningMode = "live" | "pre_signed"

function clampExpectedSessionSignerCount(count: number | undefined): number {
	const parsed = Math.floor(Number(count) || EXPECTED_SESSION_SIGNER_COUNT_DEFAULT)
	return Math.min(
		EXPECTED_SESSION_SIGNER_COUNT_MAX,
		Math.max(EXPECTED_SESSION_SIGNER_COUNT_MIN, parsed)
	)
}

function clampPreSignedSessionSignerCount(count: number | undefined): number {
	const parsed = Math.floor(Number(count) || PRE_SIGNED_SESSION_SIGNER_COUNT_MIN)
	return Math.min(
		EXPECTED_SESSION_SIGNER_COUNT_MAX,
		Math.max(PRE_SIGNED_SESSION_SIGNER_COUNT_MIN, parsed)
	)
}

function clampSessionSignerCountForMode(
	count: number | undefined,
	signingMode: SessionSigningMode = "live"
): number {
	return signingMode === "pre_signed"
		? clampPreSignedSessionSignerCount(count)
		: clampExpectedSessionSignerCount(count)
}

export function defaultSessionSignerRoles(
	count: number = EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
): SessionSignerRole[] {
	const target = clampExpectedSessionSignerCount(count)
	const roles: SessionSignerRole[] = ["enp", "principal"]
	while (roles.length < target) roles.push("witness")
	return roles
}

function defaultPreSignedSessionSignerRoles(
	count: number = PRE_SIGNED_SESSION_SIGNER_COUNT_MIN
): SessionSignerRole[] {
	const target = clampPreSignedSessionSignerCount(count)
	const roles: SessionSignerRole[] = ["enp"]
	while (roles.length < target) roles.push("witness")
	return roles
}

function normalizePreSignedSessionSignerRoles(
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

function normalizeSessionSignerRolesForSigningMode(
	input: SessionSignerRole[] | undefined,
	signingMode: SessionSigningMode,
	count?: number
): SessionSignerRole[] {
	return signingMode === "pre_signed"
		? normalizePreSignedSessionSignerRoles(input, count)
		: normalizeSessionSignerRoles(input, count)
}

function resizeSessionSignerRoles(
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

function normalizeSessionSignerRoles(
	input: SessionSignerRole[] | undefined,
	count?: number
): SessionSignerRole[] {
	return resizeSessionSignerRoles(
		input,
		count ?? input?.length ?? EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	)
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

export function quotedSessionSignerCountForFile(file: {
	expectedSessionSignerCount?: number | null
	signingMode?: SessionSigningMode | null
}): number {
	const mode = file.signingMode === "pre_signed" ? "pre_signed" : "live"
	return clampSessionSignerCountForMode(file.expectedSessionSignerCount ?? undefined, mode)
}
