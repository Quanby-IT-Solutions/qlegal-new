import { PDFDocument } from "pdf-lib"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	DOCUMENT_CONVERSION_FAILED_MESSAGE,
	ensureMeetingDocumentPdf,
	FILE_READ_FAILED_MESSAGE,
	HEIC_UNSUPPORTED_MESSAGE,
	IMAGE_UNSUPPORTED_MESSAGE,
	MeetingDocumentConversionError,
	sniffFileKind,
} from "./convert-file-to-pdf"

const { runAiCompressionAgentClient } = vi.hoisted(() => ({
	runAiCompressionAgentClient: vi.fn(),
}))

vi.mock("@/features/document-compression/lib/ai-compression-agent", () => ({
	runAiCompressionAgentClient,
}))

function fromBase64(b64: string): Uint8Array {
	return Uint8Array.from(atob(b64), c => c.charCodeAt(0))
}

// 1×1 baseline JPEG and 1×1 RGBA PNG.
const JPEG = fromBase64(
	"/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA="
)
const PNG = fromBase64(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)
const HEIC_HEAD = new Uint8Array([
	0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0x00, 0x00, 0x00, 0x00,
])

async function expectOnePagePdf(file: File) {
	expect(file.type).toBe("application/pdf")
	const bytes = new Uint8Array(await file.arrayBuffer())
	expect(new TextDecoder("latin1").decode(bytes.slice(0, 5))).toBe("%PDF-")
	const doc = await PDFDocument.load(bytes)
	expect(doc.getPageCount()).toBe(1)
}

async function rejectionOf(promise: Promise<unknown>): Promise<Error> {
	const error = await promise.then(
		() => null,
		(e: unknown) => e
	)
	expect(error).toBeInstanceOf(MeetingDocumentConversionError)
	return error as Error
}

describe("ensureMeetingDocumentPdf images", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.spyOn(console, "warn").mockImplementation(() => {})
		vi.spyOn(console, "error").mockImplementation(() => {})
		runAiCompressionAgentClient.mockImplementation(async (file: File) => ({
			file,
			report: { status: "skipped" },
		}))
	})

	it.each([
		["photo.jpg", "image/jpeg", JPEG, "photo.pdf"],
		["PHOTO.JPG", "", JPEG, "PHOTO.pdf"],
		["scan.jpeg", "image/jpg", JPEG, "scan.pdf"],
		["Scan.JPEG", "application/octet-stream", JPEG, "Scan.pdf"],
		["shot.png", "image/png", PNG, "shot.pdf"],
		["SHOT.PNG", "", PNG, "SHOT.pdf"],
	])("converts %s (MIME %j) to a one-page PDF", async (name, type, bytes, expectedName) => {
		const result = await ensureMeetingDocumentPdf(new File([bytes], name, { type }))

		expect(result.name).toBe(expectedName)
		await expectOnePagePdf(result)
		expect(runAiCompressionAgentClient).toHaveBeenCalledOnce()
	})

	it("converts a PNG saved with a .jpg name (bytes win over the name)", async () => {
		const result = await ensureMeetingDocumentPdf(
			new File([PNG], "whatsapp.jpg", { type: "image/jpeg" })
		)

		await expectOnePagePdf(result)
		const passed = runAiCompressionAgentClient.mock.calls[0]?.[0] as File
		expect(passed.type).toBe("image/png")
	})

	it("converts a JPEG saved with a .png name", async () => {
		await expectOnePagePdf(
			await ensureMeetingDocumentPdf(new File([JPEG], "screenshot.png", { type: "image/png" }))
		)
	})

	it("sniffs a JPEG with no extension and a generic MIME", async () => {
		const result = await ensureMeetingDocumentPdf(
			new File([JPEG], "upload", { type: "application/octet-stream" })
		)

		expect(result.name).toBe("upload.pdf")
		await expectOnePagePdf(result)
	})

	it("still converts when the AI Compression Agent throws", async () => {
		runAiCompressionAgentClient.mockRejectedValue(new Error("ChunkLoadError"))

		await expectOnePagePdf(
			await ensureMeetingDocumentPdf(new File([JPEG], "id.jpg", { type: "image/jpeg" }))
		)
	})

	it("uses the agent's PDF when it produces one", async () => {
		const agentPdf = new File(["%PDF-1.7 agent"], "id.pdf", { type: "application/pdf" })
		runAiCompressionAgentClient.mockResolvedValue({ file: agentPdf, report: { status: "applied" } })

		const result = await ensureMeetingDocumentPdf(
			new File([JPEG], "id.jpg", { type: "image/jpeg" })
		)

		expect(result.name).toBe("id.pdf")
		expect(await result.text()).toBe("%PDF-1.7 agent")
	})

	it("rejects HEIC photos with a HEIC-specific message", async () => {
		const byBytes = await rejectionOf(
			ensureMeetingDocumentPdf(new File([HEIC_HEAD], "IMG_0001.jpg", { type: "image/jpeg" }))
		)
		const byName = await rejectionOf(
			ensureMeetingDocumentPdf(new File(["x"], "IMG_0002.HEIC", { type: "" }))
		)

		expect(byBytes.message).toBe(HEIC_UNSUPPORTED_MESSAGE)
		expect(byName.message).toBe(HEIC_UNSUPPORTED_MESSAGE)
	})

	it("says the format is unsupported when a .jpg is not a JPG/PNG", async () => {
		const error = await rejectionOf(
			ensureMeetingDocumentPdf(new File(["GIF89a not really"], "meme.jpg", { type: "image/jpeg" }))
		)

		expect(error.message).toBe(IMAGE_UNSUPPORTED_MESSAGE)
		expect(error.message).not.toBe(DOCUMENT_CONVERSION_FAILED_MESSAGE)
	})

	it("says the file could not be read when the browser cannot read it", async () => {
		const file = new File([JPEG], "cloud.jpg", { type: "image/jpeg" })
		const unreadable = () => Promise.reject(new DOMException("unreadable", "NotReadableError"))
		Object.defineProperty(file, "slice", {
			value: () => ({ arrayBuffer: unreadable }),
		})

		const error = await rejectionOf(ensureMeetingDocumentPdf(file))

		expect(error.message).toBe(FILE_READ_FAILED_MESSAGE)
		expect(runAiCompressionAgentClient).not.toHaveBeenCalled()
	})

	it("keeps the empty and size checks", async () => {
		expect((await rejectionOf(ensureMeetingDocumentPdf(new File([], "a.jpg")))).message).toBe(
			"File is empty."
		)
		expect(
			(await rejectionOf(ensureMeetingDocumentPdf(new File([JPEG], "a.jpg"), 10))).message
		).toMatch(/or smaller/)
	})
})

describe("sniffFileKind", () => {
	it("recognises JPEG, PNG, PDF, HEIC and ZIP headers", () => {
		expect(sniffFileKind(JPEG.slice(0, 16))).toBe("jpeg")
		expect(sniffFileKind(PNG.slice(0, 16))).toBe("png")
		expect(sniffFileKind(new TextEncoder().encode("%PDF-1.7\n"))).toBe("pdf")
		expect(sniffFileKind(HEIC_HEAD)).toBe("heic")
		expect(sniffFileKind(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]))).toBe("zip")
		expect(sniffFileKind(new TextEncoder().encode("hello"))).toBe("unknown")
	})
})
