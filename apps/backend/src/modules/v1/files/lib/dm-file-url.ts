/**
 * QChat attachment URLs (T-008 reviewer MED). The web client sends
 * `${NEXT_PUBLIC_API_BASE_URL}/v1/files/<id>` (upload-dm-attachment.ts `dmFileUrlFromObjectId`,
 * for both a fresh upload and a shared document), and may add `?variant=…`. The file id is the
 * path segment right after `/v1/files/`, and nothing may follow it in the path.
 */
const DM_FILE_PATH = /\/v1\/files\/([^/?#]+)\/?$/

/** The file id a QChat attachment URL points at, or null when the URL isn't one. */
export function dmFileUrlObjectId(fileUrl: string | null | undefined): string | null {
	if (!fileUrl) return null
	let pathname: string
	try {
		pathname = new URL(fileUrl).pathname
	} catch {
		pathname = fileUrl.split(/[?#]/)[0]!
	}
	const match = pathname.match(DM_FILE_PATH)
	if (!match?.[1]) return null
	try {
		const id = decodeURIComponent(match[1]).trim()
		return id.length > 0 ? id : null
	} catch {
		return null
	}
}

/** Escapes every regex metacharacter, so an id only ever matches itself. */
export function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * A Postgres `~` pattern matching a `dm_messages.file_url` whose `/v1/files/` segment is exactly
 * this id (followed by the end, a `/`, a query or a fragment). Never a loose LIKE: `abc` must not
 * match `/v1/files/abcd`, and `%`/`_` in an id are literal.
 */
export function dmFileUrlSqlPattern(fileId: string): string {
	return `/v1/files/${escapeRegExp(encodeURIComponent(fileId))}(/?([?#].*)?)$`
}
