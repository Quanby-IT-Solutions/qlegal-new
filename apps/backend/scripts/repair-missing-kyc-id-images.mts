/**
 * Ops: bulk-repair client KYC ID images whose file_objects rows point at missing S3
 * objects (same failure as Crisma). Prefer CopyObject from a unique alternate S3
 * object (same workspace folder or name/path match), then HyperVerge PutObject into
 * the expected key (DB snapshot first, live Logs API fallback).
 *
 * Usage (from apps/backend):
 *   DATABASE_URL='…qsign-prod…' DRY_RUN=1 node --import tsx scripts/repair-missing-kyc-id-images.mts
 *   DATABASE_URL='…qsign-prod…' node --import tsx scripts/repair-missing-kyc-id-images.mts
 */
import "reflect-metadata"

import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import {
	CopyObjectCommand,
	HeadObjectCommand,
	ListObjectsV2Command,
	PutObjectCommand,
	S3Client,
	type S3ClientConfig,
} from "@aws-sdk/client-s3"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
const lockedDatabaseUrl = process.env.DATABASE_URL?.trim()
config({ path: resolve(__dirname, "../.env") })
if (lockedDatabaseUrl) process.env.DATABASE_URL = lockedDatabaseUrl

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const EXPECTED_PROJECT_REF = "dolmsdzbzysewsrimbby"
const STOP_WORDS = new Set([
	"documents",
	"document",
	"quanbylegal",
	"atty",
	"the",
	"and",
	"de",
	"del",
	"dela",
	"la",
	"ma",
	"maria",
	"jr",
	"sr",
	"iii",
	"ii",
	"no",
	"suffix",
	"test",
	"account",
])

type MissingSide = {
	userId: string
	email: string
	name: string
	txnId: string
	hvTransactionId: string | null
	hvResultsJson: unknown
	side: "front" | "back"
	fileId: string
	logicalKey: string
	sizeBytes: number
	mime: string | null
}

type RepairResult = {
	email: string
	side: "front" | "back"
	fileId: string
	method: "orphan_copy" | "hyperverge_put" | "already_ok" | "unrepaired"
	detail?: string
}

function physicalKey(logicalKey: string): string {
	return `qlegal-kyc/${logicalKey}`
}

function s3ClientFromEnv(): { client: S3Client; bucket: string } {
	const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim()
	const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim()
	const bucket = process.env.S3_BUCKET_NAME?.trim()
	if (!accessKeyId || !secretAccessKey || !bucket) {
		throw new Error("S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, and S3_BUCKET_NAME are required")
	}
	const region = process.env.S3_REGION?.trim() || "ap-southeast-1"
	const endpoint = process.env.S3_ENDPOINT?.trim()
	const cfg: S3ClientConfig = {
		region,
		credentials: { accessKeyId, secretAccessKey },
		forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
	}
	if (endpoint) cfg.endpoint = endpoint
	return { client: new S3Client(cfg), bucket }
}

async function head(
	client: S3Client,
	bucket: string,
	key: string
): Promise<
	| { ok: true; contentLength: number; contentType: string | undefined }
	| { ok: false; name: string; httpStatus?: number }
> {
	try {
		const out = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
		return {
			ok: true,
			contentLength: Number(out.ContentLength ?? 0),
			contentType: out.ContentType,
		}
	} catch (err) {
		const meta =
			err && typeof err === "object" && "$metadata" in err
				? (err as { $metadata?: { httpStatusCode?: number } }).$metadata
				: undefined
		return {
			ok: false,
			name: err instanceof Error ? err.name : "Unknown",
			httpStatus: meta?.httpStatusCode,
		}
	}
}

async function mapPool<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
	const out = new Array<R>(items.length)
	let i = 0
	async function worker() {
		while (i < items.length) {
			const idx = i++
			out[idx] = await fn(items[idx]!)
		}
	}
	await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(items.length, 1)) }, () => worker()))
	return out
}

/** Skip UUID/hex fragments so S3 path ids cannot false-match across users. */
function isUuidLikeToken(t: string): boolean {
	if (/^[0-9a-f]{8}$/i.test(t)) return true
	if (/^[0-9a-f]{4}$/i.test(t)) return true
	if (/^[0-9a-f]{12}$/i.test(t)) return true
	return false
}

function tokenize(text: string, minLen = 3): string[] {
	return text
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]+/g, " ")
		.split(/\s+/)
		.map(t => t.trim())
		.filter(t => t.length >= minLen && !STOP_WORDS.has(t) && !isUuidLikeToken(t))
}

/** Folder path segments before `/documents/` (org / person labels). */
function folderLabelParts(logicalOrPhysicalKey: string): string[] {
	const key = logicalOrPhysicalKey.startsWith("qlegal-kyc/")
		? logicalOrPhysicalKey.slice("qlegal-kyc/".length)
		: logicalOrPhysicalKey
	const parts = key.split("/")
	const docsIdx = parts.findIndex(p => p === "documents")
	if (docsIdx <= 1) return []
	return parts.slice(1, docsIdx).filter(p => !/^[0-9a-f-]{36}$/i.test(p))
}

function normalizeLabel(text: string): string {
	return text
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]+/g, " ")
		.replace(/\bdocuments?\b/g, " ")
		.replace(/\batty\b/g, " ")
		.replace(/\s+/g, " ")
		.trim()
}

/** Whole-token match only — avoids `abril` matching inside `cabrillos`. */
function hasToken(hayNormalized: string, token: string): boolean {
	if (!token) return false
	return hayNormalized.split(" ").includes(token)
}

function pathNameTokens(logicalKey: string): string[] {
	return tokenize(folderLabelParts(logicalKey).join(" "))
}

function sideFromKey(key: string): "front" | "back" | null {
	if (key.endsWith("kyc-id-front.jpg")) return "front"
	if (key.endsWith("kyc-id-back.jpg")) return "back"
	return null
}

function workspaceIdFromKey(key: string): string | null {
	const m = key.match(/\/documents\/([0-9a-f-]{36})\//i)
	return m?.[1] ?? null
}

function surnameTokens(name: string): string[] {
	const trimmed = name.trim()
	if (!trimmed) return []
	if (trimmed.includes(",")) {
		// Allow short surnames like "Lo"
		return tokenize(trimmed.slice(0, trimmed.indexOf(",")), 2)
	}
	const all = tokenize(trimmed, 2)
	return all.length ? [all[all.length - 1]!] : []
}

/**
 * True when alternate S3 key shares an expected folder identity (full label or
 * enough label tokens including surname/last). Blocks surname-only cross-person copies.
 */
function folderIdentityMatch(alternateKey: string, missing: MissingSide): boolean {
	const hay = normalizeLabel(alternateKey)
	const expectedLabels = folderLabelParts(missing.logicalKey).map(normalizeLabel).filter(Boolean)
	for (const label of expectedLabels) {
		const toks = label.split(" ").filter(t => t.length >= 2 && !STOP_WORDS.has(t))
		if (toks.length === 0) continue
		if (toks.length === 1) {
			if (toks[0]!.length >= 6 && hasToken(hay, toks[0]!)) return true
			continue
		}
		if (toks.every(t => hasToken(hay, t))) return true
		// Partial: first + last (covers "DIONNE MARIE VELASCO" → "Dionne Velasco")
		const first = toks[0]!
		const last = toks[toks.length - 1]!
		if (first.length >= 3 && last.length >= 3 && hasToken(hay, first) && hasToken(hay, last)) {
			return true
		}
		const matched = toks.filter(t => hasToken(hay, t))
		if (matched.length >= 2 && matched.includes(last)) return true
	}

	const rawName = missing.name.replace(/^TEST ACCOUNT\s*-?\s*/i, "").trim()
	if (rawName.includes(",")) {
		const [lastPart, rest = ""] = rawName.split(",")
		const lastToks = tokenize(lastPart ?? "", 2)
		const givenToks = tokenize(rest, 3)
		const sur = lastToks[0]
		const first = givenToks[0]
		if (sur && first && hasToken(hay, first) && hasToken(hay, sur)) return true
	}

	const nameLabel = normalizeLabel(rawName)
	const nameToks = nameLabel.split(" ").filter(t => t.length >= 3 && !STOP_WORDS.has(t))
	if (nameToks.length >= 2 && nameToks.every(t => hasToken(hay, t))) return true
	if (nameToks.length >= 2) {
		const first = nameToks[0]!
		const last = nameToks[nameToks.length - 1]!
		if (hasToken(hay, first) && hasToken(hay, last)) return true
	}
	return false
}

function scoreAlternate(
	orphanKey: string,
	missing: MissingSide
): { hits: number; surnameHit: boolean; folderHit: boolean } | null {
	const side = sideFromKey(orphanKey)
	if (side !== missing.side) return null
	const hay = normalizeLabel(orphanKey)
	const nameTokens = tokenize(missing.name)
	const pathTokens = pathNameTokens(missing.logicalKey)
	const surnames = surnameTokens(missing.name)
	const tokens = [...new Set([...nameTokens, ...pathTokens])]
	const surnameHit = surnames.some(s => hasToken(hay, s))
	const folderHit = folderIdentityMatch(orphanKey, missing)
	if (!folderHit && !(surnameHit && tokens.filter(t => hasToken(hay, t)).length >= 3)) return null

	let hits = 0
	for (const t of tokens) {
		if (hasToken(hay, t)) hits++
	}
	return { hits, surnameHit, folderHit }
}

function pickUniqueAlternate(keys: string[], missing: MissingSide): string | null {
	const target = physicalKey(missing.logicalKey)
	const ws = workspaceIdFromKey(missing.logicalKey)
	if (ws) {
		const sameWs = keys.filter(
			k => k !== target && sideFromKey(k) === missing.side && k.includes(`/${ws}/`)
		)
		if (sameWs.length === 1) return sameWs[0]!
	}

	const scored = keys
		.filter(k => k !== target)
		.map(key => {
			const score = scoreAlternate(key, missing)
			return score ? { key, ...score } : null
		})
		.filter(
			(x): x is { key: string; hits: number; surnameHit: boolean; folderHit: boolean } => !!x
		)

	const folderHits = scored.filter(x => x.folderHit)
	if (folderHits.length === 1) return folderHits[0]!.key
	if (folderHits.length > 1) {
		const strong = folderHits.filter(x => x.hits >= 2).sort((a, b) => b.hits - a.hits)
		const best = strong[0]
		const second = strong[1]
		if (best && (!second || second.hits < best.hits)) return best.key
	}

	const strong = scored.filter(x => x.hits >= 3).sort((a, b) => b.hits - a.hits)
	const best = strong[0]
	const second = strong[1]
	if (best && (!second || second.hits < best.hits)) return best.key
	return null
}

async function listAllKycIdKeys(client: S3Client, bucket: string): Promise<string[]> {
	const keys: string[] = []
	let continuationToken: string | undefined
	do {
		const out = await client.send(
			new ListObjectsV2Command({
				Bucket: bucket,
				Prefix: "qlegal-kyc/QuanbyLegal/",
				ContinuationToken: continuationToken,
				MaxKeys: 1000,
			})
		)
		for (const obj of out.Contents ?? []) {
			const key = obj.Key?.trim()
			if (!key) continue
			if (!sideFromKey(key)) continue
			keys.push(key)
		}
		continuationToken = out.IsTruncated ? out.NextContinuationToken : undefined
	} while (continuationToken)
	return keys
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

/** Unwrap hv_results_json slot wrappers → HyperVerge logs-shaped payload. */
function logsFromHvResultsJson(json: unknown): { status: string; result?: Record<string, unknown> } | null {
	if (!isRecord(json)) return null
	if (isRecord(json.result) && Array.isArray(json.result.results)) {
		return { status: typeof json.status === "string" ? json.status : "ok", result: json.result }
	}
	for (const value of Object.values(json)) {
		if (!isRecord(value)) continue
		const logs = value.logs
		if (isRecord(logs) && isRecord(logs.result)) {
			return {
				status: typeof logs.status === "string" ? logs.status : "ok",
				result: logs.result,
			}
		}
		if (isRecord(value.result) && Array.isArray(value.result.results)) {
			return {
				status: typeof value.status === "string" ? value.status : "ok",
				result: value.result,
			}
		}
	}
	return null
}

/** Last-resort: pull front/back imageUrl strings from nested HV snapshot JSON. */
function imageUrlsFromSnapshotTree(json: unknown): { front?: string; back?: string } {
	const out: { front?: string; back?: string } = {}
	let visited = 0
	const walk = (node: unknown, sideHint: "front" | "back" | null) => {
		if (visited++ > 2000 || node == null) return
		if (Array.isArray(node)) {
			for (const item of node) walk(item, sideHint)
			return
		}
		if (!isRecord(node)) return
		const moduleName =
			typeof node.module === "string"
				? node.module
				: typeof node.moduleId === "string"
					? node.moduleId
					: ""
		const nextSide = /\bback\b/i.test(moduleName)
			? "back"
			: /\bfront\b/i.test(moduleName)
				? "front"
				: sideHint
		for (const [k, v] of Object.entries(node)) {
			if (typeof v === "string" && /^https:\/\//i.test(v)) {
				const key = k.toLowerCase()
				if (key.includes("selfie") || key.includes("face") || key.includes("liveness")) continue
				if (
					key.includes("image") ||
					key.includes("url") ||
					key.includes("document") ||
					key.includes("cropped")
				) {
					const side = nextSide ?? "front"
					if (side === "back" && !out.back) out.back = v
					if (side === "front" && !out.front) out.front = v
				}
			} else {
				walk(v, nextSide)
			}
		}
	}
	walk(json, null)
	return out
}

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	if (projectRef !== EXPECTED_PROJECT_REF) {
		throw new Error(
			`Refusing to run: expected qsign-prod project ${EXPECTED_PROJECT_REF}, got ${projectRef ?? "unknown"}`
		)
	}

	const { client, bucket } = s3ClientFromEnv()
	const pool = new Pool({
		connectionString: databaseUrl,
		max: 2,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	const results: RepairResult[] = []

	try {
		const { rows: candidates } = await pool.query<{
			user_id: string
			email: string
			name: string | null
			txn_id: string
			hv_transaction_id: string | null
			hv_results_json: unknown
			side: "front" | "back"
			file_id: string
			s3_key: string
			size_bytes: string
			mime: string | null
		}>(`
			WITH latest AS (
				SELECT cp.user_id,
				       u.email,
				       u.name,
				       cp.latest_hyperverge_txn_id AS txn_id,
				       ht.hv_transaction_id,
				       ht.hv_results_json,
				       ht.id_image_file_id AS front_id,
				       ht.id_image_back_file_id AS back_id
				FROM client_profiles cp
				JOIN users u ON u.id = cp.user_id AND u.deleted_at IS NULL
				JOIN hyperverge_transactions ht
				  ON ht.id = cp.latest_hyperverge_txn_id
				 AND ht.status = 'success'
				 AND ht.deleted_at IS NULL
				WHERE cp.latest_hyperverge_txn_id IS NOT NULL
			),
			files AS (
				SELECT l.user_id, l.email, l.name, l.txn_id, l.hv_transaction_id, l.hv_results_json,
				       'front'::text AS side, fo.id AS file_id, fo.s3_key, fo.size_bytes, fo.mime
				FROM latest l
				JOIN file_objects fo ON fo.id = l.front_id AND fo.deleted_at IS NULL AND fo.bucket = 'qlegal-kyc'
				UNION ALL
				SELECT l.user_id, l.email, l.name, l.txn_id, l.hv_transaction_id, l.hv_results_json,
				       'back'::text AS side, fo.id AS file_id, fo.s3_key, fo.size_bytes, fo.mime
				FROM latest l
				JOIN file_objects fo ON fo.id = l.back_id AND fo.deleted_at IS NULL AND fo.bucket = 'qlegal-kyc'
			)
			SELECT * FROM files
			ORDER BY email, side
		`)

		console.log(
			JSON.stringify({
				event: "scan_start",
				dryRun,
				projectRef,
				bucket,
				candidateSides: candidates.length,
			})
		)

		const existence = await mapPool(candidates, 20, async row => {
			const key = physicalKey(row.s3_key)
			const h = await head(client, bucket, key)
			return { row, key, h }
		})

		const missing: MissingSide[] = []
		for (const item of existence) {
			if (item.h.ok) continue
			missing.push({
				userId: item.row.user_id,
				email: item.row.email,
				name: item.row.name ?? "",
				txnId: item.row.txn_id,
				hvTransactionId: item.row.hv_transaction_id,
				hvResultsJson: item.row.hv_results_json,
				side: item.row.side,
				fileId: item.row.file_id,
				logicalKey: item.row.s3_key,
				sizeBytes: Number(item.row.size_bytes),
				mime: item.row.mime,
			})
		}

		console.log(JSON.stringify({ event: "scan_missing", missingCount: missing.length }))

		const allKycKeys = await listAllKycIdKeys(client, bucket)
		console.log(JSON.stringify({ event: "s3_index", kycKeyCount: allKycKeys.length }))

		let hvLogs:
			| {
					getKycLogs: (
						id: string,
						opts: { fresh?: boolean; needsImageUrls?: boolean; requireModules?: boolean }
					) => Promise<unknown>
			  }
			| null = null
		let extractIdImagesFromLogs: ((logs: unknown) => { front?: string; back?: string }) | null =
			null
		let fetchImageBufferFromUrl:
			| ((url: string) => Promise<{ buffer: Buffer; mime: string }>)
			| null = null
		let nestApp: { close: () => Promise<void> } | null = null

		async function ensureArtifacts() {
			if (extractIdImagesFromLogs && fetchImageBufferFromUrl) return
			if (!existsSync(resolve(__dirname, "../dist/services/hyperverge/hyperverge-kyc-artifacts.js"))) {
				throw new Error("Build the backend first (pnpm exec nest build) for HyperVerge fallback")
			}
			const artifacts = await import("../dist/services/hyperverge/hyperverge-kyc-artifacts.js")
			extractIdImagesFromLogs = artifacts.extractIdImagesFromLogs as typeof extractIdImagesFromLogs
			fetchImageBufferFromUrl = artifacts.fetchImageBufferFromUrl as typeof fetchImageBufferFromUrl
		}

		async function ensureHvLive() {
			await ensureArtifacts()
			if (hvLogs) return
			if (!existsSync(resolve(__dirname, "../dist/app.module.js"))) {
				throw new Error("Build the backend first (pnpm exec nest build) for HyperVerge fallback")
			}
			const { NestFactory } = await import("@nestjs/core")
			const { AppModule } = await import("../dist/app.module.js")
			const { HypervergeKycLogsService } = await import(
				"../dist/services/hyperverge/hyperverge-kyc-logs.service.js"
			)
			nestApp = await NestFactory.createApplicationContext(AppModule, {
				logger: ["error", "warn"],
			})
			hvLogs = nestApp.get(HypervergeKycLogsService) as typeof hvLogs
		}

		async function resolveImageUrl(item: MissingSide): Promise<{ url: string; source: string } | null> {
			await ensureArtifacts()
			const fromSnapshot = logsFromHvResultsJson(item.hvResultsJson)
			if (fromSnapshot) {
				const images = extractIdImagesFromLogs!(fromSnapshot)
				const url = item.side === "front" ? images.front : images.back
				if (url) return { url, source: "hv_results_json" }
			}
			const walked = imageUrlsFromSnapshotTree(item.hvResultsJson)
			const walkedUrl = item.side === "front" ? walked.front : walked.back
			if (walkedUrl) return { url: walkedUrl, source: "hv_results_json_walk" }
			if (!item.hvTransactionId?.trim()) return null
			await ensureHvLive()
			const logs = await hvLogs!.getKycLogs(item.hvTransactionId.trim(), {
				fresh: true,
				needsImageUrls: true,
				requireModules: true,
			})
			const images = extractIdImagesFromLogs!(logs)
			const url = item.side === "front" ? images.front : images.back
			if (!url) return null
			return { url, source: "hyperverge_live" }
		}

		for (const item of missing) {
			const targetKey = physicalKey(item.logicalKey)
			const targetBefore = await head(client, bucket, targetKey)
			if (targetBefore.ok) {
				results.push({
					email: item.email,
					side: item.side,
					fileId: item.fileId,
					method: "already_ok",
					detail: `size=${targetBefore.contentLength}`,
				})
				continue
			}

			const alternateKey = pickUniqueAlternate(allKycKeys, item)
			if (alternateKey) {
				console.log(
					JSON.stringify({
						event: dryRun ? "would_orphan_copy" : "orphan_copy",
						email: item.email,
						side: item.side,
						from: alternateKey,
						to: targetKey,
						ws: workspaceIdFromKey(item.logicalKey),
					})
				)
				if (!dryRun) {
					const sourceHead = await head(client, bucket, alternateKey)
					if (!sourceHead.ok) {
						results.push({
							email: item.email,
							side: item.side,
							fileId: item.fileId,
							method: "unrepaired",
							detail: `alternate vanished: ${alternateKey}`,
						})
						continue
					}
					const encodedSource = alternateKey.split("/").map(encodeURIComponent).join("/")
					await client.send(
						new CopyObjectCommand({
							Bucket: bucket,
							Key: targetKey,
							CopySource: `${bucket}/${encodedSource}`,
							ContentType: sourceHead.contentType || item.mime || "image/jpeg",
							MetadataDirective: "REPLACE",
						})
					)
					await pool.query(`UPDATE file_objects SET size_bytes = $2 WHERE id = $1`, [
						item.fileId,
						sourceHead.contentLength,
					])
					const after = await head(client, bucket, targetKey)
					if (!after.ok) {
						results.push({
							email: item.email,
							side: item.side,
							fileId: item.fileId,
							method: "unrepaired",
							detail: "orphan copy verify failed",
						})
						continue
					}
				}
				results.push({
					email: item.email,
					side: item.side,
					fileId: item.fileId,
					method: "orphan_copy",
					detail: alternateKey,
				})
				continue
			}

			// HyperVerge fallback (DB snapshot, then live Logs API)
			try {
				const resolved = await resolveImageUrl(item)
				if (!resolved) {
					results.push({
						email: item.email,
						side: item.side,
						fileId: item.fileId,
						method: "unrepaired",
						detail: "no alternate match and no hyperverge image url",
					})
					continue
				}
				console.log(
					JSON.stringify({
						event: dryRun ? "would_hyperverge_put" : "hyperverge_put",
						email: item.email,
						side: item.side,
						to: targetKey,
						source: resolved.source,
					})
				)
				if (!dryRun) {
					const fetched = await fetchImageBufferFromUrl!(resolved.url)
					await client.send(
						new PutObjectCommand({
							Bucket: bucket,
							Key: targetKey,
							Body: fetched.buffer,
							ContentType: fetched.mime || item.mime || "image/jpeg",
						})
					)
					await pool.query(`UPDATE file_objects SET size_bytes = $2 WHERE id = $1`, [
						item.fileId,
						fetched.buffer.byteLength,
					])
					const after = await head(client, bucket, targetKey)
					if (!after.ok) {
						results.push({
							email: item.email,
							side: item.side,
							fileId: item.fileId,
							method: "unrepaired",
							detail: "hyperverge put verify failed",
						})
						continue
					}
				}
				results.push({
					email: item.email,
					side: item.side,
					fileId: item.fileId,
					method: "hyperverge_put",
					detail: `${resolved.source}:${item.hvTransactionId ?? ""}`,
				})
			} catch (err) {
				results.push({
					email: item.email,
					side: item.side,
					fileId: item.fileId,
					method: "unrepaired",
					detail: err instanceof Error ? err.message : String(err),
				})
			}
		}

		if (nestApp) await nestApp.close()

		const summary = {
			event: "summary",
			dryRun,
			missingAtStart: missing.length,
			alreadyOk: results.filter(r => r.method === "already_ok").length,
			orphanCopy: results.filter(r => r.method === "orphan_copy").length,
			hypervergePut: results.filter(r => r.method === "hyperverge_put").length,
			unrepaired: results.filter(r => r.method === "unrepaired"),
			repaired: results.filter(
				r => r.method === "orphan_copy" || r.method === "hyperverge_put"
			),
		}
		console.log(JSON.stringify(summary, null, 2))

		if (!dryRun && missing.length > 0) {
			const stillMissing: Array<{ email: string; side: string; fileId: string }> = []
			for (const item of missing) {
				const h = await head(client, bucket, physicalKey(item.logicalKey))
				if (!h.ok) stillMissing.push({ email: item.email, side: item.side, fileId: item.fileId })
			}
			console.log(
				JSON.stringify({
					event: "final_verify",
					stillMissingCount: stillMissing.length,
					stillMissing,
				})
			)
		}
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
