import { describe, expect, it, vi } from "vitest"

import {
	fetchOgPhoto,
	OG_PHOTO_MAX_BYTES,
	ogCacheControl,
	readCappedBody,
	resolveOgPhotoSource,
	sniffOgImageType,
} from "./og-photo"

const BACKEND = "http://backend.internal/api/v1"
const UUID = "0b9c1c1e-6a3f-4d35-9c2f-0d3b3f6f1a11"

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 1, 2])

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
