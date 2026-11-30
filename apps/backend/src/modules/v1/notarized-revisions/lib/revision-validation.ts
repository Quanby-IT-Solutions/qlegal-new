import { ORPCError } from "@orpc/server"
import type { PDFFont } from "pdf-lib"

import type { NotarizedRevisionPage, RevisionOverrides, RevisionWarning } from "@repo/contracts"
import {
	layoutTextOverlay,
	standaloneHelvetica,
	unsupportedWinAnsiCharacters,
} from "@repo/notarial-pdf"

/** Rounding slack for coordinates the browser computed from scaled pixels. */
export const BOUNDS_TOLERANCE = 0.5

let helveticaFont: Promise<PDFFont> | null = null
function helvetica(): Promise<PDFFont> {
	helveticaFont ??= standaloneHelvetica()
	return helveticaFont
}

function badRequest(message: string, code?: string): never {
	throw new ORPCError("BAD_REQUEST", { message, ...(code ? { data: { code } } : {}) })
}

/**
 * T-015 §5.4: page bounds, page types, encodable text and limits. Throws 400 on anything the
 * renderer would have to guess about; returns the warnings the editor shows (overflow, ENB name
 * mismatch). `mode: "publish"` also refuses overflowing text (422 TEXT_OVERFLOW).
 */
/**
 * Signer rows must exist on the certificate and appear once. Page-independent, so it runs
 * before the backdrop is composed (T-015 Guard L3: invalid input is a 400, never a 500).
 */
export function assertAffiantOverrides(overrides: RevisionOverrides, affiantCount: number): void {
	const seenAffiants = new Set<number>()
	for (const affiant of overrides.affiants) {
		if (affiant.index >= affiantCount) {
			badRequest(`Signer row ${affiant.index + 1} does not exist on this certificate.`)
		}
		if (seenAffiants.has(affiant.index)) {
			badRequest(`Signer row ${affiant.index + 1} is listed twice.`)
		}
		seenAffiants.add(affiant.index)
	}
}

export async function validateRevisionOverrides(input: {
	overrides: RevisionOverrides
	pages: readonly NotarizedRevisionPage[]
	affiantCount: number
	mode: "save" | "publish"
}): Promise<RevisionWarning[]> {
	const { overrides, pages } = input
	const byPage = new Map(pages.map(page => [page.page, page]))
	const warnings: RevisionWarning[] = []

	assertAffiantOverrides(overrides, input.affiantCount)

	for (const [key, position] of Object.entries(overrides.sealCards)) {
		const pageNumber = Number(key)
		const page = byPage.get(pageNumber)
		if (!page) badRequest(`Page ${key} does not exist.`)
		if (page.isCertificate) badRequest(`The certificate page's seal cannot be moved.`)
		if (!page.sealCardMovable || !page.sealCardDefault) {
			badRequest(`Page ${pageNumber} has no seal card to move.`)
		}
		const card = page.sealCardDefault
		if (
			!Number.isFinite(position.x) ||
			!Number.isFinite(position.y) ||
			position.x < -BOUNDS_TOLERANCE ||
			position.y < -BOUNDS_TOLERANCE ||
			position.x > page.visualWidth - card.width + BOUNDS_TOLERANCE ||
			position.y > page.visualHeight - card.height + BOUNDS_TOLERANCE
		) {
			badRequest(`The seal card on page ${pageNumber} must stay inside the page.`)
		}
	}

	const font = await helvetica()
	const ids = new Set<string>()
	for (const overlay of overrides.textOverlays) {
		if (ids.has(overlay.id)) badRequest("Two text boxes share the same id.")
		ids.add(overlay.id)
		const page = byPage.get(overlay.page)
		if (!page) badRequest(`Page ${overlay.page} does not exist.`)
		if (page.isCertificate) badRequest("Text boxes can't be placed on the certificate page.")
		if (
			overlay.x < -BOUNDS_TOLERANCE ||
			overlay.y < -BOUNDS_TOLERANCE ||
			overlay.x + overlay.width > page.visualWidth + BOUNDS_TOLERANCE ||
			overlay.y + overlay.height > page.visualHeight + BOUNDS_TOLERANCE
		) {
			badRequest(`A text box on page ${overlay.page} must sit fully inside the page.`)
		}
		const bad = unsupportedWinAnsiCharacters(overlay.text, font)
		if (bad.length > 0) {
			badRequest(
				`These characters can't be printed: ${bad.join(" ")}. Remove them and try again.`,
				"UNSUPPORTED_CHARACTERS"
			)
		}
		if (layoutTextOverlay(overlay, font).overflows) {
			if (input.mode === "publish") {
				throw new ORPCError("UNPROCESSABLE_CONTENT", {
					message: `Text doesn't fit its box on page ${overlay.page}. Make the box larger or the text shorter.`,
					data: { code: "TEXT_OVERFLOW" },
				})
			}
			warnings.push({
				code: "TEXT_OVERFLOW",
				message: `Text doesn't fit its box on page ${overlay.page}.`,
				page: overlay.page,
				overlayId: overlay.id,
			})
		}
	}

	for (const affiant of overrides.affiants) {
		for (const value of [
			affiant.fullName,
			affiant.idType,
			affiant.idNumber,
			affiant.issuedOn,
			affiant.issuedPlace,
		]) {
			if (!value) continue
			const bad = unsupportedWinAnsiCharacters(value, font)
			if (bad.length > 0) {
				badRequest(
					`These characters can't be printed on the certificate: ${bad.join(" ")}.`,
					"UNSUPPORTED_CHARACTERS"
				)
			}
		}
	}
	return warnings
}

/** Lower-case, accent-folded, single-spaced: how the ENB name check compares names. */
export function normalizedPersonName(value: string): string {
	return value
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.trim()
}

/**
 * Q3: the ENB entry is never edited by a correction. When a corrected signer name no longer
 * appears among the entry's party names, warn so the admin can fix the ENB separately.
 */
export function enbNameMismatchWarnings(input: {
	correctedNames: { index: number; fullName: string }[]
	enbPartyNames: readonly string[]
}): RevisionWarning[] {
	if (input.enbPartyNames.length === 0) return []
	const known = new Set(input.enbPartyNames.map(normalizedPersonName))
	return input.correctedNames
		.filter(name => !known.has(normalizedPersonName(name.fullName)))
		.map(name => ({
			code: "ENB_NAME_MISMATCH" as const,
			message: `Signer ${name.index + 1} now reads "${name.fullName}", which differs from the ENB entry. The ENB entry is not changed by this correction.`,
			affiantIndex: name.index,
		}))
}
