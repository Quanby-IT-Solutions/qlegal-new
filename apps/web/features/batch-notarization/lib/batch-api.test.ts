import { describe, expect, it, vi } from "vitest"

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "https://stg2.notario.ph/api" } }))

import {
	BATCH_MAX_FILES,
	BATCH_MAX_TOTAL_BYTES,
	formatBytesCompact,
	suggestCategoryClient,
	uploadPresignedWithConcurrency,
} from "./batch-api"

describe("batch-api helpers", () => {
	it("auto-suggests categories from PDF filenames", () => {
		expect(suggestCategoryClient("SPA_Unit12.pdf")).toBe("Special Power of Attorney")
		expect(suggestCategoryClient("Board_Resolution_2026.pdf")).toBe("Board Resolution")
		expect(suggestCategoryClient("Affidavit-of-Loss.pdf")).toBe("Affidavit")
		expect(suggestCategoryClient("scan-0042.pdf")).toBe("Other")
	})

	it("formats byte sizes cleanly and exposes 100-doc / 1GB limits", () => {
		expect(formatBytesCompact(512)).toBe("512 B")
		expect(formatBytesCompact(2048)).toBe("2.0 KB")
		expect(formatBytesCompact(5 * 1024 * 1024)).toBe("5.00 MB")
		expect(BATCH_MAX_FILES).toBe(100)
		expect(BATCH_MAX_TOTAL_BYTES).toBe(1024 * 1024 * 1024)
	})

	it("uploads presigned files with bounded concurrency", async () => {
		let active = 0
		let maxActive = 0
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
			active += 1
			maxActive = Math.max(maxActive, active)
			await new Promise(r => setTimeout(r, 15))
			active -= 1
			return new Response(null, { status: 200 })
		})
		let done = 0
		const tasks = Array.from({ length: 12 }, (_, i) => ({
			file: new File(["pdf"], `doc-${i}.pdf`, { type: "application/pdf" }),
			putUrl: `https://s3.example.com/doc-${i}.pdf`,
			contentType: "application/pdf",
			onDone: () => {
				done += 1
			},
			onError: () => {
				throw new Error("unexpected error")
			},
		}))
		await uploadPresignedWithConcurrency(tasks, 4)
		expect(done).toBe(12)
		expect(maxActive).toBeLessThanOrEqual(4)
		fetchSpy.mockRestore()
	})
})
