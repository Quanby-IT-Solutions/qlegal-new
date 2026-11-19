/**
 * A diagnostic string safe to write to a server log or a seal audit row.
 *
 * Error text from PDF and CMS libraries can quote document bytes, and a
 * keystore failure can echo a passphrase or a PEM block. Those never belong
 * in CloudWatch or in `padesNotes`. The shape of the failure stays.
 */
const SECRET_ASSIGNMENT =
	/\b(password|passphrase|secret|token|authorization|cookie|kek|private[_-]?key)\b\s*[:=]\s*(?:"[^"]*"|'[^']*'|\S+)/gi

/** Three base64url segments. Long enough that `1.2.3` is not a token. */
const JWT = /\b[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g

/** 09XXXXXXXXX and +639XXXXXXXXX, with spaces or dashes between digits. */
const PH_MOBILE = /(?:\+63[\s-]*|0)9(?:[\s-]*\d){9}\b/g

export function redactDiagnostic(value: string): string {
	const redacted = value
		.replace(/-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/g, "[redacted key]")
		.replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
		.replace(JWT, "[redacted jwt]")
		.replace(SECRET_ASSIGNMENT, "$1=[redacted]")
		.replace(/\b[A-Za-z0-9+/]{40,}={0,2}\b/g, "[redacted]")
		.replace(/\b[0-9a-fA-F]{64,}\b/g, "[redacted]")
		.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
		.replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[redacted id]")
		.replace(/\b\d{3}-\d{3}-\d{3}(?:-\d{1,4})?\b/g, "[redacted id]")
		.replace(PH_MOBILE, "[redacted phone]")
		.replace(/[\u0000-\u001f\u007f]+/g, " ")
		.replace(/\s+/g, " ")
		.trim()
	return redacted.length > 300 ? `${redacted.slice(0, 297)}...` : redacted
}

/**
 * Whether this error's message may be written after {@link redactDiagnostic}.
 *
 * Document text and names are not recognizable by a pattern. A message is
 * logged only when the error is one of ours, or its stack is inside the
 * signing, timestamp, long-term-validation, or encrypted-key modules, or a
 * known library class those modules raise. Anything else contributes only
 * its class name.
 */
const ALLOWED_ERROR_NAMES = new Set([
	"TimestampError",
	"CertificateError",
	"EncryptedKeyError",
	"PdfSanitizeError",
])

const ALLOWED_STACK =
	/(?:^|[/\\])(?:timestamp|ltv|encrypted-signing-key|sign-pades|dss|document-timestamp|embed-timestamp|signing-key|parse-p12)\.[cm]?[jt]s(?::\d+|$)/

export function diagnosticMessageAllowed(error: Error): boolean {
	if (ALLOWED_ERROR_NAMES.has(error.name)) return true
	return ALLOWED_STACK.test(error.stack ?? "")
}
