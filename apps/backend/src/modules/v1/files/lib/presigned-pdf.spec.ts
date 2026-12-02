import { BadRequestException } from "@nestjs/common"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { ZIP_UPLOAD_MESSAGE } from "@repo/contracts"

import { DOCX_MIME } from "../file-buckets"
import {
	capturePresignedPdf,
	isPresignedPdfPurpose,
	presignedOriginalKey,
	presignedUploadInfo,
	sniffNotarizationUploadMime,
} from "./presigned-pdf"

const FIXTURES = join(
	__dirname,
	"../../../../../../../packages/contracts/src/utils/__fixtures__/presigned-pdf"
)
const head = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name))).subarray(0, 1024)

describe("presigned-pdf upload helpers", () => {
	it("covers the notarization upload purposes only", () => {
		expect(isPresignedPdfPurpose("appointment_attachment")).toBe(true)
		expect(isPresignedPdfPurpose("qs_original")).toBe(true)
		expect(isPresignedPdfPurpose("dm_attachment")).toBe(false)
		expect(isPresignedPdfPurpose("kyc_id")).toBe(false)
	})

	it("types %PDF bytes as a PDF whatever the client said", () => {
		for (const mime of ["application/octet-stream", "", "binary/octet-stream"]) {
			expect(
				sniffNotarizationUploadMime(head("signed-noext"), { mime, fileName: "signed-noext" })
			).toBe("application/pdf")
		}
	})

	it("refuses a ZIP bundle by its bytes or its name, never unpacking it", () => {
		const zip = head("dropbox-signed-bundle.zip")
		for (const declared of [
			{ mime: "application/zip", fileName: "bundle.zip" },
			{ mime: "application/octet-stream", fileName: "bundle" },
		]) {
			expect(() => sniffNotarizationUploadMime(zip, declared)).toThrow(BadRequestException)
			expect(() => sniffNotarizationUploadMime(zip, declared)).toThrow(ZIP_UPLOAD_MESSAGE)
		}
	})

	it("leaves a DOCX (also a ZIP) to the purpose allow-list", () => {
		const zip = head("dropbox-signed-bundle.zip")
		expect(sniffNotarizationUploadMime(zip, { mime: DOCX_MIME, fileName: "a.docx" })).toBe(
			DOCX_MIME
		)
	})

	it("captures signatures and the SHA-256 of a signed PDF, nothing for an unsigned one", () => {
		const signed = new Uint8Array(readFileSync(join(FIXTURES, "signed-certified-nochange.pdf")))
		const capture = capturePresignedPdf(signed)
		expect(capture?.sha256).toMatch(/^[0-9a-f]{64}$/)
		expect(capture?.summary.certified).toBe(true)
		expect(presignedUploadInfo(capture!)).toMatchObject({
			signatureCount: 1,
			certified: true,
			docMdpPermission: 1,
		})
		expect(capturePresignedPdf(new Uint8Array(readFileSync(join(FIXTURES, "base.pdf"))))).toBeNull()
		expect(presignedOriginalKey("a/b.pdf")).toBe("a/b.pdf.signed-original")
	})
})
