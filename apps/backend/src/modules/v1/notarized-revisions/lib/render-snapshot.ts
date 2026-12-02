import { createHash } from "node:crypto"

import {
	canonicalRevisionDiffJson,
	type RevisionAffiant,
	type RevisionDiff,
	type RevisionOverrides,
	type RevisionTextOverlay,
	type SealCardPosition,
} from "@repo/contracts"
import {
	NotarialRenderInputSchema,
	type NotarialRenderInput,
} from "@repo/qsign-contracts/notarial-render"

import { SCHEMA_SEAL_PLACEHOLDER } from "@/common/notarial/qlegal-notarial-render-adapter"

/**
 * T-015: the certificate data a sealed version was printed with, as stored in
 * `qsign_render_snapshots.render_input`. Dates are ISO strings; `sealImage` (a constant
 * placeholder the painter never draws) is left out and re-attached on parse. The ENP ink data
 * URL is kept as printed.
 */
export type SerializedRenderInput = Omit<
	NotarialRenderInput,
	"sealImage" | "notarizedAt" | "edst"
> & {
	notarizedAt: string
	edst: Omit<NotarialRenderInput["edst"], "paidAt"> & { paidAt?: string | null }
}

export function serializeRenderInput(input: NotarialRenderInput): SerializedRenderInput {
	const { sealImage: _sealImage, notarizedAt, edst, ...rest } = input
	const { paidAt, ...edstRest } = edst
	return {
		...rest,
		notarizedAt: notarizedAt.toISOString(),
		edst: {
			...edstRest,
			...(paidAt === undefined ? {} : { paidAt: paidAt ? paidAt.toISOString() : null }),
		},
	}
}

export function parseRenderInput(value: unknown): NotarialRenderInput {
	if (!value || typeof value !== "object") throw new Error("Render snapshot is empty.")
	const raw = value as SerializedRenderInput
	const { paidAt, ...edstRest } = raw.edst ?? ({} as SerializedRenderInput["edst"])
	return NotarialRenderInputSchema.parse({
		...raw,
		notarizedAt: new Date(raw.notarizedAt),
		edst: {
			...edstRest,
			...(paidAt === undefined ? {} : { paidAt: paidAt ? new Date(paidAt) : null }),
		},
		sealImage: SCHEMA_SEAL_PLACEHOLDER,
	})
}

const AFFIANT_FIELDS = ["fullName", "idType", "idNumber", "issuedOn", "issuedPlace"] as const
type AffiantField = (typeof AFFIANT_FIELDS)[number]

export function affiantRows(input: NotarialRenderInput): RevisionAffiant[] {
	return input.affiants.map((affiant, index) => ({
		index,
		fullName: affiant.fullName,
		idType: affiant.competentEvidence.idType,
		idNumber: affiant.competentEvidence.idNumber,
		issuedOn: affiant.competentEvidence.issuedOn,
		issuedPlace: affiant.competentEvidence.issuedPlace,
	}))
}

/**
 * Apply the Super Admin's corrections to existing affiant rows only (the count is fixed, Q2).
 * Every other field of the render input is left exactly as it was. The result is validated with
 * `NotarialRenderInputSchema`, so an empty name is refused.
 */
export function applyAffiantOverrides(
	input: NotarialRenderInput,
	overrides: RevisionOverrides["affiants"]
): NotarialRenderInput {
	if (overrides.length === 0) return input
	const affiants = input.affiants.map(affiant => ({
		...affiant,
		competentEvidence: { ...affiant.competentEvidence },
	}))
	for (const override of overrides) {
		const target = affiants[override.index]
		if (!target) throw new RangeError(`Signer row ${override.index + 1} does not exist.`)
		if (override.fullName !== undefined) target.fullName = override.fullName
		if (override.idType !== undefined) target.competentEvidence.idType = override.idType
		if (override.idNumber !== undefined) target.competentEvidence.idNumber = override.idNumber
		if (override.issuedOn !== undefined) target.competentEvidence.issuedOn = override.issuedOn
		if (override.issuedPlace !== undefined)
			target.competentEvidence.issuedPlace = override.issuedPlace
	}
	return NotarialRenderInputSchema.parse({ ...input, affiants })
}

export type SnapshotState = {
	input: NotarialRenderInput
	sealCards: Record<string, SealCardPosition>
	textOverlays: RevisionTextOverlay[]
	fieldTextRendered: boolean
}

/**
 * What changed between the base version and the draft. Stable for equal inputs (sorted pages,
 * affiant rows in order, fields in a fixed order) so its canonical JSON can be hashed.
 */
export function computeRevisionDiff(input: {
	base: SnapshotState
	overrides: RevisionOverrides
	system?: RevisionDiff["system"]
	/** T-015b certificate rows (`computeCertificateDiff`), omitted from the diff when empty. */
	certificate?: RevisionDiff["certificate"]
}): RevisionDiff {
	const { base, overrides } = input
	const before = affiantRows(base.input)
	const after = affiantRows(applyAffiantOverridesLoose(base.input, overrides.affiants))
	const affiants: RevisionDiff["affiants"] = []
	for (const row of before) {
		const next = after[row.index]!
		for (const field of AFFIANT_FIELDS) {
			if (row[field] !== next[field]) {
				affiants.push({ index: row.index, field, before: row[field], after: next[field] })
			}
		}
	}

	const pages = new Set([...Object.keys(base.sealCards), ...Object.keys(overrides.sealCards)])
	const sealCards: RevisionDiff["sealCards"] = [...pages]
		.map(Number)
		.sort((a, b) => a - b)
		.flatMap(page => {
			const was = base.sealCards[String(page)] ?? null
			const now = overrides.sealCards[String(page)] ?? null
			if (samePosition(was, now)) return []
			return [{ page, before: roundPosition(was), after: roundPosition(now) }]
		})

	const baseById = new Map(base.textOverlays.map(overlay => [overlay.id, overlay]))
	const nextById = new Map(overrides.textOverlays.map(overlay => [overlay.id, overlay]))
	let added = 0
	let changed = 0
	const items: NonNullable<RevisionDiff["textOverlays"]["items"]> = []
	for (const [id, overlay] of nextById) {
		const was = baseById.get(id)
		if (!was) {
			added += 1
			items.push({ id, change: "added", before: null, after: overlayState(overlay) })
		} else if (!sameOverlay(was, overlay)) {
			changed += 1
			items.push({ id, change: "changed", before: overlayState(was), after: overlayState(overlay) })
		}
	}
	let removed = 0
	for (const [id, was] of baseById) {
		if (nextById.has(id)) continue
		removed += 1
		items.push({ id, change: "removed", before: overlayState(was), after: null })
	}
	items.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

	const system = [...(input.system ?? [])]
	if (overrides.includeTextFields && !base.fieldTextRendered) {
		system.push({ field: "includeTextFields", before: "false", after: "true" })
	}
	return {
		affiants,
		sealCards,
		textOverlays: { added, removed, changed, items },
		...(input.certificate?.length ? { certificate: input.certificate } : {}),
		system,
	}
}

/** The overlay as shown in the diff: rounded box, exact text and size. */
function overlayState(overlay: RevisionTextOverlay) {
	const round = (value: number) => Math.round(value * 100) / 100
	return {
		page: overlay.page,
		x: round(overlay.x),
		y: round(overlay.y),
		width: round(overlay.width),
		height: round(overlay.height),
		text: overlay.text,
		fontSize: overlay.fontSize,
	}
}

/** Same as `applyAffiantOverrides` without the schema check (the diff shows what was typed). */
function applyAffiantOverridesLoose(
	input: NotarialRenderInput,
	overrides: RevisionOverrides["affiants"]
): NotarialRenderInput {
	const affiants = input.affiants.map(affiant => ({
		...affiant,
		competentEvidence: { ...affiant.competentEvidence },
	}))
	for (const override of overrides) {
		const target = affiants[override.index]
		if (!target) continue
		const set = (field: AffiantField, value: string | undefined) => {
			if (value === undefined) return
			if (field === "fullName") target.fullName = value
			else target.competentEvidence[field] = value
		}
		for (const field of AFFIANT_FIELDS) set(field, override[field])
	}
	return { ...input, affiants }
}

export function revisionDiffIsEmpty(diff: RevisionDiff): boolean {
	return (
		diff.affiants.length === 0 &&
		diff.sealCards.length === 0 &&
		diff.textOverlays.added + diff.textOverlays.removed + diff.textOverlays.changed === 0 &&
		(diff.certificate?.length ?? 0) === 0 &&
		!diff.system.some(entry => entry.field === "includeTextFields")
	)
}

/** SHA-256 hex of the canonical diff JSON; the web computes the same (`diff-hash.ts`). */
export function revisionDiffHash(diff: RevisionDiff): string {
	return createHash("sha256").update(canonicalRevisionDiffJson(diff), "utf8").digest("hex")
}

function roundPosition(position: SealCardPosition | null): SealCardPosition | null {
	if (!position) return null
	return { x: Math.round(position.x * 100) / 100, y: Math.round(position.y * 100) / 100 }
}

function samePosition(a: SealCardPosition | null, b: SealCardPosition | null): boolean {
	if (!a || !b) return a === b
	return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01
}

function sameOverlay(a: RevisionTextOverlay, b: RevisionTextOverlay): boolean {
	return (
		a.page === b.page &&
		a.text === b.text &&
		a.fontSize === b.fontSize &&
		Math.abs(a.x - b.x) < 0.01 &&
		Math.abs(a.y - b.y) < 0.01 &&
		Math.abs(a.width - b.width) < 0.01 &&
		Math.abs(a.height - b.height) < 0.01
	)
}

export type RenderSnapshotRecord = {
	accessId: string
	primaryQuicksignProjectId: string
	source: "seal" | "backfill" | "revision"
	input: NotarialRenderInput
	layoutVersion: number
	fieldTextRendered: boolean
	sealCards?: Record<string, SealCardPosition>
	textOverlays?: RevisionTextOverlay[]
}

/** Row values for `qsign_render_snapshots`. */
export function renderSnapshotValues(record: RenderSnapshotRecord) {
	return {
		accessId: record.accessId,
		primaryQuicksignProjectId: record.primaryQuicksignProjectId,
		source: record.source,
		renderInput: serializeRenderInput(record.input) as unknown as Record<string, unknown>,
		layoutVersion: record.layoutVersion,
		signerCount: record.input.affiants.length,
		notarizedAt: record.input.notarizedAt,
		fieldTextRendered: record.fieldTextRendered,
		sealCards: record.sealCards ?? {},
		textOverlays: record.textOverlays ?? [],
	}
}
