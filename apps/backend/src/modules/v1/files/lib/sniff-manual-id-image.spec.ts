import { sniffManualIdImageMime } from "./sniff-manual-id-image"

describe("sniffManualIdImageMime", () => {
	it("recognises JPEG, PNG and WebP by their bytes", () => {
		expect(sniffManualIdImageMime(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg")
		expect(
			sniffManualIdImageMime(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
		).toBe("image/png")
		expect(sniffManualIdImageMime(Buffer.from("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "))).toBe(
			"image/webp"
		)
	})

	it("refuses PDFs, SVG and short or unknown input", () => {
		expect(sniffManualIdImageMime(Buffer.from("%PDF-1.7"))).toBeNull()
		expect(sniffManualIdImageMime(Buffer.from("<svg xmlns="))).toBeNull()
		expect(sniffManualIdImageMime(Uint8Array.from([0xff, 0xd8]))).toBeNull()
		expect(sniffManualIdImageMime(Buffer.from("RIFF\u0000\u0000\u0000\u0000WAVE"))).toBeNull()
	})
})
