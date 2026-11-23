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
const LABELED_DIGEST = /\b(sha-?1|sha-?256|digest)\b(\s*(?:[:=]\s*)?)([0-9a-fA-F]+)\b/gi

const DIGEST_TOKEN = /«digest(\d+)»/g
const PEM_BLOCK = /-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/g
const BEARER_TOKEN = /\bBearer\s+\S+/gi
const EMAIL_ADDRESS = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const SSN_LIKE = /\b\d{3}-\d{2}-\d{4}\b/g
const TIN_LIKE = /\b\d{3}-\d{3}-\d{3}(?:-\d{3,4})?\b/g
const TWELVE_DIGITS = /\b\d{12}\b/g
const CONTROL_CHARS = /[\u0000-\u001f\u007f]+/g
const WHITESPACE_RUN = /\s+/g

/** Long diagnostic text is cut before matching so a repeated key cannot force backtracking. */
export const REDACT_DIAGNOSTIC_MAX_CHARS = 4096

/**
 * Every regular expression `redactDiagnostic` applies, in order.
 * The quantifier spec reads this list, so a new stage has to be added here.
 */
export const REDACT_DIAGNOSTIC_STAGES: readonly RegExp[] = [
	LABELED_DIGEST,
	PEM_BLOCK,
	BEARER_TOKEN,
	URL_USERINFO,
	JWT,
	SECRET_ASSIGNMENT,
	BASE64_RUN,
	HEX_RUN,
	EMAIL_ADDRESS,
	SSN_LIKE,
	TIN_LIKE,
	PH_MOBILE,
	TWELVE_DIGITS,
	CONTROL_CHARS,
	WHITESPACE_RUN,
	DIGEST_TOKEN,
]

const MAX_DIAGNOSTIC_CHARS = REDACT_DIAGNOSTIC_MAX_CHARS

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
		.replace(PEM_BLOCK, "[redacted key]")
		.replace(BEARER_TOKEN, "Bearer [redacted]")
		.replace(URL_USERINFO, "$1$2:[REDACTED]@")
		.replace(JWT, "[redacted jwt]")
		.replace(SECRET_ASSIGNMENT, "$1=[redacted]")
	const redacted = prepared
		.replace(BASE64_RUN, (match, offset: number) =>
			isRealPath(match, prepared, offset) ? match : "[redacted]"
		)
		.replace(HEX_RUN, "[redacted]")
		.replace(EMAIL_ADDRESS, "[redacted email]")
		.replace(SSN_LIKE, "[redacted id]")
		.replace(TIN_LIKE, "[redacted id]")
		.replace(PH_MOBILE, "[redacted phone]")
		.replace(TWELVE_DIGITS, "[redacted id]")
		.replace(CONTROL_CHARS, " ")
		.replace(WHITESPACE_RUN, " ")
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

type MatchSet =
	| { kind: "none" }
	| { kind: "any" }
	| { kind: "ws" }
	| { kind: "nonws" }
	| { kind: "digit" }
	| { kind: "nondigit" }
	| { kind: "word" }
	| { kind: "nonword" }
	| { kind: "class"; negated: boolean; chars: string }
	| { kind: "unknown" }

type Piece = {
	unbounded: boolean
	containsUnbounded: boolean
	match: MatchSet
	/** A `?` or `{0,n}` piece can disappear when checking adjacency. */
	optional: boolean
}

/**
 * Rejects a redact-stage pattern that can backtrack catastrophically.
 *
 * A quantified group whose body contains `*`, `+`, or `{n,}` is nested unbounded
 * repetition. Two unbounded quantifiers over classes that can match the same
 * character, with only overlapping literals between them (`.*x.*`, `\s*\s*`),
 * are overlapping. Bounded repeats such as `{0,64}` and `{40}` are allowed.
 * Returns a short reason, or null when the pattern is safe.
 */
export function redactStageQuantifierRisk(pattern: string): string | null {
	try {
		return analyzePattern(pattern)
	} catch (error) {
		return error instanceof Error ? error.message : "unreadable redact stage"
	}
}

function analyzePattern(pattern: string): string | null {
	const alternatives = parseAlternatives(pattern, { i: 0 }, pattern.length)
	for (const pieces of alternatives) {
		const risk = sequenceRisk(pieces)
		if (risk) return risk
	}
	return null
}

function parseAlternatives(source: string, cursor: { i: number }, end: number): Piece[][] {
	const alternatives: Piece[][] = [[]]
	while (cursor.i < end) {
		if (source[cursor.i] === "|" && !inClass(source, cursor.i)) {
			cursor.i += 1
			alternatives.push([])
			continue
		}
		if (source[cursor.i] === ")") break
		const piece = parseAtom(source, cursor)
		const current = alternatives[alternatives.length - 1]!
		current.push(piece)
	}
	return alternatives
}

function inClass(source: string, index: number): boolean {
	let depth = false
	for (let i = 0; i < index; i++) {
		if (source[i] === "\\") {
			i += 1
			continue
		}
		if (source[i] === "[") depth = true
		else if (source[i] === "]") depth = false
	}
	return depth
}

function parseAtom(source: string, cursor: { i: number }): Piece {
	const start = cursor.i
	if (source[cursor.i] === "\\") {
		cursor.i += 2
		const escaped = source[start + 1] ?? ""
		const piece = pieceForEscape(escaped)
		return applyQuantifier(source, cursor, piece)
	}
	if (source[cursor.i] === "[") {
		const close = source.indexOf("]", cursor.i + 1)
		const body = source.slice(cursor.i + 1, close === -1 ? source.length : close)
		cursor.i = close === -1 ? source.length : close + 1
		const piece = pieceForClass(body)
		return applyQuantifier(source, cursor, piece)
	}
	if (source[cursor.i] === "(") {
		cursor.i += 1
		if (source.startsWith("?:", cursor.i)) cursor.i += 2
		else if (source.startsWith("?=", cursor.i) || source.startsWith("?!", cursor.i)) cursor.i += 2
		else if (source.startsWith("?<=", cursor.i) || source.startsWith("?<!", cursor.i)) cursor.i += 3
		const bodyStart = cursor.i
		const alternatives = parseAlternatives(source, cursor, source.length)
		if (source[cursor.i] === ")") cursor.i += 1
		const containsUnbounded = alternatives.some(pieces =>
			pieces.some(piece => piece.unbounded || piece.containsUnbounded)
		)
		const body = source.slice(bodyStart, cursor.i - 1)
		const piece: Piece = {
			unbounded: false,
			containsUnbounded,
			match: matchOfGroup(body, alternatives),
			optional: false,
		}
		return applyQuantifier(source, cursor, piece)
	}
	if (source[cursor.i] === ".") {
		cursor.i += 1
		return applyQuantifier(source, cursor, {
			unbounded: false,
			containsUnbounded: false,
			match: { kind: "any" },
			optional: false,
		})
	}
	if (source[cursor.i] === "^" || source[cursor.i] === "$") {
		cursor.i += 1
		return { unbounded: false, containsUnbounded: false, match: { kind: "none" }, optional: true }
	}
	cursor.i += 1
	return applyQuantifier(source, cursor, {
		unbounded: false,
		containsUnbounded: false,
		match: { kind: "class", negated: false, chars: source[start] ?? "" },
		optional: false,
	})
}

function applyQuantifier(source: string, cursor: { i: number }, piece: Piece): Piece {
	const marker = readQuantifier(source, cursor)
	if (!marker) return piece
	if (marker.unbounded && piece.containsUnbounded) {
		throw new Error("nested unbounded quantifier")
	}
	return {
		...piece,
		unbounded: marker.unbounded,
		optional: marker.optional,
		containsUnbounded: piece.containsUnbounded,
	}
}

function readQuantifier(
	source: string,
	cursor: { i: number }
): { unbounded: boolean; optional: boolean } | null {
	const char = source[cursor.i]
	if (char === "*" || char === "+") {
		cursor.i += 1
		if (source[cursor.i] === "?") cursor.i += 1
		return { unbounded: true, optional: char === "*" }
	}
	if (char === "?") {
		cursor.i += 1
		return { unbounded: false, optional: true }
	}
	if (char !== "{") return null
	const close = source.indexOf("}", cursor.i)
	if (close === -1) return null
	const body = source.slice(cursor.i + 1, close)
	cursor.i = close + 1
	if (source[cursor.i] === "?") cursor.i += 1
	const match = /^(\d+)(,(\d+)?)?$/.exec(body)
	if (!match) return { unbounded: false, optional: false }
	const min = Number(match[1])
	const hasComma = match[2] !== undefined
	const max = match[3] === undefined ? null : Number(match[3])
	const unbounded = hasComma && max === null
	return { unbounded, optional: min === 0 }
}

function pieceForEscape(escaped: string): Piece {
	const sets: Record<string, MatchSet> = {
		s: { kind: "ws" },
		S: { kind: "nonws" },
		d: { kind: "digit" },
		D: { kind: "nondigit" },
		w: { kind: "word" },
		W: { kind: "nonword" },
		b: { kind: "none" },
		B: { kind: "none" },
	}
	return {
		unbounded: false,
		containsUnbounded: false,
		match: sets[escaped] ?? { kind: "class", negated: false, chars: escaped },
		optional: escaped === "b" || escaped === "B",
	}
}

function pieceForClass(body: string): Piece {
	const negated = body.startsWith("^")
	const chars = negated ? body.slice(1) : body
	const collapsed = chars.replace(/\\s/g, " ").replace(/\\S/g, "")
	const any = collapsed.includes("\\s") && collapsed.includes("\\S")
	const match: MatchSet = any
		? { kind: "any" }
		: chars === "\\s" || chars === "\\s\\S" || chars === "\\S\\s"
			? { kind: "any" }
			: { kind: "class", negated, chars }
	if (chars.includes("\\s") && chars.includes("\\S")) {
		return { unbounded: false, containsUnbounded: false, match: { kind: "any" }, optional: false }
	}
	return { unbounded: false, containsUnbounded: false, match, optional: false }
}

function matchOfGroup(_body: string, alternatives: Piece[][]): MatchSet {
	const pieces = alternatives.flat()
	if (pieces.length === 1) return pieces[0]!.match
	return { kind: "unknown" }
}

function sequenceRisk(pieces: Piece[]): string | null {
	const significant = pieces.filter(piece => piece.match.kind !== "none")
	for (let index = 0; index < significant.length; index++) {
		const piece = significant[index]!
		if (!piece.unbounded) continue
		for (let next = index + 1; next < significant.length; next++) {
			const later = significant[next]!
			if (!later.unbounded) {
				if (!later.optional && !overlaps(piece.match, later.match)) break
				continue
			}
			const between = significant.slice(index + 1, next)
			const transparent = between.every(
				bridge =>
					bridge.optional ||
					(overlaps(piece.match, bridge.match) && overlaps(later.match, bridge.match))
			)
			if (transparent && overlaps(piece.match, later.match)) {
				return "overlapping unbounded quantifiers"
			}
			break
		}
	}
	return null
}

function overlaps(left: MatchSet, right: MatchSet): boolean {
	if (left.kind === "none" || right.kind === "none") return false
	if (left.kind === "unknown" || right.kind === "unknown") return true
	if (left.kind === "any" || right.kind === "any") return true
	if (left.kind === "ws" && right.kind === "nonws") return false
	if (left.kind === "nonws" && right.kind === "ws") return false
	if (left.kind === "digit" && (right.kind === "ws" || right.kind === "nondigit")) return false
	if (right.kind === "digit" && (left.kind === "ws" || left.kind === "nondigit")) return false
	if (left.kind === "class" && right.kind === "class") {
		return classOverlap(left, right)
	}
	if (left.kind === "class" && right.kind === "ws") return classHasSpace(left)
	if (right.kind === "class" && left.kind === "ws") return classHasSpace(right)
	if (left.kind === "class" && right.kind === "digit") return classHasDigit(left)
	if (right.kind === "class" && left.kind === "digit") return classHasDigit(right)
	return left.kind === right.kind
}

function classHasSpace(set: { negated: boolean; chars: string }): boolean {
	const has = /[\s-]/.test(set.chars) || set.chars.includes(" ")
	return set.negated ? !has : has
}

function classHasDigit(set: { negated: boolean; chars: string }): boolean {
	const has = /\d/.test(set.chars) || set.chars.includes("\\d")
	return set.negated ? !has : has
}

function classOverlap(
	left: { negated: boolean; chars: string },
	right: { negated: boolean; chars: string }
): boolean {
	if (left.negated || right.negated) return true
	for (const char of left.chars) {
		if (char === "-" || char === "\\") continue
		if (right.chars.includes(char)) return true
	}
	return false
}
