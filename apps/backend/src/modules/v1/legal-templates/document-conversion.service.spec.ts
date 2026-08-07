import { execFile } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"

import { DocumentConversionService } from "./document-conversion.service"

jest.mock("node:child_process", () => ({ execFile: jest.fn() }))
jest.mock("node:fs/promises", () => ({
	mkdtemp: jest.fn(),
	readFile: jest.fn(),
	rm: jest.fn(),
	writeFile: jest.fn(),
}))

describe("DocumentConversionService", () => {
	const execFileMock = jest.mocked(execFile)
	const mkdtempMock = jest.mocked(mkdtemp)
	const readFileMock = jest.mocked(readFile)
	const rmMock = jest.mocked(rm)
	const writeFileMock = jest.mocked(writeFile)

	beforeEach(() => {
		jest.clearAllMocks()
		mkdtempMock.mockResolvedValue("/tmp/qlegal-docx-test")
		readFileMock.mockResolvedValue(Buffer.from("pdf-bytes"))
		rmMock.mockResolvedValue(undefined)
		writeFileMock.mockResolvedValue(undefined)
	})

	it("converts a docx buffer to pdf with a fixed binary and temp files", async () => {
		execFileMock.mockImplementation((_file, _args, _options, callback) => {
			if (typeof callback === "function") callback(null, "", "")
			return undefined as never
		})
		const service = new DocumentConversionService({ libreOfficeBin: "soffice" })

		const result = await service.convertDocxToPdf(Buffer.from("docx-bytes"))

		expect(result).toEqual({ buffer: Buffer.from("pdf-bytes"), mimeType: "application/pdf" })
		expect(execFileMock).toHaveBeenCalledWith(
			"soffice",
			expect.arrayContaining(["--headless", "--convert-to", "pdf"]),
			expect.objectContaining({ timeout: 30000 }),
			expect.any(Function)
		)
		expect(writeFileMock).toHaveBeenCalledWith(
			expect.stringMatching(/\.docx$/),
			Buffer.from("docx-bytes")
		)
		expect(rmMock).toHaveBeenCalledWith("/tmp/qlegal-docx-test", {
			force: true,
			recursive: true,
		})
	})

	it("returns a clear error when pdf conversion fails", async () => {
		execFileMock.mockImplementation((_file, _args, _options, callback) => {
			if (typeof callback === "function") callback(new Error("not found"), "", "")
			return undefined as never
		})
		const service = new DocumentConversionService({ libreOfficeBin: "soffice" })

		await expect(service.convertDocxToPdf(Buffer.from("docx-bytes"))).rejects.toThrow(
			"PDF export is unavailable"
		)
		expect(rmMock).toHaveBeenCalledWith("/tmp/qlegal-docx-test", {
			force: true,
			recursive: true,
		})
	})
})
