/**
 * What each front door calls itself (`SET-3`).
 *
 * NotarioPH is a white label of the same product: one codebase, one database, two doors.
 * This is the vocabulary both apps read, so the name on an email and the name on the page
 * it links to cannot drift — which they already had, three spellings deep, before any of
 * this existed.
 *
 * It lives in `@repo/contracts` because that is the one package the web app and the
 * backend both already depend on. Nothing here is a schema; nothing here should grow into
 * one. If this ever needs per-tenant values from the database, it becomes a lookup and
 * this file keeps the defaults.
 */
export type BrandId = "qlegal" | "notarioph"

export type BrandPalette = {
	navy: string
	royal: string
	royalSoft: string
	red: string
	gold: string
	goldSoft: string
	white: string
	darkGray: string
	midnight: string
	midnightElevated: string
	midnightMuted: string
}

export type Brand = {
	id: BrandId
	/**
	 * The brand as it is presented: a page title, a welcome, a logo's alt text.
	 *
	 * The white label's is a lockup — "Notario.PH by QLegal" — because that is what the
	 * product is, and what support.notario.ph already says.
	 */
	name: string
	/**
	 * The same brand inline in a sentence or a subject line.
	 *
	 * **"Your Notario.PH login code", not "Your Notario.PH by QLegal login code".** A lockup
	 * introduces a brand; it is not meant to be read three times in a paragraph. For the
	 * brand with no lockup the two are the same words.
	 */
	shortName: string
	/**
	 * Hours shown on the signed-in help card.
	 *
	 * Both doors are 24/7. A weekday fallback here would revive retired support hours
	 * on a QLegal build.
	 */
	supportHours: string
	/**
	 * The company operating it, for terms, receipts and anything printed on a notarized
	 * document.
	 *
	 * **Constant across the white label.** A white label changes the product's name, not
	 * who runs it, and naming NotarioPH where the operator belongs would be wrong.
	 */
	operator: string
	/**
	 * The Electronic Notarial Facility named on a notarized instrument: "at Notario.PH by
	 * QLegal, an accredited Electronic Notarial Facility".
	 *
	 * Named as the door the notary came through presents it — the white label's lockup
	 * already says who runs it ("by QLegal").
	 */
	notarialFacility: string
	/**
	 * The Supreme Court-accredited facility named in the Terms of Use.
	 *
	 * Constant across the white label. The product name changes per door; the accredited
	 * facility the terms license does not. Not `notarialFacility`, which is how a deed
	 * names the door the notary came through.
	 */
	accreditedFacility: string
	/** Where this brand's app lives — links in mail have to point at the door the reader came through. */
	appUrl: string
	/** Wordmark for email, served from [appUrl]. */
	emailLogoPath: string
	/** The name mail is sent as. */
	emailFromName: string
	supportEmail: string
	/**
	 * The wordmark drawn as type, in two tones, where an image cannot go.
	 *
	 * Social preview cards are rendered server-side from JSX with no access to the PNG
	 * lockup, so they spell the name out: "Notario." in navy, "PH" in red. Splitting it here
	 * keeps that card from being the one place a brand's wordmark is hard-coded.
	 */
	lockup: { head: string; tail: string }
	palette: BrandPalette
}

/**
 * Quanby Legal's kit: deep purple, violet, magenta, gold.
 *
 * Transcribed from `quanby-legal-theme.css`, which the warehouse console already draws
 * from, so the brand has one set of colours rather than one per surface.
 */
const QLEGAL_PALETTE: BrandPalette = {
	navy: "#4A0173",
	royal: "#8B30EC",
	royalSoft: "#B57CFF",
	red: "#D91F8C",
	gold: "#D7AD4B",
	goldSoft: "#F7F4FB",
	white: "#FFFFFF",
	darkGray: "#5D536B",
	midnight: "#13091F",
	midnightElevated: "#1D0D2E",
	midnightMuted: "#2A1440",
}

/**
 * NotarioPH's kit: navy, red, light blue.
 *
 * Transcribed from `notarioph-theme.css` and `landing-brand.ts`, which the public portal
 * already ships — the same values the wordmark is drawn in.
 */
const NOTARIOPH_PALETTE: BrandPalette = {
	navy: "#0B2A68",
	royal: "#2F6BFF",
	royalSoft: "#6B93FF",
	red: "#D71920",
	gold: "#EEF1F6",
	goldSoft: "#F5F7FB",
	white: "#FFFFFF",
	darkGray: "#3A3F4B",
	midnight: "#061530",
	midnightElevated: "#0A1C3D",
	midnightMuted: "#0E2550",
}

export const QLEGAL: Brand = {
	id: "qlegal",
	// The product and the company are the same thing on this side of the white label.
	name: "Quanby Legal",
	shortName: "Quanby Legal",
	supportHours: "24/7",
	operator: "Quanby Legal",
	notarialFacility: "QLegal",
	accreditedFacility: "QLegal",
	appUrl: "https://qlegal.ph",
	emailLogoPath: "/qlegal_long.png",
	emailFromName: "Quanby Legal",
	supportEmail: "support@qlegal.ph",
	lockup: { head: "Quanby", tail: "Legal" },
	palette: QLEGAL_PALETTE,
}

export const NOTARIOPH: Brand = {
	id: "notarioph",
	name: "Notario.PH by QLegal",
	shortName: "Notario.PH",
	supportHours: "24/7",
	operator: "Quanby Legal",
	notarialFacility: "Notario.PH by QLegal",
	accreditedFacility: "QLegal",
	appUrl: "https://notario.ph",
	emailLogoPath: "/notarioph-logo-header.png",
	emailFromName: "Notario.PH",
	supportEmail: "support@notario.ph",
	lockup: { head: "Notario.", tail: "PH" },
	palette: NOTARIOPH_PALETTE,
}

export const BRANDS: Record<BrandId, Brand> = { notarioph: NOTARIOPH, qlegal: QLEGAL }

/**
 * The brand assumed when nothing identifies one.
 *
 * Quanby Legal, because it is what the product shipped as: an unlabelled request is far
 * more likely to be an old client or an internal caller than a NotarioPH one.
 */
export const DEFAULT_BRAND_ID: BrandId = "qlegal"

export function isBrandId(value: unknown): value is BrandId {
	return value === "qlegal" || value === "notarioph"
}

export function brandById(id: BrandId | null | undefined): Brand {
	return BRANDS[id && isBrandId(id) ? id : DEFAULT_BRAND_ID]
}

/**
 * Approved entity sentence. The accredited facility is QLegal; the product name
 * is the door (`shortName`). One period, and no hyphen in "Supreme Court accredited".
 */
export function facilityEntitySentence(
	brand: Pick<Brand, "shortName" | "accreditedFacility">
): string {
	return `${brand.shortName} is a professional networking platform operated under a licensing agreement with ${brand.accreditedFacility}, a Supreme Court accredited facility (ENF) and operated by Quanby Solutions, Inc.`
}
