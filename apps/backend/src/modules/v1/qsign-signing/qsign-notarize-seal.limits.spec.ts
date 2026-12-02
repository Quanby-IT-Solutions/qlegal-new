import { PDFDocument } from "pdf-lib"

import type { SigningScope } from "@repo/contracts"

import type { FilesService } from "@/modules/v1/files/files.service"

import type { QsignNotarizedPackageBuilder as BuilderType } from "./qsign-notarize-seal.service"

jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { end: async () => undefined },
}))

const SCOPE: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }

async function pdfWithPages(count: number): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	for (let i = 0; i < count; i++) pdf.addPage([595.28, 841.89])
	return Buffer.from(await pdf.save())
}

type Prepared = Awaited<ReturnType<BuilderType["prepare"]>>
type TestBuilder = { prepare(scope: SigningScope): Promise<Prepared> }
let makeBuilder: (stored: Buffer | null, title?: string | null) => TestBuilder

/** The real builder, with the two reads that need a database or storage answered from memory. */
async function loadBuilder() {
	// The seal service reads the server environment when it loads, so set it first.
	process.env.DATABASE_URL ??= "postgres://qtest:qtest-local-only@127.0.0.1:54399/qlegal_qua631"
	process.env.CORS_ORIGINS ??= "http://localhost:3001"
	process.env.BETTER_AUTH_SECRET ??= "qua631-limits-test-secret"
	process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
	const { QsignNotarizedPackageBuilder } = await import("./qsign-notarize-seal.service")
	class Builder extends QsignNotarizedPackageBuilder {
		constructor(
			private readonly stored: Buffer | null,
			private readonly title: string | null = "Deed of Sale.pdf"
		) {
			super({} as FilesService)
		}
		protected override async locatePrimary() {
			return this.title === null
				? null
				: { projectId: "project-1", title: this.title, documentFileObjectId: "file-1" }
		}
		protected override async readOriginalOnPool() {
			if (!this.stored) throw new Error("storage unavailable")
			return this.stored
		}
	}
	makeBuilder = (stored, title) => new Builder(stored, title)
}

const ORIGINAL_ENV = { ...process.env }

describe("the seal repairs and caps the original before any lock is taken (QUA-631)", () => {
	beforeAll(loadBuilder, 60_000)

	afterEach(() => {
		process.env = { ...ORIGINAL_ENV }
	})

	it("returns the repaired original, so the transaction does not repeat the work (AC3)", async () => {
		const prepared = await makeBuilder(await pdfWithPages(3)).prepare(SCOPE)
		expect(prepared?.refusal).toBeUndefined()
		expect(prepared?.original?.fileObjectId).toBe("file-1")
		const repaired = await PDFDocument.load(prepared!.original!.bytes)
		expect(repaired.getPageCount()).toBe(3)
	})

	it("refuses a file over the page cap with PDF_TOO_MANY_PAGES, naming the file (AC1, AC5)", async () => {
		process.env.QSIGN_PDF_MAX_PAGES = "3"
		const prepared = await makeBuilder(await pdfWithPages(4)).prepare(SCOPE)
		expect(prepared?.original).toBeUndefined()
		expect(prepared?.refusal).toMatchObject({
			code: "BAD_REQUEST",
			status: 400,
			data: { code: "PDF_TOO_MANY_PAGES", fileName: "Deed of Sale.pdf" },
		})
		expect((prepared!.refusal as Error).message).toMatch(/more than 3 pages/)
	})

	it("refuses a file over the size cap with PDF_TOO_LARGE, naming the file (AC1, AC5)", async () => {
		const bytes = await pdfWithPages(2)
		process.env.QSIGN_PDF_MAX_BYTES = String(bytes.length - 1)
		const prepared = await makeBuilder(bytes).prepare(SCOPE)
		expect(prepared?.refusal).toMatchObject({
			data: { code: "PDF_TOO_LARGE", fileName: "Deed of Sale.pdf" },
		})
	})

	it("refuses a file that cannot be read as a PDF, naming the file (AC5)", async () => {
		const prepared = await makeBuilder(
			Buffer.from("%PDF-1.4\nthis is not a real pdf body\n%%EOF")
		).prepare(SCOPE)
		expect(prepared?.refusal).toMatchObject({ data: { fileName: "Deed of Sale.pdf" } })
		expect((prepared!.refusal as unknown as { data: { code: string } }).data.code).toMatch(/^PDF_/)
	})

	it("prepares nothing, and refuses nothing, when storage or the lookup fails: the transaction does it as before", async () => {
		expect(await makeBuilder(null).prepare(SCOPE)).toBeUndefined()
		expect(await makeBuilder(await pdfWithPages(1), null).prepare(SCOPE)).toBeUndefined()
		expect(await makeBuilder(Buffer.from("not a pdf at all")).prepare(SCOPE)).toBeUndefined()
	})
})
