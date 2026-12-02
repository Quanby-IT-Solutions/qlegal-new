import { EncryptedKeyError } from "./encrypted-signing-key.js"
import { PdfSanitizeError } from "./pdf-sanitize.js"
import { TimestampError } from "./timestamp.js"
import { CertificateError } from "./types.js"

/**
 * A diagnostic string safe to write to a server log or a seal audit row.
 *
 * Error text from PDF and CMS libraries can quote document bytes, and a
 * keystore failure can echo a passphrase or a PEM block. Those never belong
 * in CloudWatch or in `padesNotes`. The shape of the failure stays.
 *
 * A JSON key may be quoted (`{"password":"x y"}`). The optional quote after
 * the name is what lets that form match, and a quoted value keeps escaped
 * quotes (`"a\"b c d"`) inside the redaction. A base64url KEK uses `-` and
 * `_`, and its `=` padding has to be consumed with the run or the padding
 * stays in the log. A path with `/` separators is not a secret.
 */
/**
 * A key is any identifier that contains one of these words, so `DB_PASSWORD`,
 * `dbPassword`, and `SIGNING_CA_KEY_PASSPHRASE` match as well as `password`.
 * The prefix and suffix are bounded so a long repeat cannot backtrack.
 */
const SECRET_KEY =
	"[A-Za-z0-9_.-]{0,64}(?:passphrase|password|api[_-]?key|authorization|secret|token|cookie|kek)[A-Za-z0-9_.-]{0,64}"
/** A quoted value runs to its closer, or to the end of the input when the closer is missing. */
const QUOTED_VALUE = "\"(?:[^\"\\\\]|\\\\.)*(?:\"|$)|'(?:[^'\\\\]|\\\\.)*(?:'|$)"
const SECRET_ASSIGNMENT = new RegExp(
	`\\b(${SECRET_KEY})\\b["']?\\s*[:=]\\s*(?:${QUOTED_VALUE}|[^\\r\\n]*)`,
	"gi"
)
const URL_USERINFO = /\b([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^@\s/]+)@/gi

/** Three base64url segments. Long enough that `1.2.3` is not a token. */
const JWT = /\b[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g

/**
 * 40 or more base64 or base64url characters, plus up to two `=` of padding.
 * The lookarounds keep the padding inside the match. A trailing word
 * boundary would stop before `=`, and the padding would leak.
 */
const BASE64_RUN = /(?<![A-Za-z0-9+/_-])[A-Za-z0-9+/_-]{40,}={0,2}(?![A-Za-z0-9+/_=])/g

/** Unlabeled hex. A labeled SHA-1 or SHA-256 digest is parked before this runs. */
const HEX_RUN = /(?<![0-9a-fA-F])[0-9a-fA-F]{64,}(?![0-9a-fA-F])/g

/**
 * 09XXXXXXXXX, 639XXXXXXXXX, and +639XXXXXXXXX, including `(0917) 123-4567`
 * and `+63(917) 123-4567`. Spaces and dashes may separate the digits.
 */
const PH_MOBILE =
	/(?:\(\s*0?9\d{2}\s*\)[\s-]*\d{3}[\s-]*\d{4}|\+63[\s-]*\(?\s*9\d{2}\s*\)?(?:[\s-]*\d){7}|\b63[\s-]*9(?:[\s-]*\d){9}\b|\b09(?:[\s-]*\d){9}\b)/g

/**
 * A SHA-1 (40 hex) or SHA-256 (64 hex) digest stays only when the label is
 * one of these. Any other run of that length is redacted.
 */
const LABELED_DIGEST = /\b(sha-?1|sha-?256|digest)\b(\s*[:=]?\s*)([0-9a-fA-F]+)\b/gi

const DIGEST_TOKEN = /«digest(\d+)»/g

/** Long diagnostic text is cut before matching so a repeated key cannot force backtracking. */
const MAX_DIAGNOSTIC_CHARS = 4096

export function redactDiagnostic(value: string): string {
	const clipped = value.length > MAX_DIAGNOSTIC_CHARS ? value.slice(0, MAX_DIAGNOSTIC_CHARS) : value
	const digests: string[] = []
	const parked = clipped.replace(
		LABELED_DIGEST,
		(match, label: string, _sep: string, hex: string) => {
			if (!labeledDigestKept(label, hex)) return match
			const token = `«digest${digests.length}»`
			digests.push(match)
			return token
		}
	)
	const prepared = parked
		.replace(/-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/g, "[redacted key]")
		.replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
		.replace(URL_USERINFO, "$1$2:[REDACTED]@")
		.replace(JWT, "[redacted jwt]")
		.replace(SECRET_ASSIGNMENT, "$1=[redacted]")
	const redacted = prepared
		.replace(BASE64_RUN, (match, offset: number) =>
			isRealPath(match, prepared, offset) ? match : "[redacted]"
		)
		.replace(HEX_RUN, "[redacted]")
		.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
		.replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[redacted id]")
		.replace(/\b\d{3}-\d{3}-\d{3}(?:-\d{3,4})?\b/g, "[redacted id]")
		.replace(PH_MOBILE, "[redacted phone]")
		.replace(/\b\d{12}\b/g, "[redacted id]")
		.replace(/[\u0000-\u001f\u007f]+/g, " ")
		.replace(/\s+/g, " ")
		.trim()
	const restored = redacted.replace(
		DIGEST_TOKEN,
		(_token, index: string) => digests[Number(index)] ?? ""
	)
	return restored.length > 300 ? `${restored.slice(0, 297)}...` : restored
}

const KNOWN_PATH_PREFIX =
	/^(?:\/(?:workspace|app|usr|home|tmp|var|opt)(?:\/|$)|node_modules(?:\/|$)|file:\/\/|\.\.\/|\.\/)/
const PATH_SEGMENT = /^[A-Za-z0-9._-]+$/
const BASE64_SEGMENT = /^[A-Za-z0-9+/_=-]+$/

/**
 * Keep a base64-shaped run only when it is a real path.
 *
 * A slash is a base64 character, so a secret that happens to contain one is
 * not a path. A run is exempt when it starts at a known directory prefix
 * (`/home`, `/usr`, `node_modules`, `file://`, `./`, `../`) or when it has
 * two or more short path segments and at least one of those looks like a
 * name (a dot or a dash). A segment of 40 or more base64 or base64url
 * characters is never exempt, and neither is a bare `//` or a webhook token.
 */
function isRealPath(run: string, source: string, index: number): boolean {
	if (!run.includes("/")) return false
	const segments = run.split("/").filter(segment => segment.length > 0)
	if (segments.some(segment => segment.length >= 40 && BASE64_SEGMENT.test(segment))) return false
	if (KNOWN_PATH_PREFIX.test(run) || relativePathBefore(source, index)) return true
	if (segments.length < 2) return false
	if (!segments.every(segment => segment.length < 40 && PATH_SEGMENT.test(segment))) return false
	return segments.some(segment => segment.includes(".") || segment.includes("-"))
}

function relativePathBefore(source: string, index: number): boolean {
	const before = source.slice(Math.max(0, index - 4), index)
	return /(?:^|[\s"'`(])\.\.?$/.test(before) || /(?:^|[\s"'`(])\.\.?\//.test(before)
}

function labeledDigestKept(label: string, hex: string): boolean {
	const kind = label.toLowerCase().replace("-", "")
	if (kind === "sha1") return hex.length === 40
	if (kind === "sha256") return hex.length === 64
	return kind === "digest" && (hex.length === 40 || hex.length === 64)
}

/**
 * Text from an error that may be written to a log or to `padesNotes`.
 *
 * An allowlisted error contributes its redacted message. Anything else
 * contributes only its class name. Document text is not recognizable by a
 * pattern, so a foreign message is omitted even after redaction.
 */
export function diagnosticText(error: unknown): string {
	if (!(error instanceof Error)) return "unknown error"
	if (!diagnosticMessageAllowed(error)) return error.name
	return redactDiagnostic(error.message) || error.name
}

/**
 * Whether this error's message may be written after {@link redactDiagnostic}.
 *
 * The check is `instanceof` on our own classes. A copied `name` does not
 * count. Otherwise only the top stack frame is considered, and it has to be
 * this package's source or its built `dist/` under `packages/signing/`.
 * Anything under `node_modules/` is rejected, including a copy of this
 * package installed there. A caller frame above a pdf-lib frame does not
 * count either.
 */
const SIGNING_FRAME = /(?:^|\/)packages\/signing\/(?:src|dist)\//

export function diagnosticMessageAllowed(error: Error): boolean {
	if (
		error instanceof TimestampError ||
		error instanceof CertificateError ||
		error instanceof EncryptedKeyError ||
		error instanceof PdfSanitizeError
	) {
		return true
	}
	const frame = topStackFrame(error.stack)
	if (frame === null || frame.includes("node_modules/") || !SIGNING_FRAME.test(frame)) return false
	// A test file lives under src/ too. It is not a signing module.
	return !/\.(?:spec|test)\.[cm]?[jt]s(?:[?:]|$)/.test(frame)
}

function topStackFrame(stack: string | undefined): string | null {
	if (!stack) return null
	for (const line of stack.split("\n")) {
		const trimmed = line.trim().replaceAll("\\", "/")
		if (trimmed.startsWith("at ")) return trimmed
	}
	return null
}
