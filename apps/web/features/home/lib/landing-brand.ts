import { brand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"

/**
 * Brand tokens for the public portal, from the brand this build serves (`SET-3`).
 *
 * These values were NotarioPH's, hard-coded — which is why the white label needed a branch
 * of its own. The shape is unchanged, so the dozen files reading `LANDING_BRAND` carry on
 * as they were; what changed is that the other door now gets its own name, lockup and
 * colours from the same shape instead of wearing these.
 */
export const LANDING_BRAND = {
	name: brand.name,
	fullName: brand.name,
	/** The brand said inside a sentence, where the lockup would read as a mouthful. */
	shortName: brand.shortName,
	/** The company operating it — terms, receipts, and anything a notarial record carries. */
	operator: brand.operator,
	/** Full lockup (icon + wordmark + tagline), for dark surfaces. */
	logoSrc: brandAssets.wordmarkOnDark,
	/** The same lockup for light surfaces. */
	logoSrcDark: brandAssets.wordmark,
	/** The mark alone — structured data, link previews, anything square. */
	markSrc: brandAssets.primary,
	logoAlt: `${brand.name}. Digital. Secure. Trusted.`,
	portalLabel: {
		enp: "ENP Portal",
		lawyer: "Lawyer Portal",
		client: "Client Portal",
	},
	colors: brand.palette,
} as const
