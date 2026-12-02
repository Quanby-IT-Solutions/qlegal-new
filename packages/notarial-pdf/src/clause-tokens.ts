import { countWord } from "@repo/qsign-contracts/jurat-layout"

/**
 * QLegal host patch (T-015b): tokens a corrected copy's custom clause wording may carry.
 *
 * The host substitutes `{{date}}` from the locked notarization date before it renders, so the
 * wording can never change the date. `{{pages}}` is only known once the corrected file is
 * merged, so the renderer fills it from the clause facts it already prints with
 * (`totalPages`, certificate included), in the same "two (2)" spelling as the template.
 */
export const CLAUSE_TOKEN_DATE = "{{date}}"
export const CLAUSE_TOKEN_PAGES = "{{pages}}"

/** "two (2)", the page-count spelling of the acknowledgment template. */
export function clausePageCountText(pages: number): string {
	return `${countWord(pages)} (${pages})`
}

/** Replace the clause tokens that have a value; unknown text is left exactly as written. */
export function substituteClauseTokens(
	text: string,
	values: { date?: string; totalPages?: number }
): string {
	let out = text
	if (values.date !== undefined) out = out.split(CLAUSE_TOKEN_DATE).join(values.date)
	if (values.totalPages !== undefined) {
		out = out.split(CLAUSE_TOKEN_PAGES).join(clausePageCountText(values.totalPages))
	}
	return out
}
