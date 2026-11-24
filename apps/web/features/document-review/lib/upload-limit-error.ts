/**
 * True only for local upload-size errors (total cap / per-file cap), so the
 * "Choose 50 MB" helper is never appended to server or firm-pairing errors
 * (e.g. "…limited to the firm's notaries…" also contains "limit").
 */
export function isUploadSizeLimitError(message: string): boolean {
	return (
		/would exceed the .+ total limit/i.test(message) ||
		/total upload size cannot exceed/i.test(message) ||
		/MB or smaller/i.test(message) ||
		/larger than \d+\s?MB/i.test(message)
	)
}
