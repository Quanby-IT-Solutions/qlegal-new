import { PUBLIC_PROFILE_ID_PATTERN, PublicProfileSchema, type PublicProfile } from "@repo/contracts"

/** What a visitor sees when there is no page. One shape for every reason, on purpose. */
export type PublicProfileLoad = { status: "ok"; profile: PublicProfile } | { status: "not-found" }

const LOAD_TIMEOUT_MS = 8_000

/**
 * The backend limits this endpoint per client IP and trusts the LAST `x-forwarded-for` hop. Server
 * renders reach it from the Next server, so without this every visitor would share one bucket.
 * Pass the visitor's own address as the (only) hop. Nothing else about the visitor is forwarded.
 */
export function visitorForwardedFor(headerList: Pick<Headers, "get">): string | null {
	const hops = (headerList.get("x-forwarded-for") ?? "")
		.split(",")
		.map(hop => hop.trim())
		.filter(Boolean)
	return hops.at(-1) ?? headerList.get("x-real-ip")?.trim() ?? null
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
	if (!response.ok) throw new Error(`public profile request failed (${response.status})`)

	const parsed = PublicProfileSchema.safeParse(await response.json())
	// A body that is not the allow-listed shape is never rendered.
	if (!parsed.success) throw new Error("public profile response did not match the contract")
	return { status: "ok", profile: parsed.data }
}
