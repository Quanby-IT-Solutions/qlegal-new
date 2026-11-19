import { PUBLIC_PROFILE_ID_PATTERN, PublicProfileSchema, type PublicProfile } from "@repo/contracts"

/** What a visitor sees when there is no page. One shape for every reason, on purpose. */
export type PublicProfileLoad =
	| { status: "ok"; profile: PublicProfile }
	| { status: "not-found" }
	/** The backend answered 429 for this visitor's address. Transient, never cached. */
	| { status: "rate-limited" }

const LOAD_TIMEOUT_MS = 8_000

const MAX_FORWARDED_HOPS = 10
const FORWARDED_HOP = /^[0-9a-f:.]{2,45}$/i

/**
 * The backend limits this endpoint per visitor, found by walking the `x-forwarded-for` chain from
 * the right past its trusted proxies. Server renders reach it from the Next server, so the chain
 * Next received (visitor, then every proxy in front of Next) is forwarded whole; the backend
 * decides which hops are its own. Forwarding only one hop made every visitor behind the same
 * nginx or load balancer share one bucket.
 *
 * Only IP-shaped hops survive, capped at the last ten, so the header can carry nothing else.
 * `cf-connecting-ip` is never read: nothing in this deployment is behind Cloudflare.
 */
export function forwardedForChain(headerList: Pick<Headers, "get">): string | null {
	const hops = (headerList.get("x-forwarded-for") ?? "")
		.split(",")
		.map(hop => hop.trim())
		.filter(hop => FORWARDED_HOP.test(hop))
		.slice(-MAX_FORWARDED_HOPS)
	if (hops.length > 0) return hops.join(", ")
	const real = headerList.get("x-real-ip")?.trim()
	return real && FORWARDED_HOP.test(real) ? real : null
}

export async function fetchPublicProfile(
	id: string,
	options: { base: string; forwardedFor?: string | null; signal?: AbortSignal }
): Promise<PublicProfileLoad> {
	// A malformed id is "not found" without a request: same page, no extra backend work.
	if (!PUBLIC_PROFILE_ID_PATTERN.test(id)) return { status: "not-found" }

	const response = await fetch(`${options.base}/public-profile/${encodeURIComponent(id)}`, {
		headers: {
			accept: "application/json",
			...(options.forwardedFor ? { "x-forwarded-for": options.forwardedFor } : {}),
		},
		cache: "no-store",
		signal: options.signal ?? AbortSignal.timeout(LOAD_TIMEOUT_MS),
	})
	if (response.status === 404) return { status: "not-found" }
	if (response.status === 429) return { status: "rate-limited" }
	if (!response.ok) throw new Error(`public profile request failed (${response.status})`)

	const parsed = PublicProfileSchema.safeParse(await response.json())
	// A body that is not the allow-listed shape is never rendered.
	if (!parsed.success) throw new Error("public profile response did not match the contract")
	return { status: "ok", profile: parsed.data }
}
