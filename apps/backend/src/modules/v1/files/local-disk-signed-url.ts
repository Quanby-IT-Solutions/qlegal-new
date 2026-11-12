import { createHmac, timingSafeEqual } from "node:crypto"
import { createReadStream, promises as fs } from "node:fs"
import * as path from "node:path"
import type { Readable } from "node:stream"

import type { QlegalFileBucket } from "./file-buckets"

/**
 * Used only when the raw `process.env.NODE_ENV` is exactly `development` and
 * LOCAL_DISK_SIGNING_SECRET is unset. The parsed env default of `development`
 * does not count. Callers must pass `process.env.NODE_ENV`, not `env.NODE_ENV`.
 */
export const LOCAL_DISK_SIGNING_DEV_SECRET = "dev-only-local-disk-signing-key"

const LOCAL_OBJECT_PATH = "/api/v1/files/local-object"
const SAFE_CONTENT_TYPE = /^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/

export class LocalDiskTokenError extends Error {
	constructor(readonly reason: "malformed" | "tampered" | "expired") {
		super(
			reason === "expired" ? "Local disk file link has expired" : "Local disk file link is invalid"
		)
	}
}

export class LocalDiskPathError extends Error {
	constructor(readonly reason: "invalid" | "not_found") {
		super(reason === "not_found" ? "Object not found in local disk storage" : "Invalid storage key")
	}
}

export function localDiskSigningSecret(
	nodeEnv: string | undefined,
	configured: string | undefined
): string {
	const secret = configured?.trim()
	if (secret) return secret
	if (nodeEnv === "development") return LOCAL_DISK_SIGNING_DEV_SECRET
	const label = nodeEnv === undefined ? "unset" : nodeEnv.trim() === "" ? "blank" : nodeEnv
	throw new Error(`LOCAL_DISK_SIGNING_SECRET is required when NODE_ENV is ${label}`)
}

/** Origin browsers use to reach this API. `BACKEND_PUBLIC_URL`, or loopback plus `PORT`. */
export function backendPublicUrl(env: {
	BACKEND_PUBLIC_URL?: string
	PORT?: number | string
}): string {
	const explicit = env.BACKEND_PUBLIC_URL?.trim()
	if (explicit) return explicit.replace(/\/+$/, "")
	const port = Number(env.PORT)
	return `http://127.0.0.1:${Number.isFinite(port) && port > 0 ? port : 3000}`
}

interface TokenPayload {
	b: QlegalFileBucket
	k: string
	e: number
	c?: string
}

function hmac(payloadPart: string, secret: string): string {
	return createHmac("sha256", secret).update(payloadPart).digest("base64url")
}

function signaturesMatch(received: string, expected: string): boolean {
	const left = Buffer.from(received)
	const right = Buffer.from(expected)
	if (left.length !== right.length) {
		timingSafeEqual(left, left)
		return false
	}
	return timingSafeEqual(left, right)
}

function assertSafeContentType(value: string | undefined): string | undefined {
	if (!value) return undefined
	if (!SAFE_CONTENT_TYPE.test(value)) {
		throw new LocalDiskTokenError("malformed")
	}
	return value
}

/**
 * Reject NUL, newlines, absolute paths, and any `..` segment before the path is resolved.
 * Percent-encoding is decoded once so `%2e%2e` is treated as `..`.
 */
export function assertSafeStorageKey(bucket: string, key: string): void {
	let decodedBucket = bucket
	let decodedKey = key
	try {
		decodedBucket = decodeURIComponent(bucket)
		decodedKey = decodeURIComponent(key)
	} catch {
		throw new LocalDiskPathError("invalid")
	}
	if (!decodedBucket || !decodedKey) throw new LocalDiskPathError("invalid")
	if (/[\0\r\n]/.test(decodedBucket) || /[\0\r\n]/.test(decodedKey)) {
		throw new LocalDiskPathError("invalid")
	}
	if (decodedBucket.includes("\\") || decodedKey.includes("\\")) {
		throw new LocalDiskPathError("invalid")
	}
	if (
		decodedBucket.startsWith("/") ||
		decodedKey.startsWith("/") ||
		/^[A-Za-z]:/.test(decodedBucket) ||
		/^[A-Za-z]:/.test(decodedKey)
	) {
		throw new LocalDiskPathError("invalid")
	}
	const segments = [...decodedBucket.split("/"), ...decodedKey.split("/")]
	if (segments.some(segment => segment === "" || segment === "." || segment === "..")) {
		throw new LocalDiskPathError("invalid")
	}
}

export function lexicalLocalDiskPath(rootDir: string, bucket: string, key: string): string {
	assertSafeStorageKey(bucket, key)
	const root = path.resolve(rootDir)
	const target = path.resolve(root, bucket, ...key.split("/"))
	const relative = path.relative(root, target)
	if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
		throw new LocalDiskPathError("invalid")
	}
	return target
}

/** Resolve the object and reject a symlink whose real path leaves the storage root. */
export async function resolveLocalDiskObjectPath(
	rootDir: string,
	bucket: string,
	key: string
): Promise<string> {
	const lexical = lexicalLocalDiskPath(rootDir, bucket, key)
	let rootReal: string
	try {
		rootReal = await fs.realpath(path.resolve(rootDir))
	} catch {
		throw new LocalDiskPathError("not_found")
	}
	let fileReal: string
	try {
		fileReal = await fs.realpath(lexical)
	} catch {
		throw new LocalDiskPathError("not_found")
	}
	const relative = path.relative(rootReal, fileReal)
	if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
		throw new LocalDiskPathError("invalid")
	}
	return fileReal
}

export function buildLocalDiskSignedGetUrl(args: {
	publicBaseUrl: string
	secret: string
	bucket: QlegalFileBucket
	key: string
	expiresSeconds: number
	responseContentType?: string
	now?: Date
}): string {
	if (!Number.isFinite(args.expiresSeconds) || args.expiresSeconds <= 0) {
		throw new LocalDiskTokenError("malformed")
	}
	assertSafeStorageKey(args.bucket, args.key)
	const contentType = assertSafeContentType(args.responseContentType)
	const now = args.now ?? new Date()
	const payload: TokenPayload = {
		b: args.bucket,
		k: args.key,
		e: Math.floor(now.getTime() / 1000) + Math.floor(args.expiresSeconds),
	}
	if (contentType) payload.c = contentType
	const payloadPart = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
	const token = `${payloadPart}.${hmac(payloadPart, args.secret)}`
	const base = args.publicBaseUrl.replace(/\/+$/, "")
	return `${base}${LOCAL_OBJECT_PATH}?token=${token}`
}

export function verifyLocalDiskGetToken(
	token: string,
	secret: string,
	now: Date = new Date()
): TokenPayload {
	const dot = token.lastIndexOf(".")
	if (dot <= 0 || dot === token.length - 1) throw new LocalDiskTokenError("malformed")
	const payloadPart = token.slice(0, dot)
	const signature = token.slice(dot + 1)
	if (!signaturesMatch(signature, hmac(payloadPart, secret))) {
		throw new LocalDiskTokenError("tampered")
	}
	let parsed: TokenPayload
	try {
		parsed = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as TokenPayload
	} catch {
		throw new LocalDiskTokenError("malformed")
	}
	if (
		typeof parsed?.b !== "string" ||
		typeof parsed.k !== "string" ||
		typeof parsed.e !== "number" ||
		!Number.isFinite(parsed.e)
	) {
		throw new LocalDiskTokenError("malformed")
	}
	if (parsed.e * 1000 <= now.getTime()) throw new LocalDiskTokenError("expired")
	assertSafeStorageKey(parsed.b, parsed.k)
	if (parsed.c !== undefined) assertSafeContentType(parsed.c)
	return parsed
}

async function readSidecarContentType(objectPath: string): Promise<string | undefined> {
	try {
		const raw = await fs.readFile(`${objectPath}.meta.json`, "utf8")
		const parsed = JSON.parse(raw) as { contentType?: unknown }
		if (typeof parsed.contentType === "string" && SAFE_CONTENT_TYPE.test(parsed.contentType)) {
			return parsed.contentType
		}
	} catch {
		// Missing or unreadable sidecar falls through to octet-stream.
	}
	return undefined
}

/** One `bytes=` range, or null when the header is absent or not a single range. */
export function byteRangeFromHeader(
	header: string | undefined,
	size: number
): { start: number; end: number } | null {
	if (!header || size <= 0) return null
	const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
	if (!match) return null
	const startText = match[1] ?? ""
	const endText = match[2] ?? ""
	if (!startText && !endText) return null
	if (!startText) {
		const suffix = Number(endText)
		if (!Number.isInteger(suffix) || suffix <= 0) return null
		return { start: Math.max(0, size - suffix), end: size - 1 }
	}
	const start = Number(startText)
	const end = endText ? Number(endText) : size - 1
	if (
		!Number.isInteger(start) ||
		!Number.isInteger(end) ||
		start < 0 ||
		start > end ||
		start >= size
	) {
		return null
	}
	return { start, end: Math.min(end, size - 1) }
}

export async function openLocalDiskObject(args: {
	rootDir: string
	token: string
	secret: string
	now?: Date
	rangeHeader?: string
}): Promise<{
	stream: Readable
	contentType: string
	contentLength: number
	totalLength: number
	statusCode: 200 | 206
	contentRange?: string
}> {
	const payload = verifyLocalDiskGetToken(args.token, args.secret, args.now)
	const objectPath = await resolveLocalDiskObjectPath(args.rootDir, payload.b, payload.k)
	const stats = await fs.stat(objectPath)
	const contentType =
		payload.c ?? (await readSidecarContentType(objectPath)) ?? "application/octet-stream"
	const range = byteRangeFromHeader(args.rangeHeader, stats.size)
	const start = range?.start ?? 0
	const end = range?.end ?? Math.max(0, stats.size - 1)
	return {
		stream: createReadStream(objectPath, stats.size === 0 ? undefined : { start, end }),
		contentType,
		contentLength: stats.size === 0 ? 0 : end - start + 1,
		totalLength: stats.size,
		statusCode: range ? 206 : 200,
		contentRange: range ? `bytes ${start}-${end}/${stats.size}` : undefined,
	}
}
