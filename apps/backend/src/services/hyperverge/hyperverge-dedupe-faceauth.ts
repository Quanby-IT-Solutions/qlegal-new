/**
 * Parsers for HyperVerge "Face Search, Enrol or Block" (dedupe) and "Face Authentication" module
 * results. Both appear inside link-kyc/results (`result.results[].apiResponse`) or `/v1/output`.
 *
 * @see https://documentation.hyperverge.co/modules/global-modules/Deduplication/Face/face_search_block
 * @see https://documentation.hyperverge.co/modules/global-modules/face_authentication
 */

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

const MAX_NODES = 2_000
const MAX_DEPTH = 10

const FACE_AUTH_MODULE_RE = /face[\s_-]?auth/i
const FACE_MATCH_MODULE_RE = /face[\s_-]?match/i

export type DedupeAction = "pass" | "manual_review" | "fail" | "unknown"

export type DedupeOutcome = {
	/** HyperVerge enrolled this application's face in the dedupe DB. */
	enrolled: boolean
	action: DedupeAction
	/** Transaction IDs (enrolment UIDs) of existing records whose face matched. */
	matchedUids: string[]
	/** A match was found on the client blocklist. */
	blocklisted: boolean
	/** `isEnrolled.reason` when HyperVerge declined to enrol. */
	reason: string | null
	/** Matches known only by count (`/v1/output` summary), without their transaction IDs. */
	unidentifiedMatchCount: number
}

export type FaceAuthOutcome = {
	match: "yes" | "no" | "unknown"
	matchScore: number | null
	action: "pass" | "fail" | "unknown"
}

type VisitedNode = { node: Record<string, unknown>; moduleId: string | null }

function collectNodes(payload: unknown): VisitedNode[] {
	const out: VisitedNode[] = []
	let visited = 0
	const walk = (node: unknown, depth: number, moduleId: string | null) => {
		if (visited++ > MAX_NODES || depth > MAX_DEPTH) return
		if (Array.isArray(node)) {
			for (const item of node) walk(item, depth + 1, moduleId)
			return
		}
		if (!isRecord(node)) return
		const ownModule =
			typeof node.moduleId === "string"
				? node.moduleId
				: typeof node.module === "string"
					? node.module
					: moduleId
		out.push({ node, moduleId: ownModule })
		for (const value of Object.values(node)) walk(value, depth + 1, ownModule)
	}
	walk(payload, 0, null)
	return out
}

function yesNo(v: unknown): "yes" | "no" | undefined {
	const raw = isRecord(v) ? v.value : v
	if (typeof raw !== "string") return undefined
	const s = raw.trim().toLowerCase()
	return s === "yes" || s === "no" ? s : undefined
}

function mapDedupeAction(v: unknown): DedupeAction {
	if (typeof v !== "string") return "unknown"
	const s = v
		.trim()
		.toLowerCase()
		.replace(/[\s-]+/g, "_")
	if (s === "pass") return "pass"
	if (s === "manual_review" || s === "needs_review" || s === "review") return "manual_review"
	if (s === "fail" || s === "reject" || s === "rejected") return "fail"
	return "unknown"
}

function matchTransactionIds(list: unknown): string[] {
	if (!isRecord(list) || !Array.isArray(list.internal)) return []
	const ids: string[] = []
	for (const entry of list.internal) {
		if (!isRecord(entry)) continue
		const tid = entry.transactionId
		if (typeof tid === "string" && tid.trim()) ids.push(tid.trim())
	}
	return ids
}

function isDedupeData(data: Record<string, unknown>): boolean {
	return isRecord(data.isEnrolled) || (isRecord(data.matches) && "internal" in data.matches)
}

/** Dedupe result from HyperVerge Logs / Results payloads, or null when the workflow has no dedupe module. */
export function extractDedupeOutcome(payload: unknown): DedupeOutcome | null {
	let found = false
	let enrolled = false
	let action: DedupeAction = "unknown"
	let blocklisted = false
	let reason: string | null = null
	const matched = new Set<string>()

	for (const { node } of collectNodes(payload)) {
		const data = node.data
		if (!isRecord(data) || !isDedupeData(data)) continue
		found = true

		if (yesNo(data.isEnrolled) === "yes") enrolled = true
		if (isRecord(data.isEnrolled)) {
			const r = data.isEnrolled.reason
			if (typeof r === "string" && r.trim() && r.trim().toUpperCase() !== "NA") reason = r.trim()
		}
		for (const tid of matchTransactionIds(data.matches)) matched.add(tid)
		const blockIds = matchTransactionIds(data.blocklist)
		if (blockIds.length > 0) blocklisted = true
		for (const tid of blockIds) matched.add(tid)

		const summaryAction = isRecord(node.summary) ? mapDedupeAction(node.summary.action) : "unknown"
		if (summaryAction !== "unknown") action = summaryAction
	}

	if (!found) return extractDedupeSummary(payload)
	return {
		enrolled,
		action,
		matchedUids: [...matched],
		blocklisted,
		reason,
		unidentifiedMatchCount: 0,
	}
}

function countField(v: unknown): number | null {
	if (typeof v === "number" && Number.isFinite(v)) return Math.max(0, Math.floor(v))
	if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) {
		return Math.max(0, Math.floor(Number(v)))
	}
	return null
}

/**
 * Dedupe counts from `userDetails` (`/v1/output` has no per-module data). Null when absent or when
 * HyperVerge reported a dedupe error, so callers treat the result as unknown rather than a pass.
 */
export function extractDedupeSummary(payload: unknown): DedupeOutcome | null {
	for (const { node } of collectNodes(payload)) {
		const matchCount = countField(node.dedupeMatchCount)
		const blockCount = countField(node.dedupeBlockCount)
		if (matchCount === null && blockCount === null) continue
		const errorCode = node.dedupeErrorCode
		if (typeof errorCode === "string" && errorCode.trim()) return null
		const suspicious = countField(node.dedupeSuspiciousMatchCount) ?? 0
		const blocklisted = (blockCount ?? 0) > 0
		const unidentified = (matchCount ?? 0) + suspicious
		return {
			enrolled: false,
			action: blocklisted ? "fail" : unidentified > 0 ? "manual_review" : "pass",
			matchedUids: [],
			blocklisted,
			reason: null,
			unidentifiedMatchCount: unidentified,
		}
	}
	return null
}

/** Face Authentication module result, or null when the workflow has no face-auth module. */
export function extractFaceAuthDecision(payload: unknown): FaceAuthOutcome | null {
	let result: FaceAuthOutcome | null = null

	for (const { node, moduleId } of collectNodes(payload)) {
		const data = node.data
		if (!isRecord(data)) continue
		const match = yesNo(data.match)
		if (!match) continue

		const module = moduleId ?? ""
		const isFaceAuthModule = FACE_AUTH_MODULE_RE.test(module)
		const unlabeled = !module || !FACE_MATCH_MODULE_RE.test(module)
		if (!isFaceAuthModule && !(unlabeled && "matchScore" in data)) continue

		const rawScore = data.matchScore
		const score =
			typeof rawScore === "number"
				? rawScore
				: typeof rawScore === "string" && rawScore.trim() !== "" && !Number.isNaN(Number(rawScore))
					? Number(rawScore)
					: null
		const summaryAction = isRecord(node.summary) ? node.summary.action : undefined
		const action =
			typeof summaryAction === "string"
				? summaryAction.toLowerCase() === "pass"
					? "pass"
					: "fail"
				: match === "yes"
					? "pass"
					: "fail"

		const outcome: FaceAuthOutcome = { match, matchScore: score, action }
		// A "no" anywhere wins so a retry attempt cannot mask a mismatch.
		if (!result || outcome.match === "no") result = outcome
		if (isFaceAuthModule && outcome.match === "no") break
	}

	return result
}

/** Enrolled UID to store on the profile when this onboarding transaction passes dedupe for `userId`. */
export function resolveEnrolledUid(args: {
	outcome: DedupeOutcome
	hvTransactionId: string
	ownUids: ReadonlySet<string>
}): string | null {
	if (args.outcome.enrolled) return args.hvTransactionId
	const own = args.outcome.matchedUids.find(uid => args.ownUids.has(uid))
	return own ?? null
}

/** Matches that belong to a different account (or unknown records), which require admin review. */
export function foreignDedupeMatches(
	outcome: DedupeOutcome,
	ownUids: ReadonlySet<string>
): string[] {
	return outcome.matchedUids.filter(uid => !ownUids.has(uid))
}
