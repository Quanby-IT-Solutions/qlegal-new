import { COMPRESS_MIN_BYTES, shouldOptimizeForSigning } from "./should-optimize-for-signing"

const MB = 1024 * 1024

describe("shouldOptimizeForSigning", () => {
	it("shrinks a large scan bound for a signing provider", () => {
		// The case this exists for: a phone-camera scan of a short deed, far over DocuSign's
		// 25MB ceiling, which the platform used to accept and then refuse mid-session.
		expect(
			shouldOptimizeForSigning({
				purpose: "qs_original",
				mimetype: "application/pdf",
				sizeBytes: 40 * MB,
			})
		).toBe(true)
		expect(
			shouldOptimizeForSigning({
				purpose: "appointment_attachment",
				mimetype: "application/pdf",
				sizeBytes: 40 * MB,
			})
		).toBe(true)
	})

	it("leaves small documents alone", () => {
		// A text-based deed is under 2MB. Re-encoding it spends a round trip and image
		// quality to save nothing.
		expect(
			shouldOptimizeForSigning({
				purpose: "qs_original",
				mimetype: "application/pdf",
				sizeBytes: 2 * MB,
			})
		).toBe(false)
	})

	it("starts well below the signing limit, to leave room for the seal", () => {
		// Our own notarial certificate grows the file after this point, so the threshold
		// cannot sit at DocuSign's 25MB or a document could pass here and fail there.
		expect(COMPRESS_MIN_BYTES).toBeLessThan(25 * MB)
		expect(
			shouldOptimizeForSigning({
				purpose: "qs_original",
				mimetype: "application/pdf",
				sizeBytes: COMPRESS_MIN_BYTES,
			})
		).toBe(true)
	})

	it("never re-encodes a document that is not going to be signed", () => {
		// Compliance exports and analysis inputs never reach a provider. Re-encoding
		// somebody's evidence to save storage is not a trade this code may make.
		for (const purpose of ["compliance_export", "ai_analysis", "registry_pdf"] as const) {
			expect(
				shouldOptimizeForSigning({ purpose, mimetype: "application/pdf", sizeBytes: 40 * MB })
			).toBe(false)
		}
	})

	it("only touches PDFs", () => {
		// Word arrives here already converted; anything still not a PDF is not ours to
		// re-encode, and the optimiser would reject it anyway.
		expect(
			shouldOptimizeForSigning({
				purpose: "qs_original",
				mimetype: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
				sizeBytes: 40 * MB,
			})
		).toBe(false)
	})

	it("reads the mime type the way a real upload sends it", () => {
		// Multer hands over whatever the client set, casing and spacing included.
		expect(
			shouldOptimizeForSigning({
				purpose: "qs_original",
				mimetype: " Application/PDF ",
				sizeBytes: 40 * MB,
			})
		).toBe(true)
	})
})
