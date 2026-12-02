import type { DocumentField } from "@repo/signing-ui"

/**
 * Contract Affecting Land: the certificate prints its pages and parcels blanks
 * empty, and the ENP plots a text field for themselves over each one on the
 * certificate page. Counts those fields in the working set.
 */
export function certificateTextFieldsPlotted(
	fields: readonly DocumentField[],
	notaryRecipientIds: ReadonlySet<string>,
	contentPageCount: number
): number {
	return fields.filter(
		field =>
			field.type === "TEXT" &&
			!field.purpose &&
			notaryRecipientIds.has(field.recipientId) &&
			field.position.pageNumber > contentPageCount
	).length
}

/** Shown beside the plotting tools while the certificate's blanks still need their text fields. */
export function certificateTextFieldsReminder(required: number, plotted: number): string | null {
	if (required < 1 || plotted >= required) return null
	return `Plot ${required} text fields for the ENP on the notarial certificate, one on each blank (the number of pages and of parcels). The ENP fills them in before completing; the act is not sealed while one is empty.`
}
