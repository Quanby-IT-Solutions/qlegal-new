import { describe, expect, it } from "vitest"

import { isAllowedSignatureImageFile, isHeicSignatureFile } from "./remove-signature-background"

describe("signature upload file guards", () => {
	it("accepts PNG and JPEG by type or extension", () => {
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.png", { type: "image/png" }))).toBe(true)
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.jpg", { type: "image/jpeg" }))).toBe(true)
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.JPG", { type: "" }))).toBe(true)
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.gif", { type: "image/gif" }))).toBe(false)
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.webp", { type: "image/webp" }))).toBe(false)
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.pdf", { type: "application/pdf" }))).toBe(
			false
		)
	})

	it("detects HEIC photos", () => {
		expect(isHeicSignatureFile(new File(["x"], "photo.heic", { type: "image/heic" }))).toBe(true)
		expect(isHeicSignatureFile(new File(["x"], "photo.HEIC", { type: "" }))).toBe(true)
		expect(isHeicSignatureFile(new File(["x"], "mark.png", { type: "image/png" }))).toBe(false)
	})
})
