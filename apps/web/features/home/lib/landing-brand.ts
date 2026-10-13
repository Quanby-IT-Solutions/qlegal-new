import { brand } from "@/core/brand/brand"

/**
 * Brand tokens for the public portal, from the brand this build serves (`SET-3`).
 *
 * These values were NotarioPH's, hard-coded — which is why the white label needed a branch
 * of its own. The shape is unchanged, so the dozen files reading `LANDING_BRAND` carry on
 * as they were; what changed is that the other door now gets its own name, lockup and
 * colours from the same shape instead of wearing these.
 */
const LOCKUP = {
	notarioph: {
		logoSrc: "/notarioph-logo.png?v=19",
		logoSrcDark: "/notarioph-logo-light.png?v=19",
		/** Square-ish mark for structured data and link previews, where a wordmark crops badly. */
		markSrc: "/notarioph-primary-logo.png",
	},
	qlegal: {
		logoSrc: "/qlegal_long.png",
		logoSrcDark: "/qlegal_long.png",
		markSrc: "/qlegal-mark.png",
	},
} as const

export const LANDING_BRAND = {
	name: brand.name,
	fullName: brand.name,
	/** The brand said inside a sentence, where the lockup would read as a mouthful. */
	shortName: brand.shortName,
	/** The company operating it — terms, receipts, and anything a notarial record carries. */
	operator: brand.operator,
	/** Full lockup (icon + wordmark + tagline) */
	logoSrc: LOCKUP[brand.id].logoSrc,
	/** Same lockup for light surfaces */
	logoSrcDark: LOCKUP[brand.id].logoSrcDark,
	/** The mark alone — structured data, link previews, anything square. */
	markSrc: LOCKUP[brand.id].markSrc,
	logoAlt: `${brand.name}. Digital. Secure. Trusted.`,
	portalLabel: {
		enp: "ENP Portal",
		lawyer: "Lawyer Portal",
		client: "Client Portal",
	},
	colors: brand.palette,
} as const
