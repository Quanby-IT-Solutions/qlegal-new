/** Keep in sync with @repo/contracts shared session signer role helpers. */

export type SessionSignerRole = "enp" | "principal" | "witness"

const EXPECTED_SESSION_SIGNER_COUNT_MIN = 2 as const
const EXPECTED_SESSION_SIGNER_COUNT_DEFAULT = 2 as const
const EXPECTED_SESSION_SIGNER_COUNT_MAX = 10 as const

function clampExpectedSessionSignerCount(count: number | undefined): number {
	const parsed = Math.floor(Number(count) || EXPECTED_SESSION_SIGNER_COUNT_DEFAULT)
	return Math.min(
		EXPECTED_SESSION_SIGNER_COUNT_MAX,
		Math.max(EXPECTED_SESSION_SIGNER_COUNT_MIN, parsed)
	)
}

export function defaultSessionSignerRoles(
	count: number = EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
): SessionSignerRole[] {
	const target = clampExpectedSessionSignerCount(count)
	const roles: SessionSignerRole[] = ["enp", "principal"]
	while (roles.length < target) roles.push("witness")
	return roles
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
	lines: { expectedSessionSignerCount?: number; sessionSignerRoles?: SessionSignerRole[] }[]
): SessionSignerRole[] {
	if (!lines.length) return defaultSessionSignerRoles()
	let best = lines[0]!
	let bestCount = clampExpectedSessionSignerCount(best.expectedSessionSignerCount)
	for (const line of lines) {
		const lineCount = clampExpectedSessionSignerCount(line.expectedSessionSignerCount)
		if (lineCount > bestCount) {
			best = line
			bestCount = lineCount
		}
	}
	return normalizeSessionSignerRoles(best.sessionSignerRoles, bestCount)
}
