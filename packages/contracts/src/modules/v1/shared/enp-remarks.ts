/** ENP's Remarks when a notarized act has no explicit note. */
export const ENP_REMARKS_COMPLETED = "Completed"

/** Placeholders the book prints when the remarks cell has no text. */
const BLANK_ENP_REMARKS = new Set(["", "-", "—", "–"])

/**
 * ENP's Remarks for one Electronic Notarial Book row.
 * A notarized or completed act with no explicit remark shows "Completed".
 * Any other remark is returned unchanged, including blank placeholders for other statuses.
 */
export function enpRemarksForNotarialBook(input: {
	/** Book status, such as notarized, completed, void, cancelled, or not completed. */
	status: string | null | undefined
	/** Remark already chosen for the row. Blank placeholders count as no remark. */
	remark?: string | null
	/** Shown when a non-notarized row has no remark. */
	empty?: string
}): string {
	const remark = input.remark?.trim() ?? ""
	if (!BLANK_ENP_REMARKS.has(remark)) return remark
	const status = input.status?.trim().toLowerCase() ?? ""
	if (status === "notarized" || status === "completed") return ENP_REMARKS_COMPLETED
	if (remark) return remark
	return input.empty ?? "—"
}
