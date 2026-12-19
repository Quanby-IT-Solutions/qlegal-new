import { describe, expect, it } from "vitest"

import {
	consumePendingTemplatePdf,
	runWithPdfCapture,
	setPendingTemplatePdf,
	tryCaptureExportedPdf,
} from "./template-pdf-handoff"

describe("template-pdf-handoff", () => {
	it("stores and consumes a pending template PDF once", () => {
		const file = new File(["%PDF-1.4"], "deed.pdf", { type: "application/pdf" })
		setPendingTemplatePdf(file)
		expect(consumePendingTemplatePdf()).toBe(file)
		expect(consumePendingTemplatePdf()).toBeNull()
	})

	it("captures exported PDF blobs inside runWithPdfCapture instead of downloading", async () => {
		const blob = new Blob(["%PDF-1.4"], { type: "application/pdf" })
		expect(tryCaptureExportedPdf(blob, "normal.pdf")).toBe(false)

		const captured = await runWithPdfCapture(async () => {
			expect(tryCaptureExportedPdf(blob, "affidavit.pdf")).toBe(true)
		})
		expect(captured).toBeInstanceOf(File)
		expect(captured?.name).toBe("affidavit.pdf")
		expect(captured?.type).toBe("application/pdf")
		expect(tryCaptureExportedPdf(blob, "after.pdf")).toBe(false)
	})
})
