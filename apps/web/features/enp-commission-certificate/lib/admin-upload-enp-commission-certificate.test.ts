import { afterEach, describe, expect, it, vi } from "vitest"

import {
	AdminCertificateUploadError,
	adminUploadEnpCommissionCertificate,
} from "./upload-enp-commission-certificate"

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "http://api.test/" } }))

const pdf = new File(["%PDF"], "c.pdf", { type: "application/pdf" })

describe("adminUploadEnpCommissionCertificate (T-007 upload on behalf)", () => {
	afterEach(() => vi.unstubAllGlobals())

	it("posts the file, user, replace flag and revision to the admin endpoint", async () => {
		const fetchMock = vi.fn(async () =>
			Response.json({ certificate: { userId: "law_1", status: "approved" }, replaced: true })
		)
		vi.stubGlobal("fetch", fetchMock)
		const result = await adminUploadEnpCommissionCertificate({
			userId: "law_1",
			file: pdf,
			replace: true,
			expectedRevision: "4",
		})
		expect(result.replaced).toBe(true)
		const [url, init] = fetchMock.mock.calls[0]! as unknown as [string, RequestInit]
		expect(url).toBe("http://api.test/v1/files/admin/enp-commission-certificate-upload")
		expect(init).toMatchObject({ method: "POST", credentials: "include" })
		const form = init.body as FormData
		expect(form.get("userId")).toBe("law_1")
		expect(form.get("replace")).toBe("true")
		expect(form.get("expectedRevision")).toBe("4")
		expect(form.get("file")).toBeInstanceOf(File)
	})

	it("reads the 409 code from the error details", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () =>
				Response.json(
					{
						success: false,
						error: {
							message:
								"This user already has an approved certificate. Confirm you want to replace it.",
							details: { code: "commission_certificate_replace_required" },
						},
					},
					{ status: 409 }
				)
			)
		)
		const error = await adminUploadEnpCommissionCertificate({
			userId: "law_1",
			file: pdf,
			replace: false,
		}).catch(e => e)
		expect(error).toBeInstanceOf(AdminCertificateUploadError)
		expect(error).toMatchObject({
			status: 409,
			code: "commission_certificate_replace_required",
			message: "This user already has an approved certificate. Confirm you want to replace it.",
		})
	})

	it("checks the file before sending anything", async () => {
		const fetchMock = vi.fn()
		vi.stubGlobal("fetch", fetchMock)
		await expect(
			adminUploadEnpCommissionCertificate({
				userId: "law_1",
				file: new File(["x"], "a.txt", { type: "text/plain" }),
				replace: false,
			})
		).rejects.toThrow("Upload a PDF, PNG, JPG, or WEBP file.")
		expect(fetchMock).not.toHaveBeenCalled()
	})
})
