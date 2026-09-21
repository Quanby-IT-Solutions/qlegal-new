import { readFileSync } from "node:fs"

import {
	detectImageMimeType,
	isUsableImageDataUrl,
	looksTextMangled,
	toImageDataUrl,
} from "./image-data-url"

const gif = (payload: Buffer = Buffer.alloc(0)) =>
	Buffer.concat([Buffer.from("GIF89a", "ascii"), payload])
const png = (payload: Buffer = Buffer.alloc(0)) =>
	Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), payload])
const jpeg = (payload: Buffer = Buffer.alloc(0)) =>
	Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), payload])

/** High-entropy filler so healthy images are not mistaken for mangled ones. */
const noise = (n: number) => Buffer.from(Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256))

describe("detectImageMimeType", () => {
	it("identifies GIF, which is what DocuSign actually returns for signatures", () => {
		expect(detectImageMimeType(gif(noise(64)))).toBe("image/gif")
		expect(detectImageMimeType(Buffer.from("GIF87a", "ascii"))).toBe("image/gif")
	})

	it("identifies PNG and JPEG", () => {
		expect(detectImageMimeType(png(noise(64)))).toBe("image/png")
		expect(detectImageMimeType(jpeg(noise(64)))).toBe("image/jpeg")
	})

	it("refuses anything it cannot positively identify", () => {
		expect(detectImageMimeType(Buffer.from("not an image at all"))).toBeNull()
		expect(detectImageMimeType(Buffer.alloc(0))).toBeNull()
		// An HTML error page served with a 200 must never be stored as a signature.
		expect(detectImageMimeType(Buffer.from("<html><body>error</body></html>"))).toBeNull()
	})
})

describe("looksTextMangled — the corruption that produced a black box", () => {
	it("flags a payload whose high bytes are overwhelmingly 0xFD", () => {
		// U+FFFD masked to a latin1 byte is 0xFD; a UTF-8 round trip leaves it everywhere.
		const mangled = Buffer.concat([
			Buffer.from("GIF89a", "ascii"),
			Buffer.from(Array.from({ length: 400 }, (_, i) => (i % 3 === 0 ? 0x41 : 0xfd))),
		])
		expect(looksTextMangled(mangled)).toBe(true)
	})

	it("does not flag a healthy image that merely contains some 0xFD bytes", () => {
		expect(looksTextMangled(gif(noise(2000)))).toBe(false)
	})

	it("does not flag pure ASCII, which has no high bytes to judge", () => {
		expect(looksTextMangled(Buffer.from("A".repeat(500), "ascii"))).toBe(false)
	})

	it("does not flag a payload too small to judge", () => {
		expect(looksTextMangled(Buffer.from([0xfd, 0xfd, 0xfd]))).toBe(false)
	})
})

describe("toImageDataUrl", () => {
	it("labels a GIF as image/gif, not image/png as the old code did", () => {
		const url = toImageDataUrl(gif(noise(64)))
		expect(url).toMatch(/^data:image\/gif;base64,/)
		expect(url).not.toContain("image/png")
	})

	it("round-trips the bytes unchanged", () => {
		const bytes = gif(noise(256))
		const url = toImageDataUrl(bytes)!
		expect(Buffer.from(url.split(",")[1]!, "base64").equals(bytes)).toBe(true)
	})

	it("returns null for a mangled capture rather than storing a broken image", () => {
		const mangled = Buffer.concat([
			Buffer.from("GIF89a", "ascii"),
			Buffer.from(Array.from({ length: 400 }, () => 0xfd)),
		])
		expect(toImageDataUrl(mangled)).toBeNull()
	})

	it("returns null for empty or unidentifiable input", () => {
		expect(toImageDataUrl(null)).toBeNull()
		expect(toImageDataUrl(undefined)).toBeNull()
		expect(toImageDataUrl(Buffer.alloc(0))).toBeNull()
		expect(toImageDataUrl(Buffer.from("nope"))).toBeNull()
	})

	describe("against the real capture that rendered black", () => {
		const path = `${process.env.QLEGAL_SIG_FIXTURE ?? ""}`
		const maybe = path && (() => {
			try {
				return readFileSync(path)
			} catch {
				return null
			}
		})()

		// Only runs when the captured artefact is available; the assertions above
		// cover the behaviour without it.
		;(maybe ? it : it.skip)("rejects it", () => {
			expect(toImageDataUrl(maybe as Buffer)).toBeNull()
		})
	})
})

describe("isUsableImageDataUrl — decides whether a stored row needs re-capture", () => {
	it("accepts a well-formed stored signature", () => {
		expect(isUsableImageDataUrl(toImageDataUrl(gif(noise(256))))).toBe(true)
	})

	it("rejects the corrupted shape written before the transport was fixed", () => {
		const mangled = Buffer.concat([
			Buffer.from("GIF89a", "ascii"),
			Buffer.from(Array.from({ length: 400 }, () => 0xfd)),
		])
		expect(isUsableImageDataUrl(`data:image/png;base64,${mangled.toString("base64")}`)).toBe(false)
	})

	it("rejects a payload whose bytes are not an image, however it is labelled", () => {
		const html = Buffer.from("<html>error</html>")
		expect(isUsableImageDataUrl(`data:image/gif;base64,${html.toString("base64")}`)).toBe(false)
	})

	it("rejects anything that is not a base64 data URL", () => {
		expect(isUsableImageDataUrl(null)).toBe(false)
		expect(isUsableImageDataUrl(undefined)).toBe(false)
		expect(isUsableImageDataUrl("")).toBe(false)
		expect(isUsableImageDataUrl("https://example.test/sig.png")).toBe(false)
		expect(isUsableImageDataUrl("data:image/gif,notbase64")).toBe(false)
		expect(isUsableImageDataUrl("data:image/gif;base64,")).toBe(false)
	})
})
