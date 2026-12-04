import { readFileSync } from "node:fs"
import { join } from "node:path"

import { pdfBufferLooksEncrypted } from "./decrypt-doconchain-pdf"

const FIXTURES = join(
	__dirname,
	"../../../../packages/contracts/src/utils/__fixtures__/presigned-pdf"
)
const fixture = (name: string) => readFileSync(join(FIXTURES, name))

describe("pdfBufferLooksEncrypted reads the trailer, not the text", () => {
	it.each([
		"enc-owner-aes256.pdf",
		"enc-owner-aes128.pdf",
		"enc-open-password-aes256.pdf",
		"signed-then-encrypted.pdf",
		"xrefstream-enc-owner-aes256.pdf",
		"incremental-over-encrypted.pdf",
	])("%s is encrypted", name => {
		expect(pdfBufferLooksEncrypted(fixture(name))).toBe(true)
	})

	it.each([
		"mentions-encrypt.pdf",
		"base.pdf",
		"signed-approval.pdf",
		"signed-certified-nochange.pdf",
		"xrefstream-base.pdf",
	])("%s is not encrypted", name => {
		expect(pdfBufferLooksEncrypted(fixture(name))).toBe(false)
	})
})
