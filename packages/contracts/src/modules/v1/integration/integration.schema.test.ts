import { describe, expect, it } from "vitest"

import { LmsTrainingCertificateSchema } from "./integration.schema"

describe("LmsTrainingCertificateSchema", () => {
	it("accepts issued certificates with absolute http(s) URLs", () => {
		const parsed = LmsTrainingCertificateSchema.parse({
			issued: true,
			certificateNumber: "QLRN-2026-ABC123",
			issuedAt: "2026-08-09T00:00:00.000Z",
			downloadUrl: "https://qlearn-lms.s3.amazonaws.com/certificates/QLRN-2026-ABC123.pdf",
			verifyUrl: "https://qlearn.quanbyit.com/student/certificates",
			publicVerifyUrl: "https://qlearn.quanbyit.com/verify/QLRN-2026-ABC123",
		})
		expect(parsed.issued).toBe(true)
	})

	it("accepts issued certificates when QLearn returns a relative public verify path", () => {
		// Previously `.url()` rejected relative paths and 500'd oRPC output validation
		// while the PDF download proxy still worked for the same user.
		const parsed = LmsTrainingCertificateSchema.parse({
			issued: true,
			certificateNumber: "QLRN-2026-ABC123",
			issuedAt: "2026-08-09T00:00:00.000Z",
			downloadUrl:
				"http://localhost:3001/api/v1/integration/lms/training/certificate/download?download=1",
			verifyUrl: "https://qlearn.quanbyit.com/student/certificates",
			publicVerifyUrl: "/verify/QLRN-2026-ABC123",
		})
		expect(parsed).toMatchObject({
			issued: true,
			certificateNumber: "QLRN-2026-ABC123",
			publicVerifyUrl: "/verify/QLRN-2026-ABC123",
		})
	})

	it("accepts not-issued responses", () => {
		expect(LmsTrainingCertificateSchema.parse({ issued: false })).toEqual({ issued: false })
	})
})
