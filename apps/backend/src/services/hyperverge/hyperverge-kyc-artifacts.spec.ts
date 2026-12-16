import {
	buildOcrJsonFromLogs,
	extractIdImagesFromLogs,
	extractKycAuditSignals,
	extractSelfieImageUrlFromLogs,
	inferIdSideFromModuleName,
	pickBestIdImageUrlFromModule,
	sniffImageMimeFromBuffer,
} from "./hyperverge-kyc-artifacts"

describe("hyperverge-kyc-artifacts", () => {
	describe("inferIdSideFromModuleName", () => {
		it("detects front and back modules", () => {
			expect(inferIdSideFromModuleName("ID Card Validation front")).toBe("front")
			expect(inferIdSideFromModuleName("ID Card Validation back")).toBe("back")
		})

		it("maps passport to front-only", () => {
			expect(inferIdSideFromModuleName("Passport Validation")).toBe("front")
		})
	})

	describe("pickBestIdImageUrlFromModule", () => {
		it("prefers cropped document image URLs", () => {
			const url = pickBestIdImageUrlFromModule({
				selfieImage: "https://hv.example/selfie.jpg",
				documentImage: "https://hv.example/doc.jpg",
				croppedDocumentImage: "https://hv.example/cropped.jpg",
			})
			expect(url).toBe("https://hv.example/cropped.jpg")
		})
	})

	describe("extractIdImagesFromLogs", () => {
		it("extracts front and back URLs from ID modules", () => {
			const logs = {
				status: "success",
				result: {
					results: [
						{
							module: "ID Card Validation front",
							croppedDocumentImage: "https://hv.example/front.jpg",
							fieldsExtracted: { fullName: "JANE DOE" },
						},
						{
							module: "ID Card Validation back",
							croppedDocumentImage: "https://hv.example/back.jpg",
							fieldsExtracted: { address: "123 Main" },
						},
					],
				},
			}
			expect(extractIdImagesFromLogs(logs)).toEqual({
				front: "https://hv.example/front.jpg",
				back: "https://hv.example/back.jpg",
			})
		})

		it("extracts front-only for passport workflows", () => {
			const logs = {
				status: "success",
				result: {
					results: [
						{
							module: "Passport Validation",
							documentImage: "https://hv.example/passport.jpg",
							fieldsExtracted: { fullName: "JOHN DOE" },
						},
					],
				},
			}
			expect(extractIdImagesFromLogs(logs)).toEqual({
				front: "https://hv.example/passport.jpg",
			})
		})
	})

	describe("buildOcrJsonFromLogs", () => {
		it("builds structured OCR payload without image URLs", () => {
			const logs = {
				status: "success",
				result: {
					userDetails: { doe: "2035-08-13" },
					results: [
						{
							module: "ID Card Validation front",
							croppedDocumentImage: "https://hv.example/front.jpg",
							fieldsExtracted: { fullName: "JANE DOE", expiryDate: "2035-08-13" },
						},
					],
				},
			}
			const ocr = buildOcrJsonFromLogs(logs, "txn-123")
			expect(ocr.hvTransactionId).toBe("txn-123")
			expect(ocr.userDetails).toEqual({ doe: "2035-08-13" })
			expect(ocr.modules).toHaveLength(1)
			expect(ocr.modules[0]?.side).toBe("front")
			expect(ocr.modules[0]?.fieldsExtracted.fullName).toBe("JANE DOE")
			expect(ocr.mergedFields?.fullName).toBe("JANE DOE")
			expect(JSON.stringify(ocr)).not.toContain("hv.example")
		})
	})

	describe("extractKycAuditSignals", () => {
		const logs = {
			status: "success",
			result: {
				applicationStatus: "auto_declined",
				results: [
					{
						module: "ID Card Validation front",
						croppedDocumentImage: "https://hv.example/front.jpg",
						fieldsExtracted: { idType: "dl", fullName: "JANE DOE" },
					},
					{
						moduleId: "module_liveness",
						apiResponse: {
							result: {
								details: { liveFace: { value: "yes", confidence: "high" } },
								image: "https://hv.example/selfie.jpg",
							},
						},
					},
					{
						moduleId: "module_facematch",
						apiResponse: { result: { data: { matchScore: 12, match: "no" } } },
					},
				],
				flagsFound: [
					{
						module: "module_facematch",
						flags: { "115": "Face match failed with high confidence" },
					},
				],
			},
		}

		it("reads the selfie, scores, ID type, and decline reason", () => {
			expect(extractKycAuditSignals(logs)).toEqual({
				selfieUrl: "https://hv.example/selfie.jpg",
				faceMatchScore: "12",
				livenessScore: "yes (high)",
				idType: "LTO Driver's License",
				decisionReason: "Face match failed with high confidence",
			})
		})

		it("does not treat the ID photo as a selfie", () => {
			expect(
				extractSelfieImageUrlFromLogs({
					status: "success",
					result: {
						results: [
							{
								module: "ID Card Validation front",
								croppedDocumentImage: "https://hv.example/front.jpg",
								selfieImage: "https://hv.example/selfie.jpg",
							},
						],
					},
				})
			).toBe("https://hv.example/selfie.jpg")
		})
	})

	describe("sniffImageMimeFromBuffer", () => {
		it("detects jpeg from magic bytes", () => {
			const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
			expect(sniffImageMimeFromBuffer(jpeg)).toEqual({ mime: "image/jpeg", extension: "jpg" })
		})

		it("detects png from magic bytes", () => {
			const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
			expect(sniffImageMimeFromBuffer(png)).toEqual({ mime: "image/png", extension: "png" })
		})

		it("returns null for unknown bytes", () => {
			expect(sniffImageMimeFromBuffer(Buffer.from("not-an-image"))).toBeNull()
		})
	})
})
