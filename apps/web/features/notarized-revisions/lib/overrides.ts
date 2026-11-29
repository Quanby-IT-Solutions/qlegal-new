import {
	REVISION_FONT_SIZE_DEFAULT,
	type NotarizedRevisionPage,
	type RevisionAffiant,
	type RevisionAffiantOverride,
	type RevisionOverrides,
	type RevisionTextOverlay,
	type SealCardPosition,
} from "@repo/contracts"

export type AffiantField = "fullName" | "idType" | "idNumber" | "issuedOn" | "issuedPlace"

export const AFFIANT_FIELDS: AffiantField[] = [
	"fullName",
	"idType",
	"idNumber",
	"issuedOn",
	"issuedPlace",
]

const clamp = (value: number, min: number, max: number) =>
	Math.min(Math.max(value, min), Math.max(min, max))

const round1 = (value: number) => Math.round(value * 10) / 10

/** Keep a fixed-size seal card fully on its page (top-left origin, PDF points). */
export function clampSealCard(
	position: SealCardPosition,
	page: Pick<NotarizedRevisionPage, "visualWidth" | "visualHeight" | "sealCardDefault">
): SealCardPosition {
	const card = page.sealCardDefault
	if (!card) return position
	return {
		x: round1(clamp(position.x, 0, page.visualWidth - card.width)),
		y: round1(clamp(position.y, 0, page.visualHeight - card.height)),
	}
}

/** Where the page's seal card is now: the draft's override, else the default. */
export function sealCardPosition(
	overrides: RevisionOverrides,
	page: NotarizedRevisionPage
): SealCardPosition | null {
	const override = overrides.sealCards[String(page.page)]
	if (override) return override
	return page.sealCardDefault ? { x: page.sealCardDefault.x, y: page.sealCardDefault.y } : null
}

export function setSealCard(
	overrides: RevisionOverrides,
	page: NotarizedRevisionPage,
	position: SealCardPosition | null
): RevisionOverrides {
	const sealCards = { ...overrides.sealCards }
	const key = String(page.page)
	const card = page.sealCardDefault
	const next = position ? clampSealCard(position, page) : null
	if (!next || (card && Math.abs(next.x - card.x) < 0.05 && Math.abs(next.y - card.y) < 0.05)) {
		delete sealCards[key]
	} else {
		sealCards[key] = next
	}
	return { ...overrides, sealCards }
}

/** Arrow-key nudge: 1 pt, Shift 10 pt. */
export function nudge(
	position: { x: number; y: number },
	key: string,
	shift: boolean
): { x: number; y: number } | null {
	const step = shift ? 10 : 1
	switch (key) {
		case "ArrowLeft":
			return { x: position.x - step, y: position.y }
		case "ArrowRight":
			return { x: position.x + step, y: position.y }
		case "ArrowUp":
			return { x: position.x, y: position.y - step }
		case "ArrowDown":
			return { x: position.x, y: position.y + step }
		default:
			return null
	}
}

export const MIN_OVERLAY_SIZE = 12

/** Keep a text box inside its page, at least 12 pt in each direction. */
export function clampOverlay(
	overlay: RevisionTextOverlay,
	page: Pick<NotarizedRevisionPage, "visualWidth" | "visualHeight">
): RevisionTextOverlay {
	const width = round1(clamp(overlay.width, MIN_OVERLAY_SIZE, page.visualWidth))
	const height = round1(clamp(overlay.height, MIN_OVERLAY_SIZE, page.visualHeight))
	return {
		...overlay,
		width,
		height,
		x: round1(clamp(overlay.x, 0, page.visualWidth - width)),
		y: round1(clamp(overlay.y, 0, page.visualHeight - height)),
	}
}

export function newOverlay(
	id: string,
	page: NotarizedRevisionPage,
	at: { x: number; y: number }
): RevisionTextOverlay {
	return clampOverlay(
		{
			id,
			page: page.page,
			x: at.x,
			y: at.y,
			width: 160,
			height: 28,
			text: "Text",
			fontSize: REVISION_FONT_SIZE_DEFAULT,
		},
		page
	)
}

export function upsertOverlay(
	overrides: RevisionOverrides,
	overlay: RevisionTextOverlay
): RevisionOverrides {
	const exists = overrides.textOverlays.some(item => item.id === overlay.id)
	return {
		...overrides,
		textOverlays: exists
			? overrides.textOverlays.map(item => (item.id === overlay.id ? overlay : item))
			: [...overrides.textOverlays, overlay],
	}
}

export function removeOverlay(overrides: RevisionOverrides, id: string): RevisionOverrides {
	return { ...overrides, textOverlays: overrides.textOverlays.filter(item => item.id !== id) }
}

/** The value the certificate will print for one signer field. */
export function affiantValue(
	overrides: RevisionOverrides,
	base: RevisionAffiant,
	field: AffiantField
): string {
	const override = overrides.affiants.find(item => item.index === base.index)
	return override?.[field] ?? base[field]
}

/**
 * Set one signer field. Typing the original value back removes the override, so an untouched
 * row never shows up in the diff.
 */
export function setAffiantField(
	overrides: RevisionOverrides,
	base: RevisionAffiant,
	field: AffiantField,
	value: string
): RevisionOverrides {
	const current = overrides.affiants.find(item => item.index === base.index)
	const next: RevisionAffiantOverride = { ...(current ?? { index: base.index }) }
	if (value === base[field]) delete next[field]
	else next[field] = value
	const rest = overrides.affiants.filter(item => item.index !== base.index)
	const hasChange = AFFIANT_FIELDS.some(key => next[key] !== undefined)
	const affiants = hasChange ? [...rest, next] : rest
	affiants.sort((a, b) => a.index - b.index)
	return { ...overrides, affiants }
}

/** Overrides as the server stores them: no empty rows, pages and overlays in a stable order. */
export function normalizedOverrides(overrides: RevisionOverrides): RevisionOverrides {
	return {
		...overrides,
		affiants: overrides.affiants
			.filter(item => AFFIANT_FIELDS.some(key => item[key] !== undefined))
			.sort((a, b) => a.index - b.index),
	}
}

export function sameOverrides(a: RevisionOverrides, b: RevisionOverrides): boolean {
	return JSON.stringify(normalizedOverrides(a)) === JSON.stringify(normalizedOverrides(b))
}
