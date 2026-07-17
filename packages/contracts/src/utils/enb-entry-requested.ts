/** Human-readable ENB entry label for compliance forms (e.g. `Book 6 / Entry 103`). */

export function formatEnbEntryRequested(input: {
	bookNo?: string | null
	entryNumber?: string | null
}): string {
	const book = input.bookNo?.trim()
	const entry = input.entryNumber?.trim()
	if (book && entry) return `Book ${book} / Entry ${entry}`
	if (book) return `Book ${book}`
	if (entry) return `Entry ${entry}`
	return ""
}
