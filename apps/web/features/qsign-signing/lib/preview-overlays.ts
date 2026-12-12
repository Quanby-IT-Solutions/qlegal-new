import {
	fieldTypeLabel,
	numberRepeatedLabels,
	signerFieldLabel,
	type DocumentField,
	type FieldOverlay,
	type Recipient,
	type SigningUiField,
} from "@repo/signing-ui"

/** Nothing more is drawn for a field that has no ink to show in a signed-appearance preview. */
const PREVIEW_PENDING_NOTE = "Awaiting signature"

/**
 * A handwritten-looking sample at a typical saved-signature aspect (~2.86:1, 400×140).
 * Used only in the plotting preview so the ENP can judge position and whether the mark
 * would overflow the box. It is never saved onto the document.
 */
export const PLOT_PREVIEW_SAMPLE_SIGNATURE = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="140" viewBox="0 0 400 140" fill="none">\n  <path d="M24 92 C36 40 70 32 86 68 C92 84 78 102 62 94 C90 70 130 58 158 78 C172 88 168 108 148 102 C180 86 220 62 252 80 C268 90 266 108 246 104 C280 88 330 70 372 86 M48 108 C120 118 220 116 360 98 M300 52 C320 44 348 48 366 40" stroke="#111111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>\n</svg>'
)}`

/** A shorter two-letter sample (~1.67:1, 200×120) for initials fields. */
export const PLOT_PREVIEW_SAMPLE_INITIALS = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120" fill="none">\n  <path d="M24 96 C28 36 70 28 88 58 C70 52 40 70 36 96 M78 40 C90 70 84 110 76 112 M112 96 C118 40 160 30 176 62 C164 54 132 72 128 98 M168 40 C176 70 172 110 164 112" stroke="#111111" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>\n</svg>'
)}`

export function plotPreviewSampleForType(type: string): string | undefined {
	if (type === "SIGNATURE") return PLOT_PREVIEW_SAMPLE_SIGNATURE
	if (type === "INITIAL") return PLOT_PREVIEW_SAMPLE_INITIALS
	return undefined
}

/**
 * The plotted fields as the ENP's read-only preview draws them: every box in its signer's
 * palette colour (the colour the editor used), labelled with whose it is and what it is.
 * Signature and initials fields include a sample mark, fitted the same way real ink is
 * drawn, so the ENP can check position and overflow. No handles, nothing selectable.
 * `fields` is the editor's working copy, so a field that was just placed or moved shows
 * where it will sit. Every signer's signature fields get a sample — principals and the ENP
 * alike — because they will all be signed later.
 */
export function placementPreviewOverlays(
	fields: readonly DocumentField[],
	recipients: readonly Recipient[]
): FieldOverlay[] {
	const byId = new Map(recipients.map(recipient => [recipient.id, recipient]))
	const labels = numberRepeatedLabels(
		fields.map(field =>
			signerFieldLabel({
				type: field.type,
				signerName: byId.get(field.recipientId)?.name,
				purpose: field.purpose ?? null,
				fallbackLabel: field.label,
			})
		)
	)
	return fields.map((field, index) => ({
		id: field.id,
		type: field.type,
		label: labels[index] ?? fieldTypeLabel(field.type),
		position: {
			x: field.position.x,
			y: field.position.y,
			pageNumber: field.position.pageNumber,
		},
		size: { width: field.size.width, height: field.size.height },
		signed: false,
		previewValue: plotPreviewSampleForType(field.type),
		rotation: field.rotation,
		interactive: false,
		color: byId.get(field.recipientId)?.color,
	}))
}

/** Who is in the plotted document, with their colour, for the preview's key. */
export function placementPreviewLegend(
	fields: readonly DocumentField[],
	recipients: readonly Recipient[]
): { label: string; color: string }[] {
	const used = new Set(fields.map(field => field.recipientId))
	return recipients
		.filter(recipient => used.has(recipient.id))
		.map(recipient => ({
			label: recipient.isNotary ? `${recipient.name} (ENP)` : recipient.name,
			color: recipient.color,
		}))
}

function signedAppearanceOverlay(field: SigningUiField): FieldOverlay {
	// Ink shows the way the sealed document draws it. A field without ink to show (not signed
	// yet, or signed but the other party's ink is not shared until they finish) stays a gray
	// placeholder so the reader sees where it will land.
	const hasInk = field.signed && Boolean(field.signatureValue)
	return {
		id: field.id,
		type: field.type,
		label: hasInk ? field.label : `${field.label} · ${PREVIEW_PENDING_NOTE}`,
		position: { x: field.x, y: field.y, pageNumber: field.pageNumber },
		size: { width: field.width, height: field.height },
		signed: hasInk,
		signatureValue: field.signatureValue,
		rotation: field.rotation,
		interactive: false,
		inkOnly: true,
		muted: !hasInk,
	}
}

/**
 * The document as it will look once signed, for a signer's read-only preview.
 *
 * `own` is this signer's fields (including marks applied in this sitting, saved but not yet
 * completed); `peers` is every other party's field as the server shares it. A principal sees
 * their own ink plus any ink already shared with them; the ENP sees the principals' completed
 * signatures and their own just-applied ones.
 */
export function signedAppearanceOverlays(
	own: readonly SigningUiField[],
	peers: readonly SigningUiField[]
): FieldOverlay[] {
	return [...own, ...peers].map(signedAppearanceOverlay)
}
