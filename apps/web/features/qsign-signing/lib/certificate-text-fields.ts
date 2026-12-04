import type { DocumentField } from "@repo/signing-ui"

/**
 * Contract Affecting Land: the certificate prints its pages and parcels blanks
 * empty, "______ (__)", and the ENP has a text field over the line and over the
 * parentheses of each, four in all, on the certificate page (placed for them
 * when the editor opens). Counts those fields in the working set.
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
	return `The notarial certificate needs ${required} text fields for the ENP: one on each line and one inside each pair of parentheses (the pages and the parcels). They are placed for you when the editor opens; put back any that were removed. The ENP fills them in, the number without parentheses, before completing; the act is not sealed while one is empty.`
}
