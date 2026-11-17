/**
 * Photo for the share card (`/u/{id}/opengraph-image`).
 *
 * `users.image` is user-controlled (the profile form accepts any URL), and this fetch runs on our
 * server, so every rule here exists to stop it becoming a server-side request forgery or a way to
 * make the route slow, heavy or crashy. Every failure ends in the initials card, never an error.
 */

export const OG_PHOTO_TIMEOUT_MS = 2_000
export const OG_PHOTO_MAX_BYTES = 1024 * 1024
/** Longest side, in pixels, that is decoded for the card. A small file can still be a huge image. */
export const OG_PHOTO_MAX_DIMENSION = 4096

/**
 * External hosts a photo may come from. Today that is the Google OAuth avatar (the only external
 * host in `users.image`). Uploaded photos use `/api/v1/profile-photos/{uuid}`, which resolves to
 * our own backend and is not on this list. Add a host here only after checking it serves
 * JPEG/PNG without redirects.
 */
export const OG_PHOTO_ALLOWED_HOSTS: readonly string[] = ["lh3.googleusercontent.com"]

const PROFILE_PHOTO_PATH =
	/^\/api\/v1\/profile-photos\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

export type OgPhotoSource = { kind: "none" } | { kind: "fetch"; url: string }

/**
 * Decides whether and where to fetch. `photoUrl` is the DTO value: our public photo path or an
 * `https://` URL. `backendBase` is the Nest `/v1` base reachable from this server.
 */
export function resolveOgPhotoSource(
	photoUrl: string | null | undefined,
	backendBase: string
): OgPhotoSource {
	const value = photoUrl?.trim()
	if (!value) return { kind: "none" }

	if (value.startsWith("/")) {
		const match = PROFILE_PHOTO_PATH.exec(value)
		if (!match) return { kind: "none" }
		return { kind: "fetch", url: `${backendBase.replace(/\/$/, "")}/profile-photos/${match[1]}` }
	}

	let url: URL
	try {
		url = new URL(value)
	} catch {
		return { kind: "none" }
	}
	if (url.protocol !== "https:") return { kind: "none" }
	if (url.username || url.password) return { kind: "none" }
	if (url.port && url.port !== "443") return { kind: "none" }
	if (!OG_PHOTO_ALLOWED_HOSTS.includes(url.hostname.toLowerCase())) return { kind: "none" }
	return { kind: "fetch", url: url.toString() }
}

export type OgImageType = "image/jpeg" | "image/png"

/** The file's own first bytes decide, not the header the server sent. */
export function sniffOgImageType(bytes: Uint8Array): OgImageType | null {
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return "image/jpeg"
	}
	if (
		bytes.length >= 4 &&
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47
	) {
		return "image/png"
	}
	return null
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/**
 * Width and height from the file header alone, without decoding: the PNG IHDR chunk, or the first
 * JPEG start-of-frame segment. Returns null for anything that does not parse, which callers treat
 * as a rejection. This runs before the bytes reach the renderer, so a 1 MB decompression bomb
 * (tiny file, enormous canvas) never gets decoded.
 */
export function readOgImageDimensions(
	bytes: Uint8Array,
	type: OgImageType
): { width: number; height: number } | null {
	if (type === "image/png") {
		// 8-byte signature, then the IHDR chunk: length(4) "IHDR"(4) width(4) height(4).
		if (bytes.length < 24) return null
		if (!PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) return null
		if (String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!) !== "IHDR") return null
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
		return { width: view.getUint32(16), height: view.getUint32(20) }
	}

	// JPEG: walk the marker segments until a start-of-frame (SOF0-15, not DHT/JPG/DAC).
	if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	let offset = 2
	while (offset + 4 <= bytes.length) {
		if (bytes[offset] !== 0xff) return null
		let marker = bytes[offset + 1]!
		// Fill bytes: any number of 0xFF may precede a marker.
		while (marker === 0xff && offset + 2 < bytes.length) {
			offset += 1
			marker = bytes[offset + 1]!
		}
		offset += 2
		// Standalone markers have no length: TEM, RSTn, SOI, EOI.
		if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) continue
		if (offset + 2 > bytes.length) return null
		const length = view.getUint16(offset)
		if (length < 2) return null
		const isFrame =
			marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
		if (isFrame) {
			// length(2) precision(1) height(2) width(2)
			if (offset + 7 > bytes.length) return null
			return { height: view.getUint16(offset + 3), width: view.getUint16(offset + 5) }
		}
		// Entropy-coded data follows SOS: no frame header after it.
		if (marker === 0xda) return null
		offset += length
	}
	return null
}

function normalizeContentType(header: string | null): string {
	return (header ?? "").split(";")[0]!.trim().toLowerCase()
}

/** Reads at most `maxBytes`; returns null (and cancels the stream) as soon as it is exceeded. */
export async function readCappedBody(
	response: Pick<Response, "body">,
	maxBytes: number
): Promise<Uint8Array | null> {
	const reader = response.body?.getReader()
	if (!reader) return null
	const chunks: Uint8Array[] = []
	let total = 0
	for (;;) {
		const { done, value } = await reader.read()
		if (done) break
		total += value.byteLength
		if (total > maxBytes) {
			await reader.cancel().catch(() => undefined)
			return null
		}
		chunks.push(value)
	}
	const out = new Uint8Array(total)
	let offset = 0
	for (const chunk of chunks) {
		out.set(chunk, offset)
		offset += chunk.byteLength
	}
	return out
}

export type OgPhotoResult =
	/** There was nothing to fetch (no photo, or a URL we never fetch). Cached like a success. */
	| { status: "none" }
	| { status: "ok"; dataUrl: string }
	/** A fetch was attempted and failed. The card is cached only briefly so it can recover. */
	| { status: "failed"; reason: string }

export async function fetchOgPhoto(
	source: OgPhotoSource,
	options: { fetchImpl?: typeof fetch; timeoutMs?: number; maxBytes?: number } = {}
): Promise<OgPhotoResult> {
	if (source.kind === "none") return { status: "none" }
	const fetchImpl = options.fetchImpl ?? fetch
	const maxBytes = options.maxBytes ?? OG_PHOTO_MAX_BYTES
	const controller = new AbortController()
	// One budget for the request and the body read together.
	const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? OG_PHOTO_TIMEOUT_MS)
	try {
		const response = await fetchImpl(source.url, {
			redirect: "manual",
			signal: controller.signal,
			cache: "no-store",
			headers: { accept: "image/jpeg,image/png" },
		})
		if (response.status >= 300 && response.status < 400)
			return { status: "failed", reason: "redirect" }
		if (!response.ok) return { status: "failed", reason: `status-${response.status}` }

		const type = normalizeContentType(response.headers.get("content-type"))
		if (type !== "image/jpeg" && type !== "image/png") return { status: "failed", reason: "type" }

		const declared = Number(response.headers.get("content-length"))
		if (Number.isFinite(declared) && declared > maxBytes)
			return { status: "failed", reason: "size" }

		if (!response.body) return { status: "failed", reason: "no-body" }
		const bytes = await readCappedBody(response, maxBytes)
		if (!bytes) return { status: "failed", reason: "size" }
		const sniffed = sniffOgImageType(bytes)
		if (!sniffed || sniffed !== type) return { status: "failed", reason: "signature" }

		const dimensions = readOgImageDimensions(bytes, sniffed)
		if (
			!dimensions ||
			dimensions.width < 1 ||
			dimensions.height < 1 ||
			dimensions.width > OG_PHOTO_MAX_DIMENSION ||
			dimensions.height > OG_PHOTO_MAX_DIMENSION
		) {
			return { status: "failed", reason: "dimensions" }
		}

		return {
			status: "ok",
			dataUrl: `data:${sniffed};base64,${Buffer.from(bytes).toString("base64")}`,
		}
	} catch (error) {
		const aborted = error instanceof Error && error.name === "AbortError"
		return { status: "failed", reason: aborted ? "timeout" : "network" }
	} finally {
		clearTimeout(timer)
	}
}

/** `Cache-Control` for the card: a transient failure must not stick for an hour. */
export function ogCacheControl(result: OgPhotoResult["status"] | "ineligible"): string {
	if (result === "failed") return "public, max-age=60, s-maxage=60"
	if (result === "ineligible") return "public, max-age=60, s-maxage=60"
	return "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"
}
