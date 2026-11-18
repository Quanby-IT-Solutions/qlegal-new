/**
 * A diagnostic string safe to write to a server log or a seal audit row.
 *
 * Error text from PDF and CMS libraries can quote document bytes, and a
 * keystore failure can echo a passphrase or a PEM block. Those never belong
 * in CloudWatch or in `padesNotes`. The shape of the failure stays.
 */
export function redactDiagnostic(value: string): string {
	const redacted = value
		.replace(/-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/g, "[redacted key]")
		.replace(
			/\b(password|passphrase|secret|token|authorization|cookie|kek|private[_-]?key)\b\s*[:=]\s*\S+/gi,
			"$1=[redacted]"
		)
		.replace(/\b[A-Za-z0-9+/]{80,}={0,2}\b/g, "[redacted]")
		.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
		.replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[redacted id]")
		.replace(/\b\d{3}-\d{3}-\d{3}(?:-\d{1,4})?\b/g, "[redacted id]")
		.replace(/[\u0000-\u001f\u007f]+/g, " ")
		.replace(/\s+/g, " ")
		.trim()
	return redacted.length > 300 ? `${redacted.slice(0, 297)}...` : redacted
}
