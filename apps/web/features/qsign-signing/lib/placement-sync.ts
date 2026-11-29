import type { SigningField } from "@repo/contracts"
import type { DocumentField, SigningUiField } from "@repo/signing-ui"

/**
 * Light refresh for field placement (QUA-786).
 *
 * `replaceSigningFields` emits no realtime event, so a field moved in one
 * open plot or ceremony view used to stay where it was in every other view
 * until a reload. Rather than a new collaboration protocol, the views re-read
 * the field list on the same 3-second beat the ceremony already polls the
 * roster on, and adopt it only when the placement actually changed. Placement
 * freezes after the first signature, so the refresh stops there too.
 */
export const PLACEMENT_SYNC_MS = 3000

/**
 * How long after a local edit the plot editor leaves the server's copy alone.
 *
 * Covers the editor's 1-second autosave debounce plus the save itself, so a
 * poll that lands mid-save cannot replace the user's own newer edit with the
 * older snapshot the server still has.
 */
export const PLACEMENT_SYNC_QUIET_MS = 5000

type PlacementGeometry = {
	type: string
	recipientId: string
	purpose: string
	pageNumber: number
	x: number
	y: number
	width: number
	height: number
	rotation: number
}

function fromUiField(field: SigningUiField): PlacementGeometry {
	return {
		type: field.type,
		recipientId: field.recipientId ?? "",
		purpose: field.purpose ?? "",
		pageNumber: field.pageNumber,
		x: field.x,
		y: field.y,
		width: field.width,
		height: field.height,
		rotation: field.rotation ?? 0,
	}
}

function fromDocumentField(field: DocumentField): PlacementGeometry {
	return {
		type: field.type,
		recipientId: field.recipientId,
		purpose: field.purpose ?? "",
		pageNumber: field.position.pageNumber,
		x: field.position.x,
		y: field.position.y,
		width: field.size.width,
		height: field.size.height,
		rotation: field.rotation ?? 0,
	}
}

function sortKey(field: PlacementGeometry): string {
	return [
		field.purpose,
		field.recipientId,
		field.type,
		String(field.pageNumber).padStart(4, "0"),
		String(Math.round(field.y)).padStart(6, "0"),
		String(Math.round(field.x)).padStart(6, "0"),
	].join("|")
}

/** Within a point: the server stores the same numbers the editor sent, give or take rounding. */
const TOLERANCE_PT = 1

/**
 * Whether the editor's working copy and a fresh server list place the same
 * fields in the same spots.
 *
 * Ids are ignored on purpose: every save re-inserts the hand-placed rows with
 * new database ids, so comparing ids would make each of the user's own saves
 * look like someone else's change and wipe their undo history.
 */
export function samePlacement(
	local: readonly DocumentField[],
	server: readonly SigningUiField[]
): boolean {
	if (local.length !== server.length) return false
	const a = local.map(fromDocumentField).sort((l, r) => sortKey(l).localeCompare(sortKey(r)))
	const b = server.map(fromUiField).sort((l, r) => sortKey(l).localeCompare(sortKey(r)))
	return a.every((field, index) => {
		const other = b[index]!
		return (
			field.type === other.type &&
			field.recipientId === other.recipientId &&
			field.purpose === other.purpose &&
			field.pageNumber === other.pageNumber &&
			field.rotation === other.rotation &&
			Math.abs(field.x - other.x) <= TOLERANCE_PT &&
			Math.abs(field.y - other.y) <= TOLERANCE_PT &&
			Math.abs(field.width - other.width) <= TOLERANCE_PT &&
			Math.abs(field.height - other.height) <= TOLERANCE_PT
		)
	})
}

/**
 * The ceremony's view of placement: ids included.
 *
 * Unlike the editor, the ceremony signs fields BY id, and a re-placed set has
 * new ids — so a changed id is itself a reason to re-read, or the signer
 * would be signing a field that no longer exists.
 */
export function ceremonyPlacementKey(rows: readonly SigningField[]): string {
	return rows
		.map(row =>
			[row.id, row.page, row.x, row.y, row.width, row.height, row.rotation ?? 0].join(":")
		)
		.sort()
		.join(";")
}

/** Placement is frozen once any field carries a mark. */
export function placementFrozen(rows: readonly { signed?: boolean | null }[]): boolean {
	return rows.some(row => Boolean(row.signed))
}
