import type { CertificateFieldBox, LandBlankKey } from "@repo/notarial-pdf"

/**
 * Contract Affecting Land: the fields placed for the ENP when the editor opens.
 *
 * The four text fields go on the certificate's printed blanks (the pages and
 * parcels, words on the line and the figure inside the parentheses) for the ENP
 * to fill, and one rotated signature field per principal and per witness goes in
 * the wide, empty left margin, principals first, then witnesses, in roster order
 * within each. The ENP gets none. They are ordinary fields: the ENP may move,
 * resize or delete them like any other. Nothing is printed for them.
 *
 * Each one is placed once. The audit row written with it carries its
 * {@link LAND_AUTO_PLACED_METADATA_KEY}, and a key already recorded is never
 * placed again, so reopening the editor neither duplicates a field nor brings
 * back one the ENP removed, and a field the ENP moved or resized is never
 * touched. A principal or witness added later gets their own margin field on the
 * next open.
 */
export const LAND_AUTO_PLACED_METADATA_KEY = "autoPlaced"

export const LAND_BLANK_LABELS: Record<LandBlankKey, string> = {
	pages_text: "Number of pages (in words)",
	pages_number: "Number of pages (figure)",
	parcels_text: "Number of parcels (in words)",
	parcels_number: "Number of parcels (figure)",
}

export const LAND_MARGIN_SIGNATURE_LABEL = "Left-margin signature"

/** Who a placed field belongs to: one of the two ids is set, as the table's check requires. */
export type LandFieldOwner = { quicksignSignerId: string | null; signerUserId: string | null }

/** A party who takes a margin signature: a principal or a witness, never the ENP. */
export type LandMarginSigner = LandFieldOwner & { role: "principal" | "witness" }

export type LandAutoField = LandFieldOwner & {
	/** Recorded on the audit row; never placed twice. */
	key: string
	role: "notary" | "principal" | "witness"
	type: "text" | "signature"
	page: number
	x: number
	y: number
	width: number
	height: number
	rotation: 0 | 270
	label: string
}

export function landBlankPlacementKey(blank: LandBlankKey): string {
	return `land:${blank}`
}

/** Keyed by the party's signer reference (QuickSign signer id or meeting user id). */
export function landMarginPlacementKey(owner: LandFieldOwner): string {
	return `land:margin:${owner.quicksignSignerId ?? owner.signerUserId ?? ""}`
}

/**
 * The fields still to place. `marginSigners` are principals first, then witnesses,
 * each in roster order, each with the margin box at the same index; `placed` holds
 * every key already recorded.
 */
export function planLandCertificateFields(input: {
	page: number
	blanks: ReadonlyArray<{ key: LandBlankKey } & CertificateFieldBox>
	notary: LandFieldOwner | null
	marginSigners: readonly LandMarginSigner[]
	marginBoxes: readonly CertificateFieldBox[]
	placed: ReadonlySet<string>
}): LandAutoField[] {
	const planned: LandAutoField[] = []
	if (input.notary) {
		for (const blank of input.blanks) {
			const key = landBlankPlacementKey(blank.key)
			if (input.placed.has(key)) continue
			planned.push({
				key,
				...input.notary,
				role: "notary",
				type: "text",
				page: input.page,
				x: blank.x,
				y: blank.y,
				width: blank.width,
				height: blank.height,
				rotation: 0,
				label: LAND_BLANK_LABELS[blank.key],
			})
		}
	}
	input.marginSigners.forEach((signer, index) => {
		const box = input.marginBoxes[index]
		const key = landMarginPlacementKey(signer)
		if (!box || input.placed.has(key)) return
		planned.push({
			key,
			...signer,
			role: signer.role,
			type: "signature",
			page: input.page,
			x: box.x,
			y: box.y,
			width: box.width,
			height: box.height,
			rotation: box.rotation,
			label: LAND_MARGIN_SIGNATURE_LABEL,
		})
	})
	return planned
}
