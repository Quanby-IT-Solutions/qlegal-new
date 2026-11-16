import { describe, expect, it, vi } from "vitest"

import {
	fetchOgPhoto,
	OG_PHOTO_MAX_BYTES,
	OG_PHOTO_MAX_DIMENSION,
	ogCacheControl,
	readCappedBody,
	readOgImageDimensions,
	resolveOgPhotoSource,
	sniffOgImageType,
} from "./og-photo"

const BACKEND = "http://backend.internal/api/v1"
const UUID = "0b9c1c1e-6a3f-4d35-9c2f-0d3b3f6f1a11"

/** A PNG header (signature + IHDR) declaring `width` x `height`. Enough for the dimension read. */
function pngOf(width: number, height: number, extra = 8) {
	const out = new Uint8Array(33 + extra)
	out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
	const view = new DataView(out.buffer)
	view.setUint32(8, 13)
	out.set([0x49, 0x48, 0x44, 0x52], 12)
	view.setUint32(16, width)
	view.setUint32(20, height)
	out.set([8, 6, 0, 0, 0], 24)
	return out
}

/** A JPEG with an APP0 segment, then a baseline SOF0 declaring `width` x `height`. */
function jpegOf(width: number, height: number, sof = 0xc0) {
	return Uint8Array.from([
		0xff,
		0xd8,
		0xff,
		0xe0,
		0x00,
		0x10,
		0x4a,
		0x46,
		0x49,
		0x46,
		0x00,
		0x01,
		0x01,
		0x00,
		0x00,
		0x01,
		0x00,
		0x01,
		0x00,
		0x00,
		0xff,
		sof,
		0x00,
		0x11,
		0x08,
		height >> 8,
		height & 0xff,
		width >> 8,
		width & 0xff,
		0x03,
		0x01,
		0x22,
		0x00,
		0x02,
		0x11,
		0x01,
		0x03,
		0x11,
		0x01,
		0xff,
		0xda,
		0x00,
		0x08,
		0x01,
		0x01,
		0x00,
		0x00,
		0x3f,
		0x00,
	])
}

const JPEG = jpegOf(200, 200)
const PNG = pngOf(200, 200)

function bodyOf(bytes: Uint8Array) {
	return new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(bytes)
			controller.close()
		},
	})
}

function imageResponse(
	bytes: Uint8Array,
	init: { type?: string; status?: number; headers?: Record<string, string> } = {}
) {
	return new Response(bodyOf(bytes), {
		status: init.status ?? 200,
		headers: { "content-type": init.type ?? "image/jpeg", ...init.headers },
	})
}

describe("resolveOgPhotoSource", () => {
	it("fetches our own photo route from the backend, not through the public site", () => {
		expect(resolveOgPhotoSource(`/api/v1/profile-photos/${UUID}`, BACKEND)).toEqual({
			kind: "fetch",
			url: `${BACKEND}/profile-photos/${UUID}`,
		})
	})

	it("fetches nothing when there is no photo", () => {
		expect(resolveOgPhotoSource(null, BACKEND)).toEqual({ kind: "none" })
		expect(resolveOgPhotoSource("  ", BACKEND)).toEqual({ kind: "none" })
	})

	it("allows the Google avatar host over https only", () => {
		expect(
			resolveOgPhotoSource("https://lh3.googleusercontent.com/a/abc=s96-c", BACKEND).kind
		).toBe("fetch")
		expect(resolveOgPhotoSource("http://lh3.googleusercontent.com/a/abc", BACKEND).kind).toBe(
			"none"
		)
	})

	it.each([
		"https://evil.example.com/a.png",
		"https://lh3.googleusercontent.com.evil.example/a.png",
		"https://user:pw@lh3.googleusercontent.com/a.png",
		"https://lh3.googleusercontent.com:8443/a.png",
		"https://127.0.0.1/a.png",
		"https://169.254.169.254/latest/meta-data",
		"https://localhost/a.png",
		"https://[::1]/a.png",
		"file:///etc/passwd",
		`java${"script"}:alert(1)`,
		"not a url",
		"/api/v1/profile-photos/not-a-uuid",
		`/api/v1/profile-photos/${UUID}/../../internal`,
		"/api/v1/internal/secrets",
		"//evil.example.com/a.png",
	])("never fetches %s", value => {
		expect(resolveOgPhotoSource(value, BACKEND)).toEqual({ kind: "none" })
	})
})

describe("sniffOgImageType", () => {
	it("recognises JPEG and PNG by their first bytes", () => {
		expect(sniffOgImageType(JPEG)).toBe("image/jpeg")
		expect(sniffOgImageType(PNG)).toBe("image/png")
	})
	it("rejects WebP, GIF, SVG and junk", () => {
		expect(sniffOgImageType(new TextEncoder().encode("RIFF....WEBPVP8 "))).toBeNull()
		expect(sniffOgImageType(new TextEncoder().encode("GIF89a"))).toBeNull()
		expect(sniffOgImageType(new TextEncoder().encode("<svg xmlns="))).toBeNull()
		expect(sniffOgImageType(new Uint8Array())).toBeNull()
	})
})

describe("readOgImageDimensions", () => {
	it("reads a PNG IHDR", () => {
		expect(readOgImageDimensions(pngOf(640, 480), "image/png")).toEqual({ width: 640, height: 480 })
	})
	it("reads a JPEG SOF, baseline and progressive", () => {
		expect(readOgImageDimensions(jpegOf(640, 480), "image/jpeg")).toEqual({
			width: 640,
			height: 480,
		})
		expect(readOgImageDimensions(jpegOf(1200, 900, 0xc2), "image/jpeg")).toEqual({
			width: 1200,
			height: 900,
		})
	})
	it("skips DHT (0xC4) and DAC (0xCC), which look like frame markers but are not", () => {
		const dht = [0xff, 0xc4, 0x00, 0x04, 0x00, 0x00]
		const jpeg = jpegOf(320, 240)
		const withDht = new Uint8Array([...jpeg.slice(0, 2), ...dht, ...jpeg.slice(2)])
		expect(readOgImageDimensions(withDht, "image/jpeg")).toEqual({ width: 320, height: 240 })
	})
	it("returns null for junk, a bad signature or a lying segment length", () => {
		expect(readOgImageDimensions(new Uint8Array(), "image/png")).toBeNull()
		expect(readOgImageDimensions(new Uint8Array(40), "image/png")).toBeNull()
		expect(
			readOgImageDimensions(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff]), "image/jpeg")
		).toBeNull()
		expect(
			readOgImageDimensions(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01]), "image/jpeg")
		).toBeNull()
		expect(readOgImageDimensions(Uint8Array.from([0xff, 0xd8]), "image/jpeg")).toBeNull()
	})
})

describe("readCappedBody", () => {
	it("returns the bytes when under the cap", async () => {
		const out = await readCappedBody(new Response(bodyOf(JPEG)), 100)
		expect(Array.from(out ?? [])).toEqual(Array.from(JPEG))
	})
	it("gives up as soon as the cap is passed", async () => {
		const out = await readCappedBody(new Response(bodyOf(new Uint8Array(50))), 10)
		expect(out).toBeNull()
	})
})

describe("fetchOgPhoto", () => {
	const source = { kind: "fetch", url: "https://lh3.googleusercontent.com/a/x" } as const

	it("does not request anything for a none source", async () => {
		const fetchImpl = vi.fn()
		expect(await fetchOgPhoto({ kind: "none" }, { fetchImpl })).toEqual({ status: "none" })
		expect(fetchImpl).not.toHaveBeenCalled()
	})

	it("returns a data URL for a real JPEG and never follows redirects", async () => {
		const fetchImpl = vi.fn().mockResolvedValue(imageResponse(JPEG))
		const result = await fetchOgPhoto(source, { fetchImpl })
		expect(result.status).toBe("ok")
		expect(result.status === "ok" && result.dataUrl.startsWith("data:image/jpeg;base64,")).toBe(
			true
		)
		expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({ redirect: "manual" })
	})

	it("accepts a PNG", async () => {
		const result = await fetchOgPhoto(source, {
			fetchImpl: vi.fn().mockResolvedValue(imageResponse(PNG, { type: "image/png" })),
		})
		expect(result.status).toBe("ok")
	})

	it.each([
		[
			"a redirect",
			new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }),
			"redirect",
		],
		["a 500", new Response("no", { status: 500 }), "status-500"],
		["an SVG content type", imageResponse(JPEG, { type: "image/svg+xml" }), "type"],
		["a WebP content type", imageResponse(JPEG, { type: "image/webp" }), "type"],
		[
			"a JPEG header over HTML bytes",
			imageResponse(new TextEncoder().encode("<html>"), {}),
			"signature",
		],
		["a PNG header over JPEG bytes", imageResponse(JPEG, { type: "image/png" }), "signature"],
		[
			"a PNG wider than 4096 px",
			imageResponse(pngOf(OG_PHOTO_MAX_DIMENSION + 1, 100), { type: "image/png" }),
			"dimensions",
		],
		[
			"a PNG taller than 4096 px",
			imageResponse(pngOf(100, OG_PHOTO_MAX_DIMENSION + 1), { type: "image/png" }),
			"dimensions",
		],
		[
			"a PNG 65535 px on a side",
			imageResponse(pngOf(65535, 65535), { type: "image/png" }),
			"dimensions",
		],
		["a PNG of zero width", imageResponse(pngOf(0, 100), { type: "image/png" }), "dimensions"],
		[
			"a PNG that is truncated before its dimensions",
			imageResponse(PNG.slice(0, 14), { type: "image/png" }),
			"dimensions",
		],
		[
			"a JPEG wider than 4096 px",
			imageResponse(jpegOf(OG_PHOTO_MAX_DIMENSION + 1, 100)),
			"dimensions",
		],
		[
			"a JPEG taller than 4096 px",
			imageResponse(jpegOf(100, OG_PHOTO_MAX_DIMENSION + 1)),
			"dimensions",
		],
		["a progressive JPEG 20000 px wide", imageResponse(jpegOf(20000, 100, 0xc2)), "dimensions"],
		[
			"a JPEG with no frame header",
			imageResponse(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])),
			"dimensions",
		],
		[
			"a Content-Length over the cap",
			imageResponse(JPEG, { headers: { "content-length": String(OG_PHOTO_MAX_BYTES + 1) } }),
			"size",
		],
		[
			"a body over the cap with no Content-Length",
			imageResponse(new Uint8Array(OG_PHOTO_MAX_BYTES + 5)),
			"size",
		],
	])("falls back for %s", async (_label, response, reason) => {
		const result = await fetchOgPhoto(source, { fetchImpl: vi.fn().mockResolvedValue(response) })
		expect(result).toEqual({ status: "failed", reason })
	})

	it("accepts an image exactly at the limit", async () => {
		const side = OG_PHOTO_MAX_DIMENSION
		for (const response of [
			imageResponse(pngOf(side, side), { type: "image/png" }),
			imageResponse(jpegOf(side, side)),
		]) {
			const result = await fetchOgPhoto(source, { fetchImpl: vi.fn().mockResolvedValue(response) })
			expect(result.status).toBe("ok")
		}
	})

	it("says the body is missing, not that it is too big", async () => {
		const result = await fetchOgPhoto(source, {
			fetchImpl: vi
				.fn()
				.mockResolvedValue(
					new Response(null, { status: 200, headers: { "content-type": "image/jpeg" } })
				),
		})
		expect(result).toEqual({ status: "failed", reason: "no-body" })
	})

	it("falls back when the network throws", async () => {
		const result = await fetchOgPhoto(source, {
			fetchImpl: vi.fn().mockRejectedValue(new Error("ECONNRESET")),
		})
		expect(result).toEqual({ status: "failed", reason: "network" })
	})

	it("falls back on timeout", async () => {
		const fetchImpl = vi.fn(
			(_url: string, init?: RequestInit) =>
				new Promise<Response>((_resolve, reject) => {
					init?.signal?.addEventListener("abort", () =>
						reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
					)
				})
		)
		const result = await fetchOgPhoto(source, {
			fetchImpl: fetchImpl as unknown as typeof fetch,
			timeoutMs: 20,
		})
		expect(result).toEqual({ status: "failed", reason: "timeout" })
	})
})

describe("ogCacheControl", () => {
	it("caches a success for an hour and a failure for a minute", () => {
		expect(ogCacheControl("ok")).toContain("max-age=3600")
		expect(ogCacheControl("none")).toContain("max-age=3600")
		expect(ogCacheControl("failed")).toBe("public, max-age=60, s-maxage=60")
		expect(ogCacheControl("ineligible")).toBe("public, max-age=60, s-maxage=60")
	})
})
