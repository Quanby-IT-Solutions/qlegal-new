import { formatGovernmentIdTypeLabel } from "./government-id-type-label"
import type { HyperVergeLogsApiResponse } from "./hyperverge-kyc-logs.service"
import { findIdTypeInNode, pickOcrFieldsFromLogs } from "./hyperverge-kyc-ocr"

export type KycIdSide = "front" | "back" | "unknown"

export type KycOcrJson = {
	capturedAt: string
	hvTransactionId: string
	modules: Array<{
		module: string
		side: KycIdSide
		fieldsExtracted: Record<string, unknown>
	}>
	mergedFields: Record<string, unknown> | null
	userDetails: Record<string, unknown> | null
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

const looksLikeUrl = (v: unknown): v is string =>
	typeof v === "string" && /^https:\/\//i.test(v.trim())

const keyMatches = (value: unknown, needle: string): boolean =>
	typeof value === "string" && value.toLowerCase().includes(needle)

function looksLikeIdValidationModule(entry: Record<string, unknown>): boolean {
	const moduleName = entry.module
	const moduleId = entry.moduleId
	return (
		keyMatches(moduleName, "id") ||
		keyMatches(moduleName, "ocr") ||
		keyMatches(moduleName, "id card") ||
		keyMatches(moduleName, "document") ||
		keyMatches(moduleName, "license") ||
		keyMatches(moduleName, "passport") ||
		keyMatches(moduleName, "card") ||
		keyMatches(moduleId, "id") ||
		keyMatches(moduleId, "ocr") ||
		keyMatches(moduleId, "document") ||
		keyMatches(moduleId, "license")
	)
}

/** Infer front/back from HyperVerge workflow module name. Single-side docs default to front. */
export function inferIdSideFromModuleName(module: string): KycIdSide {
	const normalized = module.trim().toLowerCase()
	if (!normalized) return "unknown"
	if (/\bback\b/.test(normalized)) return "back"
	if (/\bfront\b/.test(normalized)) return "front"
	if (
		normalized.includes("passport") ||
		normalized.includes("philsys") ||
		normalized.includes("philid") ||
		normalized.includes("national id")
	) {
		return "front"
	}
	return "unknown"
}

function scoreIdImageKey(key: string): number {
	const normalized = key.toLowerCase()
	if (normalized.includes("selfie") || normalized.includes("face")) return -100
	if (normalized.includes("cropped")) return 120
	if (normalized.includes("document")) return 100
	if (normalized.includes("idcard") || normalized.includes("id_card")) return 90
	if (normalized.includes("id")) return 80
	if (normalized.includes("image")) return 50
	return 10
}

/** Pick the best ID document image URL from a single HyperVerge module entry. */
export function pickBestIdImageUrlFromModule(entry: Record<string, unknown>): string | null {
	const candidates: Array<{ url: string; score: number }> = []
	let visited = 0

	const walk = (node: unknown, depth: number, parentKey: string | null) => {
		if (visited++ > 500 || depth > 7) return
		if (looksLikeUrl(node) && parentKey) {
			const score = scoreIdImageKey(parentKey)
			if (score > 0) candidates.push({ url: node.trim(), score })
			return
		}
		if (Array.isArray(node)) {
			for (const item of node) walk(item, depth + 1, parentKey)
			return
		}
		if (isRecord(node)) {
			for (const [k, v] of Object.entries(node)) walk(v, depth + 1, k)
		}
	}

	walk(entry, 0, null)
	candidates.sort((a, b) => b.score - a.score)
	return candidates[0]?.url ?? null
}

function findOcrFieldsInModule(entry: Record<string, unknown>): Record<string, unknown> | null {
	for (const [k, v] of Object.entries(entry)) {
		const key = k.toLowerCase()
		if (
			key === "fieldsextracted" ||
			key === "fields_extracted" ||
			key === "extractedfields" ||
			key === "ocrfields" ||
			key === "extracted"
		) {
			if (isRecord(v)) return v
		}
	}
	return null
}

export function extractIdImagesFromLogs(logs: HyperVergeLogsApiResponse): {
	front?: string
	back?: string
} {
	const result = logs.result
	if (!isRecord(result)) return {}

	const images: { front?: string; back?: string } = {}
	const results = result.results
	if (!Array.isArray(results)) return images

	for (const entry of results) {
		if (!isRecord(entry) || !looksLikeIdValidationModule(entry)) continue

		const moduleName =
			typeof entry.module === "string"
				? entry.module
				: typeof entry.moduleId === "string"
					? entry.moduleId
					: "unknown"
		const side = inferIdSideFromModuleName(moduleName)
		const url = pickBestIdImageUrlFromModule(entry)
		if (!url) continue

		if (side === "back") {
			images.back = url
		} else {
			images.front = url
		}
	}

	return images
}

export function buildOcrJsonFromLogs(
	logs: HyperVergeLogsApiResponse,
	hvTransactionId: string
): KycOcrJson {
	const result = isRecord(logs.result) ? logs.result : {}
	const modules: KycOcrJson["modules"] = []

	const results = result.results
	if (Array.isArray(results)) {
		for (const entry of results) {
			if (!isRecord(entry) || !looksLikeIdValidationModule(entry)) continue
			const moduleName =
				typeof entry.module === "string"
					? entry.module
					: typeof entry.moduleId === "string"
						? entry.moduleId
						: "unknown"
			const fieldsExtracted = findOcrFieldsInModule(entry)
			if (!fieldsExtracted) continue
			modules.push({
				module: moduleName,
				side: inferIdSideFromModuleName(moduleName),
				fieldsExtracted,
			})
		}
	}

	const userDetails = isRecord(result.userDetails) ? result.userDetails : null

	return {
		capturedAt: new Date().toISOString(),
		hvTransactionId,
		modules,
		mergedFields: pickOcrFieldsFromLogs(logs),
		userDetails,
	}
}

export type KycAuditSignals = {
	selfieUrl: string | null
	faceMatchScore: string | null
	livenessScore: string | null
	idType: string | null
	decisionReason: string | null
}

const DECISION_REASON_MAX = 2000

function moduleLabel(entry: Record<string, unknown>): string {
	const moduleName = entry.module
	const moduleId = entry.moduleId
	const raw =
		typeof moduleName === "string" ? moduleName : typeof moduleId === "string" ? moduleId : ""
	return raw.toLowerCase()
}

function looksLikeSelfieModule(entry: Record<string, unknown>): boolean {
	const label = moduleLabel(entry)
	if (!label) return false
	if (
		/\b(id|ocr|passport|document|license|card)\b/.test(label) &&
		!/selfie|liveness|face/.test(label)
	) {
		return false
	}
	return /selfie|liveness|liveface|live_face|facematch|face_match|face-match|faceauth|face_auth/.test(
		label
	)
}

function scoreSelfieKey(key: string): number {
	const normalized = key.toLowerCase()
	if (
		(normalized.includes("document") ||
			normalized.includes("cropped") ||
			normalized.includes("idcard") ||
			normalized.includes("id_card")) &&
		!normalized.includes("selfie")
	) {
		return -1
	}
	if (normalized.includes("selfie")) return 100
	if (
		normalized.includes("liveness") ||
		normalized.includes("liveface") ||
		normalized.includes("live_face")
	) {
		return 80
	}
	if (
		normalized === "image" ||
		normalized.endsWith("imageurl") ||
		normalized.endsWith("image_url")
	) {
		return 40
	}
	return 0
}

function collectScoredUrls(
	node: unknown,
	scoreKey: (key: string) => number,
	maxNodes = 500
): Array<{ url: string; score: number }> {
	const found: Array<{ url: string; score: number }> = []
	let visited = 0
	const walk = (value: unknown, depth: number, parentKey: string | null) => {
		if (visited++ > maxNodes || depth > 8) return
		if (looksLikeUrl(value) && parentKey) {
			const score = scoreKey(parentKey)
			if (score > 0) found.push({ url: value.trim(), score })
			return
		}
		if (Array.isArray(value)) {
			for (const item of value) walk(item, depth + 1, parentKey)
			return
		}
		if (isRecord(value)) {
			for (const [key, child] of Object.entries(value)) walk(child, depth + 1, key)
		}
	}
	walk(node, 0, null)
	return found
}

/** Selfie / liveness image URL. ID document images are ignored. */
export function extractSelfieImageUrlFromLogs(logs: HyperVergeLogsApiResponse): string | null {
	const result = logs.result
	if (!isRecord(result)) return null
	const candidates: Array<{ url: string; score: number }> = []
	const results = result.results
	if (Array.isArray(results)) {
		for (const entry of results) {
			if (!isRecord(entry) || !looksLikeSelfieModule(entry)) continue
			candidates.push(...collectScoredUrls(entry, scoreSelfieKey))
		}
	}
	candidates.push(
		...collectScoredUrls(result, key =>
			key.toLowerCase().includes("selfie") ? scoreSelfieKey(key) : 0
		)
	)
	candidates.sort((a, b) => b.score - a.score)
	return candidates[0]?.url ?? null
}

function stringifyScore(value: unknown): string | null {
	if (typeof value === "number" && Number.isFinite(value)) return String(value)
	if (typeof value === "string" && value.trim()) return value.trim()
	if (!isRecord(value)) return null
	const nested = stringifyScore(value.confidence ?? value.score ?? value.matchScore ?? value.selfie)
	if (nested && (value.value === "yes" || value.value === "no")) {
		return `${value.value} (${nested})`
	}
	return nested
}

function findNamedScore(node: unknown, names: ReadonlySet<string>, depth = 0): string | null {
	if (depth > 8 || node === null || node === undefined) return null
	if (Array.isArray(node)) {
		for (const item of node) {
			const found = findNamedScore(item, names, depth + 1)
			if (found) return found
		}
		return null
	}
	if (!isRecord(node)) return null
	for (const [key, value] of Object.entries(node)) {
		if (names.has(key.toLowerCase())) {
			const score = stringifyScore(value)
			if (score) return score
		}
	}
	for (const value of Object.values(node)) {
		const found = findNamedScore(value, names, depth + 1)
		if (found) return found
	}
	return null
}

const FACE_SCORE_KEYS = new Set([
	"matchscore",
	"match_score",
	"facescore",
	"face_score",
	"confidence",
])
const LIVENESS_SCORE_KEYS = new Set([
	"livenessscore",
	"liveness_score",
	"livefacescore",
	"confidence",
])

function scoreFromModule(
	entry: Record<string, unknown>,
	names: ReadonlySet<string>
): string | null {
	const api = isRecord(entry.apiResponse) ? entry.apiResponse : entry
	return findNamedScore(api, names)
}

function workflowFlagMessages(result: Record<string, unknown>): string[] {
	if (!Array.isArray(result.flagsFound)) return []
	const messages: string[] = []
	for (const entry of result.flagsFound) {
		if (!isRecord(entry) || !isRecord(entry.flags)) continue
		for (const message of Object.values(entry.flags)) {
			if (typeof message === "string" && message.trim()) messages.push(message.trim())
		}
	}
	return messages
}

function decisionReasonFromResult(result: Record<string, unknown>): string | null {
	const flags = workflowFlagMessages(result)
	if (flags.length > 0) return flags.join("; ").slice(0, DECISION_REASON_MAX)
	for (const key of ["reason", "declineReason", "reviewReason", "message"]) {
		const value = result[key]
		if (typeof value === "string" && value.trim()) return value.trim().slice(0, DECISION_REASON_MAX)
	}
	return null
}

/** Face-match score, liveness score, ID type, decision reason, and selfie URL. */
export function extractKycAuditSignals(logs: HyperVergeLogsApiResponse): KycAuditSignals {
	const result = isRecord(logs.result) ? logs.result : {}
	let faceMatchScore: string | null = null
	let livenessScore: string | null = null
	const results = result.results
	if (Array.isArray(results)) {
		for (const entry of results) {
			if (!isRecord(entry)) continue
			const label = moduleLabel(entry)
			if (
				!faceMatchScore &&
				/facematch|face_match|face-match|faceauth|face_auth|face match/.test(label)
			) {
				faceMatchScore = scoreFromModule(entry, FACE_SCORE_KEYS)
			}
			if (!livenessScore && /liveness|liveface|live_face/.test(label)) {
				const details = isRecord(entry.apiResponse) ? entry.apiResponse : entry
				const liveFace = findNamedScore(details, new Set(["liveface"]))
				livenessScore = liveFace ?? scoreFromModule(entry, LIVENESS_SCORE_KEYS)
			}
		}
	}
	const rawIdType = findIdTypeInNode(logs)
	const idType = rawIdType ? (formatGovernmentIdTypeLabel(rawIdType) ?? rawIdType) : null
	return {
		selfieUrl: extractSelfieImageUrlFromLogs(logs),
		faceMatchScore,
		livenessScore,
		idType,
		decisionReason: decisionReasonFromResult(result),
	}
}

const MAX_KYC_IMAGE_BYTES = 10 * 1024 * 1024
const FETCH_TIMEOUT_MS = 15_000

export type FetchedKycImage = {
	buffer: Buffer
	mime: string
	extension: string
}

function extensionForMime(mime: string): string {
	const normalized = mime.toLowerCase()
	if (normalized === "image/jpeg" || normalized === "image/jpg") return "jpg"
	if (normalized === "image/png") return "png"
	if (normalized === "image/webp") return "webp"
	return "jpg"
}

/** Detect JPEG/PNG/WebP from magic bytes. HyperVerge often serves IDs as octet-stream. */
export function sniffImageMimeFromBuffer(
	buffer: Buffer
): { mime: string; extension: string } | null {
	if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
		return { mime: "image/jpeg", extension: "jpg" }
	}
	if (
		buffer.length >= 8 &&
		buffer[0] === 0x89 &&
		buffer[1] === 0x50 &&
		buffer[2] === 0x4e &&
		buffer[3] === 0x47
	) {
		return { mime: "image/png", extension: "png" }
	}
	if (
		buffer.length >= 12 &&
		buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
		buffer.subarray(8, 12).toString("ascii") === "WEBP"
	) {
		return { mime: "image/webp", extension: "webp" }
	}
	return null
}

function isAllowedDeclaredImageType(contentType: string): boolean {
	const normalized = contentType.toLowerCase()
	return (
		normalized.startsWith("image/") ||
		normalized === "application/octet-stream" ||
		normalized === "binary/octet-stream" ||
		normalized === ""
	)
}

/** Download a HyperVerge-hosted ID image over HTTPS with size and MIME guards. */
export async function fetchImageBufferFromUrl(url: string): Promise<FetchedKycImage> {
	const trimmed = url.trim()
	if (!/^https:\/\//i.test(trimmed)) {
		throw new Error("KYC image URL must use HTTPS")
	}

	const controller = new AbortController()
	const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

	try {
		const response = await fetch(trimmed, { signal: controller.signal })
		if (!response.ok) {
			throw new Error(`Failed to fetch KYC image: HTTP ${response.status}`)
		}

		const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() ?? ""
		if (!isAllowedDeclaredImageType(contentType)) {
			throw new Error(`KYC image has unexpected content-type: ${contentType || "unknown"}`)
		}

		const arrayBuffer = await response.arrayBuffer()
		if (arrayBuffer.byteLength > MAX_KYC_IMAGE_BYTES) {
			throw new Error(`KYC image exceeds ${MAX_KYC_IMAGE_BYTES} bytes`)
		}

		const buffer = Buffer.from(arrayBuffer)
		const sniffed = sniffImageMimeFromBuffer(buffer)
		if (sniffed) {
			return { buffer, mime: sniffed.mime, extension: sniffed.extension }
		}

		if (contentType.toLowerCase().startsWith("image/")) {
			return {
				buffer,
				mime: contentType,
				extension: extensionForMime(contentType),
			}
		}

		throw new Error(`KYC image has unexpected content-type: ${contentType || "unknown"}`)
	} finally {
		clearTimeout(timeout)
	}
}
