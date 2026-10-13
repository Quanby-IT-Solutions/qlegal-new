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
export type BrandId = "qlegal" | "notarioph"

/**
 * The colours an email is drawn in.
 *
 * **Shipped with the brand, not with the template.** The mail templates carried one fixed
 * palette — QLegal's purple and pink — so a NotarioPH user got the white label's name and
 * wordmark inside QLegal's colours, which reads as a page that half-loaded. The neutrals
 * are here too: a warm-grey background under a navy mark looks like a mistake nobody can
 * point at.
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

export type Brand = {
	id: BrandId
	/**
	 * The brand as it is presented: the wordmark, the welcome, the logo's alt text.
	 *
	 * The white label's is a lockup — "NotarioPH by Qlegal" — because that is what the
	 * product *is*, and it is what the logo asset itself says.
	 */
	name: string
	/**
	 * The same brand inline in a sentence or a subject line.
	 *
	 * **"Your NotarioPH login code", not "Your NotarioPH by Qlegal login code".** A lockup
	 * is for introducing a brand, not for being read three times in a paragraph; for the
	 * brand with no lockup the two are the same word.
	 */
	shortName: string
	/**
	 * The company operating it, for legal copy, receipts and notarial output.
	 *
	 * **Separate from [name] on purpose.** A white label changes the product's name and not
	 * who runs it: terms, privacy and anything printed on a notarized document still have to
	 * name the operator, and saying "NotarioPH" there would be wrong.
	 */
	operator: string
	/** Where this brand's app lives — every link in an email has to point at the door the user came through. */
	appUrl: string
	/**
	 * Public path of the wordmark used in email, served from [appUrl].
	 *
	 * **Check these against the real deployment before shipping**: the hosts, the support
	 * addresses and this path are the four values here that are environment facts rather
	 * than product ones, and they were filled in from what is in `apps/web/public`.
	 */
	logoPath: string
	/** The name mail is sent as. */
	emailFromName: string
	supportEmail: string
	palette: EmailPalette
}

const QLEGAL: Brand = {
	id: "qlegal",
	// The product and the company are the same thing on this side of the white label, so
	// both read "Quanby Legal". The two fields only diverge for NotarioPH, which is a name
	// over the top of the same operator.
	name: "Quanby Legal",
	shortName: "Quanby Legal",
	operator: "Quanby Legal",
	appUrl: "https://qlegal.ph",
	logoPath: "/qlegal_long.png",
	emailFromName: "Quanby Legal",
	supportEmail: "support@qlegal.ph",
	// The palette the templates already shipped with, moved rather than changed: this brand
	// looks exactly as it did.
	palette: {
		bg: "#f4f2f8",
		card: "#ffffff",
		surface: "#faf8fd",
		border: "#e5dff0",
		text: "#140c20",
		muted: "#5c526b",
		primary: "#8b30ec",
		accent: "#c300b0",
		secondary: "#e22c9a",
		hot: "#ff5e7e",
	},
}

const NOTARIOPH: Brand = {
	id: "notarioph",
	name: "NotarioPH by Qlegal",
	shortName: "NotarioPH",
	operator: "Quanby Legal",
	appUrl: "https://notario.ph",
	logoPath: "/notarioph-logo-header.png",
	emailFromName: "NotarioPH",
	supportEmail: "support@notario.ph",
	// Sampled from `notarioph-logo-header.png` itself — the navy of the wordmark and the red
	// of the underline — rather than picked by eye. The neutrals are cooled to match,
	// so the card does not sit on QLegal's warm violet grey.
	palette: {
		bg: "#f2f5fa",
		card: "#ffffff",
		surface: "#f7f9fd",
		border: "#dde4f0",
		text: "#0c1220",
		muted: "#55607a",
		primary: "#062566",
		accent: "#c9171d",
		secondary: "#1f4f9c",
		hot: "#e4434a",
	},
}

export const BRANDS: Record<BrandId, Brand> = { qlegal: QLEGAL, notarioph: NOTARIOPH }

/**
 * The brand a request is assumed to be for when nothing identifies one.
 *
 * QLegal, because it is the brand the product shipped as: an unlabelled request is far
 * more likely to be an old client or an internal caller than a NotarioPH one, and the
 * white label is the newer door.
 */
export const DEFAULT_BRAND_ID: BrandId = "qlegal"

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

export function isBrandId(value: unknown): value is BrandId {
	return value === "qlegal" || value === "notarioph"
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

export function brandById(id: BrandId | null | undefined): Brand {
	return BRANDS[id && isBrandId(id) ? id : DEFAULT_BRAND_ID]
}
