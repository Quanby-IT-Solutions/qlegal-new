import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

/**
 * SHA-256 freeze of the in-process signing engine (QUA-728 / decision D3).
 *
 * Hash raw bytes, with one exception for Windows checkouts. `core.autocrlf` may
 * rewrite text files to CRLF in the working tree. Text files (`.ts` and any other
 * non-binary file) have CRLF pairs normalized to LF before hashing, so that
 * checkout does not false-fail the drift spec. PDFs and other binary files are
 * hashed as raw bytes and are not rewritten. Lone CR bytes are left unchanged.
 *
 * This module does not import env.config.
 */

export const ENGINE_FREEZE_MANIFEST_PATH =
	"apps/backend/src/common/signing/engine-freeze.manifest.json"

export const ENGINE_FREEZE_SOURCE_SHA = "675fd19480a073aca76ade9e6221bd2bc2918e73"

export const ENGINE_FREEZE_MIRROR_INSTRUCTION =
	"Mirror this change in qsign-api src/engine/ and bump the manifest with `pnpm --filter @repo/backend engine:manifest`."

export const ENGINE_FREEZE_ICC_PROFILE = "apps/backend/assets/pdfa/sRGB2014.icc"

export const ENGINE_FREEZE_SOURCE_SHA_USAGE =
	"Pass --source-sha <40-character qsign-api commit> on the first run."

export const ENGINE_FREEZE_SOURCE_SHA_INVALID =
	"--source-sha must be the 40-character qsign-api commit"

const HOST_SEAL_FILES = [
	"apps/backend/src/common/signing/pdf-limits.ts",
	"apps/backend/src/common/signing/seal.provider.ts",
	"apps/backend/src/common/signing/pades-ltv.service.ts",
	"apps/backend/src/modules/v1/qsign-signing/qsign-notarize-package.ts",
] as const

const BINARY_EXTENSIONS = new Set([
	".pdf",
	".png",
	".jpg",
	".jpeg",
	".gif",
	".webp",
	".ico",
	".woff",
	".woff2",
	".ttf",
	".otf",
	".zip",
	".gz",
	".wasm",
	".bin",
	".p12",
	".pfx",
	".icc",
])

const TEXT_EXTENSIONS = new Set([
	".ts",
	".tsx",
	".mts",
	".cts",
	".js",
	".jsx",
	".mjs",
	".cjs",
	".json",
	".md",
	".txt",
	".yml",
	".yaml",
	".html",
	".css",
	".svg",
])

const SPEC_FILE = /\.(spec|test)\.[cm]?tsx?$/

export type EngineFreezeFile = {
	path: string
	sha256: string
}

export type EngineFreezeManifest = {
	sourceSha: string
	algorithm: "sha256"
	files: EngineFreezeFile[]
}

export type EngineFreezeDriftKind = "added" | "removed" | "modified"

export type EngineFreezeDrift = {
	kind: EngineFreezeDriftKind
	path: string
}

export function findRepoRoot(start: string): string {
	let dir = path.resolve(start)
	for (let i = 0; i < 8; i++) {
		if (
			existsSync(path.join(dir, "pnpm-workspace.yaml")) &&
			existsSync(path.join(dir, "packages", "signing"))
		) {
			return dir
		}
		const parent = path.dirname(dir)
		if (parent === dir) break
		dir = parent
	}
	throw new Error("engine freeze could not find the repo root")
}

/** True when the file is hashed as raw bytes. PDFs always take this path. */
export function engineFreezeHashesRaw(filePath: string, bytes: Buffer): boolean {
	const ext = path.extname(filePath).toLowerCase()
	if (ext === ".pdf" || BINARY_EXTENSIONS.has(ext)) return true
	if (TEXT_EXTENSIONS.has(ext)) return false
	return bytes.includes(0)
}

const LF = Buffer.from([0x0a])

/** Replace each CRLF pair with one LF. Other bytes, including a lone CR, stay as they are. */
export function normalizeCrlfToLf(bytes: Buffer): Buffer {
	if (!bytes.includes(0x0d)) return bytes
	const parts: Buffer[] = []
	let start = 0
	for (let i = 0; i < bytes.length; i++) {
		const byte = bytes[i]
		const next = bytes[i + 1]
		if (byte === 0x0d && next === 0x0a) {
			parts.push(bytes.subarray(start, i), LF)
			start = i + 2
			i++
		}
	}
	parts.push(bytes.subarray(start))
	return Buffer.concat(parts)
}

export function hashEngineBytes(filePath: string, bytes: Buffer): string {
	const payload = engineFreezeHashesRaw(filePath, bytes) ? bytes : normalizeCrlfToLf(bytes)
	return createHash("sha256").update(payload).digest("hex")
}

export function hashEngineFile(absolutePath: string): string {
	return hashEngineBytes(absolutePath, readFileSync(absolutePath))
}

export function collectEngineFreezePaths(repoRoot: string): string[] {
	const paths = new Set<string>()
	const signingSrc = path.join(repoRoot, "packages", "signing", "src")
	if (existsSync(signingSrc)) {
		for (const absolute of walkFiles(signingSrc)) {
			if (SPEC_FILE.test(absolute)) continue
			paths.add(toRepoPath(repoRoot, absolute))
		}
	}

	const pdfaDir = path.join(repoRoot, "apps", "backend", "src", "common", "signing", "pdfa")
	if (existsSync(pdfaDir)) {
		for (const entry of readdirSync(pdfaDir, { withFileTypes: true })) {
			if (!entry.isFile() || !entry.name.endsWith(".ts")) continue
			paths.add(`apps/backend/src/common/signing/pdfa/${entry.name}`)
		}
	}

	for (const relative of HOST_SEAL_FILES) {
		if (existsSync(path.join(repoRoot, relative))) paths.add(relative)
	}

	if (existsSync(path.join(repoRoot, ENGINE_FREEZE_ICC_PROFILE))) {
		paths.add(ENGINE_FREEZE_ICC_PROFILE)
	}

	return [...paths].sort(comparePath)
}

export function readEngineFreezeManifest(absolutePath: string): EngineFreezeManifest {
	let parsed: unknown
	try {
		parsed = JSON.parse(readFileSync(absolutePath, "utf8")) as unknown
	} catch {
		throw new Error(`engine freeze manifest is unreadable: ${ENGINE_FREEZE_MANIFEST_PATH}`)
	}
	if (!isManifest(parsed)) {
		throw new Error(`engine freeze manifest is unreadable: ${ENGINE_FREEZE_MANIFEST_PATH}`)
	}
	return parsed
}

export function compareEngineFreeze(
	repoRoot: string,
	manifest: EngineFreezeManifest
): EngineFreezeDrift[] {
	const listed = new Map<string, string>()
	for (const file of manifest.files) {
		if (!listed.has(file.path)) listed.set(file.path, file.sha256)
	}

	const drifts: EngineFreezeDrift[] = []
	for (const relative of collectEngineFreezePaths(repoRoot)) {
		const expected = listed.get(relative)
		listed.delete(relative)
		if (expected === undefined) {
			drifts.push({ kind: "added", path: relative })
			continue
		}
		const actual = hashEngineFile(path.join(repoRoot, relative))
		if (actual !== expected) drifts.push({ kind: "modified", path: relative })
	}
	for (const relative of listed.keys()) drifts.push({ kind: "removed", path: relative })
	drifts.sort((a, b) => comparePath(a.path, b.path) || comparePath(a.kind, b.kind))
	return drifts
}

export function formatEngineFreezeDrift(drifts: EngineFreezeDrift[]): string {
	const lines = drifts.map(drift => `engine freeze drift: ${drift.path} (${drift.kind})`)
	lines.push(ENGINE_FREEZE_MIRROR_INSTRUCTION)
	return lines.join("\n")
}

export function loadEngineFreezeDrifts(repoRoot: string): EngineFreezeDrift[] {
	const manifestPath = path.join(repoRoot, ENGINE_FREEZE_MANIFEST_PATH)
	return compareEngineFreeze(repoRoot, readEngineFreezeManifest(manifestPath))
}

function walkFiles(directory: string): string[] {
	const found: string[] = []
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const absolute = path.join(directory, entry.name)
		if (entry.isDirectory()) found.push(...walkFiles(absolute))
		else if (entry.isFile()) found.push(absolute)
	}
	return found
}

function toRepoPath(repoRoot: string, absolute: string): string {
	return path.relative(repoRoot, absolute).split(path.sep).join("/")
}

function comparePath(a: string, b: string): number {
	if (a < b) return -1
	if (a > b) return 1
	return 0
}

function isManifest(value: unknown): value is EngineFreezeManifest {
	if (typeof value !== "object" || value === null) return false
	const record = value as { sourceSha?: unknown; algorithm?: unknown; files?: unknown }
	if (typeof record.sourceSha !== "string" || record.algorithm !== "sha256") return false
	if (!Array.isArray(record.files)) return false
	return record.files.every(file => {
		if (typeof file !== "object" || file === null) return false
		const entry = file as { path?: unknown; sha256?: unknown }
		return typeof entry.path === "string" && typeof entry.sha256 === "string"
	})
}
