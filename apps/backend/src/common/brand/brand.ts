/**
 * Who the user thinks they are using.
 *
 * NotarioPH is a white label of the same product: one codebase, one database, two front
 * doors. `users.email` is unique across that database, so a person has **one account with
 * two doors** — nothing about the row says which brand they are in. The brand is therefore
 * a property of the *request*, resolved at the edge, and only falls back to something
 * stored when there is no request at all (a cron, a webhook, a queued email).
 *
 * What belongs here is anything a user can read that differs between the two: the name,
 * the company behind it, the site to link to, the logo, the address mail comes from. What
 * does not belong here is anything internal — `QlegalSessionContext`, table names, log
 * prefixes. Renaming those is churn with risk and nobody sees them.
 */
import {
	BRANDS,
	DEFAULT_BRAND_ID,
	brandById,
	isBrandId,
	type Brand,
	type BrandId,
	type BrandPalette,
} from "@repo/contracts"

export { BRANDS, DEFAULT_BRAND_ID, brandById, isBrandId }
export type { Brand, BrandId, BrandPalette }

/**
 * The colours an email is drawn in, derived from the brand's own kit.
 *
 * **One kit, two renderings.** The templates carried a fixed palette — Quanby Legal's
 * violet and magenta — on every email both front doors send, so a NotarioPH reader got the
 * white label's name and wordmark inside the other brand's colours. The kit itself lives
 * with the brand, beside the one the website draws from, and this maps it onto what an
 * email needs: a gradient rule, a card, and text that stays readable on it.
 */
export type EmailPalette = {
	bg: string
	card: string
	surface: string
	border: string
	text: string
	muted: string
	/** The four that make the brand: the header rule's gradient, links and the wordmark. */
	primary: string
	accent: string
	secondary: string
	hot: string
}

export function emailPalette(brand: Brand): EmailPalette {
	const kit = brand.palette
	return {
		// Tinted from the brand's own light grey rather than a neutral: a warm violet card
		// under a navy mark is the kind of wrong nobody can point at.
		bg: kit.goldSoft,
		card: kit.white,
		surface: kit.goldSoft,
		border: tint(kit.royalSoft),
		text: kit.midnight,
		muted: kit.darkGray,
		primary: kit.royal,
		accent: kit.navy,
		secondary: kit.red,
		hot: kit.royalSoft,
	}
}

/** A border weight of a brand colour: the same hue, close to the card it sits on. */
function tint(hex: string): string {
	const value = hex.replace("#", "")
	const channel = (at: number) => parseInt(value.slice(at, at + 2), 16)
	const mix = (c: number) => Math.round(c + (255 - c) * 0.78)
	const [r, g, b] = [mix(channel(0)), mix(channel(2)), mix(channel(4))]
	return `#${[r, g, b].map(c => c.toString(16).padStart(2, "0")).join("")}`
}

/**
 * The header a native client declares its brand with.
 *
 * Same name and same values as the `mt/notario-mobile-merged-schema` lineage's platform
 * header, so the two mechanisms converge instead of becoming a second vocabulary for the
 * same fact. A phone has no `Origin` worth reading, which is why the header exists.
 */
export const BRAND_HEADER = "x-qlegal-platform-id"

/** Host fragments that identify a brand. Matched as substrings, so previews and staging hosts land correctly. */
const HOST_MARKERS: Array<{ marker: string; id: BrandId }> = [
	{ marker: "notario", id: "notarioph" },
	{ marker: "qlegal", id: "qlegal" },
]

function headerValue(
	headers: Record<string, string | string[] | undefined> | undefined,
	name: string
): string | undefined {
	const raw = headers?.[name] ?? headers?.[name.toLowerCase()]
	const value = Array.isArray(raw) ? raw[0] : raw
	return value?.trim() || undefined
}

function hostOf(value: string | undefined): string {
	if (!value) return ""
	const trimmed = value.trim()
	// **Only parse what is actually a URL.** `Host` arrives bare and may carry a port —
	// `new URL("staging.qlegal.ph:3001")` parses that as a *scheme* and answers an empty
	// hostname, which silently loses the brand.
	if (trimmed.includes("://")) {
		try {
			return new URL(trimmed).hostname.toLowerCase()
		} catch {
			return ""
		}
	}
	return trimmed.split(",", 1)[0]?.trim().toLowerCase().replace(/:\d+$/, "") ?? ""
}

function brandFromHost(host: string): BrandId | null {
	if (!host) return null
	for (const { marker, id } of HOST_MARKERS) {
		if (host.includes(marker)) return id
	}
	return null
}

/**
 * The brand this request is for, or null when nothing in it says.
 *
 * Order is most explicit first: a client that declares its brand is believed, then the
 * origin the browser came from, then the referer, then the host the request arrived on.
 * Null rather than a default, so callers can tell "nobody said" from "said QLegal" — the
 * difference matters when deciding whether to stamp a fallback on an account.
 */
export function resolveBrandIdFromHeaders(
	headers: Record<string, string | string[] | undefined> | undefined
): BrandId | null {
	const declared = headerValue(headers, BRAND_HEADER)
	if (isBrandId(declared)) return declared

	for (const header of ["origin", "referer", "x-forwarded-host", "host"]) {
		const id = brandFromHost(hostOf(headerValue(headers, header)))
		if (id) return id
	}
	return null
}

