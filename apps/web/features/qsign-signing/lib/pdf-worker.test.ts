import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { QSIGN_PDF_WORKER_SRC } from "./pdf-worker"

const webRoot = path.resolve(import.meta.dirname, "../../..")

describe("qsign pdf.js worker", () => {
	it("copies pdf.js 5.4.296 from @repo/signing-ui, not the app's 6.x worker", () => {
		const output = execFileSync("node", ["scripts/sync-signing-ui-pdf-worker.mjs"], {
			cwd: webRoot,
			encoding: "utf8",
		})

		expect(output).toContain("pdf.js 5.4.296")
		expect(QSIGN_PDF_WORKER_SRC).toBe("/pdf.worker-5.4.296.min.mjs")

		const copied = path.join(webRoot, "public/pdf.worker-5.4.296.min.mjs")
		const appWorker = path.join(webRoot, "public/pdf.worker.min.mjs")
		expect(existsSync(copied)).toBe(true)
		expect(readFileSync(copied).byteLength).toBeGreaterThan(10_000)
		if (existsSync(appWorker)) {
			expect(readFileSync(copied).equals(readFileSync(appWorker))).toBe(false)
		}
	})
})
