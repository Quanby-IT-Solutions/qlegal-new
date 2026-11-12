import type { BrandId } from "./brand.js"

/**
 * Facility named in the Electronic Notarial Book certification for Quanby Legal.
 *
 * One string for the English line, the Filipino line, the register preview, and the
 * generated book PDF. Code identifiers, routes, and columns keep their existing names.
 *
 * The comma in "Quanby Solutions, Inc." matches the legal name in the Terms. This
 * string is printed on the notarial book and needs legal sign-off before it ships.
 */
export const ENB_FACILITY_NAME = "Quanby Legal operated by Quanby Solutions, Inc."

/** Platform line on a Notario.PH notarial book. Exact lockup, including "QLegal". */
export const NOTARIOPH_ENB_FACILITY_NAME = "Notario.PH by QLegal"

/** Notarial-book platform/facility line for the door that produced the book. */
export function enbFacilityNameForBrand(brandId: BrandId): string {
	return brandId === "notarioph" ? NOTARIOPH_ENB_FACILITY_NAME : ENB_FACILITY_NAME
}
