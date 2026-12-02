import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
	compressPdfBytes,
	runAiCompressionAgent,
	SignedPdfNotCompressibleError,
} from "./ai-compression-agent"

const FIXTURES = join(
	__dirname,
	"../../../../../../packages/contracts/src/utils/__fixtures__/presigned-pdf"
)

describe("AI Compression Agent never rewrites a signed PDF", () => {
	const bytes = new Uint8Array(readFileSync(join(FIXTURES, "big-signed-certified.pdf")))

	it.each(["appointment_attachment", "qs_original", "dm_attachment"])(
		"%s: skips with reason signed_pdf",
		async purpose => {
			const path = join(tmpdir(), `${randomUUID()}-signed.pdf`)
			await writeFile(path, bytes)
			try {
				const result = await runAiCompressionAgent({
					filePath: path,
					mime: "application/pdf",
					originalName: "Contract.pdf",
					originalSizeBytes: bytes.length,
					purpose,
				})
				expect(result).toMatchObject({ status: "skipped", reason: "signed_pdf", savedBytes: 0 })
				expect(result.outputPath).toBeUndefined()
			} finally {
				await unlink(path).catch(() => undefined)
			}
		}
	)

	it("skips a signed PDF that arrives with no PDF name or MIME (typed by its bytes)", async () => {
		const path = join(tmpdir(), `${randomUUID()}-signed`)
		await writeFile(path, bytes)
		try {
			const result = await runAiCompressionAgent({
				filePath: path,
				mime: "application/octet-stream",
				originalName: "Contract",
				originalSizeBytes: bytes.length,
				purpose: "appointment_attachment",
			})
			expect(result).toMatchObject({ status: "skipped", reason: "signed_pdf" })
		} finally {
			await unlink(path).catch(() => undefined)
		}
	})

	it("compressPdfBytes refuses a signed PDF outright", async () => {
		await expect(compressPdfBytes(bytes)).rejects.toBeInstanceOf(SignedPdfNotCompressibleError)
	})
})
