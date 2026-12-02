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
 * The plotted fields as the ENP's read-only preview draws them: every box in its signer's
 * palette colour (the colour the editor used), labelled with whose it is and what it is.
 * No handles, nothing selectable. `fields` is the editor's working copy, so a field that was
 * just placed or moved shows where it will sit.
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
