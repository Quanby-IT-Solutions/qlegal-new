import type { UserProfile } from "@repo/contracts"

function profileManagesGovernmentId(profile: UserProfile): boolean {
	return profile.role === "client" || profile.role === "enp"
}

/**
 * OCR sync finished enough to stop post-KYC polling: dated/none expiry, or an ID type label.
 * `unknown` with no type is the DB default — keep polling until timeout so late OCR can land.
 */
export function isGovernmentIdOcrReady(profile: UserProfile): boolean {
	if (profile.identityStatus !== "verified") return false
	const kind = profile.governmentIdExpiryKind
	if (kind === "dated" || kind === "none") return true
	if (profile.governmentIdType?.trim()) return true
	return false
}

/**
 * UI loading skeleton: only while expiry kind is still missing from the profile payload.
 * Do not treat default `unknown` (no OCR type yet / never synced) as infinite loading.
 */
export function isProfileGovernmentIdDetailsPending(profile: UserProfile): boolean {
	if (profile.identityStatus !== "verified") return false
	if (!profileManagesGovernmentId(profile)) return false

	const kind = profile.governmentIdExpiryKind
	if (kind === "dated" || kind === "none" || kind === "unknown") return false
	if (profile.governmentIdType?.trim()) return false

	return kind == null
}

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

/**
 * After KYC success, keep refetching until identity is verified and government ID OCR
 * fields are populated (or we time out). Matches backend HyperVerge log retry window (~22s).
 */
export async function pollProfileAfterKycSuccess(
	refetch: () => Promise<{ data?: UserProfile }>,
	options?: { maxAttempts?: number; intervalMs?: number }
): Promise<UserProfile | undefined> {
	const maxAttempts = options?.maxAttempts ?? 24
	const intervalMs = options?.intervalMs ?? 1000

	let last: UserProfile | undefined

	for (let i = 0; i < maxAttempts; i++) {
		const refreshed = await refetch()
		last = refreshed.data

		if (last?.identityStatus === "verified" && isGovernmentIdOcrReady(last)) {
			return last
		}

		if (i < maxAttempts - 1) {
			await sleep(intervalMs)
		}
	}

	return last
}
