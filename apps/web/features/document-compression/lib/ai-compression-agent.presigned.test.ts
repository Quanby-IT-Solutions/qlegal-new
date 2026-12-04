import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { runAiCompressionAgentClient } from "./ai-compression-agent"

const FIXTURES = join(
	__dirname,
	"../../../../../packages/contracts/src/utils/__fixtures__/presigned-pdf"
)

describe("AI Compression Agent and signed PDFs", () => {
	it("skips a signed, certified PDF large enough to compress (signed_pdf), returning the same file", async () => {
		const bytes = new Uint8Array(readFileSync(join(FIXTURES, "big-signed-certified.pdf")))
		expect(bytes.length).toBeGreaterThan(80_000)
		const file = new File([bytes], "Contract.pdf", { type: "application/pdf" })

		const { file: out, report } = await runAiCompressionAgentClient(file)

		expect(report).toMatchObject({ status: "skipped", reason: "signed_pdf", savedBytes: 0 })
		expect(out).toBe(file)
	})
})
