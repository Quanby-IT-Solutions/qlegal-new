/**
 * What a signature-field save actually changed, for the audit trail.
 *
 * A save replaces the whole hand-placed set (new row ids every time), and autosave
 * runs it often. Logging one "field placed" row per field on every save padded the
 * History with rows for fields nobody touched, so only real changes are logged:
 * a field that appeared, one that moved or was resized/rotated, and one that went away.
 */

export type PlacedFieldShape = {
	id: string
	role: string
	type: string
	quicksignSignerId: string | null
	signerUserId: string | null
	label: string | null
	page: number
	x: number
	y: number
	width: number
	height: number
	rotation: number
}

export type FieldPlacementChange =
	| { kind: "added"; field: PlacedFieldShape }
	| { kind: "moved"; field: PlacedFieldShape; previous: PlacedFieldShape }
	| { kind: "removed"; field: PlacedFieldShape }

/** Coordinates within this distance count as the same spot (float noise from the editor). */
const GEOMETRY_EPSILON = 1e-4

/** Who the field is for and what it is; a change here is a different field, not a move. */
function identityKey(field: PlacedFieldShape): string {
	return [
		field.role,
		field.type,
		field.quicksignSignerId ?? "",
		field.signerUserId ?? "",
		field.label ?? "",
	].join("\u0000")
}

function sameNumber(a: number, b: number): boolean {
	return Math.abs(a - b) <= GEOMETRY_EPSILON
}

function sameGeometry(a: PlacedFieldShape, b: PlacedFieldShape): boolean {
	return (
		a.page === b.page &&
		sameNumber(a.x, b.x) &&
		sameNumber(a.y, b.y) &&
		sameNumber(a.width, b.width) &&
		sameNumber(a.height, b.height) &&
		sameNumber(a.rotation, b.rotation)
	)
}

/** Reading order on the document, so pairing a moved field is stable. */
function byPosition(a: PlacedFieldShape, b: PlacedFieldShape): number {
	return a.page - b.page || a.y - b.y || a.x - b.x
}

function groupByIdentity(fields: PlacedFieldShape[]): Map<string, PlacedFieldShape[]> {
	const groups = new Map<string, PlacedFieldShape[]>()
	for (const field of [...fields].sort(byPosition)) {
		const key = identityKey(field)
		const group = groups.get(key)
		if (group) group.push(field)
		else groups.set(key, [field])
	}
	return groups
}

/**
 * Compare the set before a save with the set after it. Fields with the same signer,
 * role, type and label at the same spot are unchanged and produce nothing. Left-over
 * fields with the same identity are paired in reading order as moves; anything else
 * is an addition (after) or a removal (before).
 */
export function diffPlacedFields(
	before: PlacedFieldShape[],
	after: PlacedFieldShape[]
): FieldPlacementChange[] {
	const previousGroups = groupByIdentity(before)
	const changes: FieldPlacementChange[] = []
	const unmatchedAfter = new Map<string, PlacedFieldShape[]>()

	for (const [key, group] of groupByIdentity(after)) {
		const previous = previousGroups.get(key) ?? []
		const left: PlacedFieldShape[] = []
		for (const field of group) {
			const same = previous.findIndex(candidate => sameGeometry(candidate, field))
			if (same >= 0) previous.splice(same, 1)
			else left.push(field)
		}
		if (left.length > 0) unmatchedAfter.set(key, left)
	}

	for (const [key, group] of unmatchedAfter) {
		const previous = previousGroups.get(key) ?? []
		for (const field of group) {
			const from = previous.shift()
			changes.push(from ? { kind: "moved", field, previous: from } : { kind: "added", field })
		}
	}

	for (const group of previousGroups.values()) {
		for (const field of group) changes.push({ kind: "removed", field })
	}
	return changes
}
