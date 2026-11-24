import {
	NOTARIZED_PDF_OPEN_FAILED_MESSAGE,
	NOTARIZED_PDF_PROCESSING_MESSAGE,
	NotarizedPdfHttpError,
	isNotarizedPdfNotReadyError,
	notarizedPdfErrorMessage,
	notarizedPdfOpenErrorMessage,
} from "@/features/appointments/lib/open-notarized-pdf"

vi.mock("sonner", () => ({
	toast: { message: vi.fn(), error: vi.fn() },
}))

function jsonResponse(body: unknown, status: number): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	})
}

describe("notarizedPdfErrorMessage", () => {
	beforeEach(() => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined)
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it("returns the backend's nested error message", async () => {
		const res = jsonResponse(
			{ success: false, error: { code: "NotFoundException", message: "QuickSign project not found." } },
			404
		)
		await expect(notarizedPdfErrorMessage(res)).resolves.toBe("QuickSign project not found.")
	})

	it("returns a top-level message", async () => {
		const res = jsonResponse({ statusCode: 500, message: "Internal server error" }, 500)
		await expect(notarizedPdfErrorMessage(res)).resolves.toBe("Internal server error")
	})

	it.each([
		["an empty body", new Response("", { status: 500 })],
		["an empty JSON object", jsonResponse({}, 500)],
		["an object message", jsonResponse({ success: false, error: { message: { detail: "x" } } }, 500)],
		[
			"an HTML gateway page",
			new Response("<html><head><title>502 Bad Gateway</title></head></html>", { status: 502 }),
		],
	])("uses friendly copy for %s, never raw text or status", async (_label, res) => {
		const message = await notarizedPdfErrorMessage(res)
		expect(message).toBe(NOTARIZED_PDF_OPEN_FAILED_MESSAGE)
		expect(message).not.toMatch(/[{}<>[\]()]/)
		// eslint-disable-next-line no-console -- asserting the debug log
		expect(console.warn).toHaveBeenCalled()
	})
})

describe("notarizedPdfOpenErrorMessage", () => {
	it.each([425, 502, 503, 504])("treats %i as still processing", status => {
		const err = new NotarizedPdfHttpError(status, "anything")
		expect(isNotarizedPdfNotReadyError(err)).toBe(true)
		expect(notarizedPdfOpenErrorMessage(err)).toBe(NOTARIZED_PDF_PROCESSING_MESSAGE)
	})

	it("shows the friendly failure copy for a 500 with no readable message", () => {
		const err = new NotarizedPdfHttpError(500, NOTARIZED_PDF_OPEN_FAILED_MESSAGE)
		expect(isNotarizedPdfNotReadyError(err)).toBe(false)
		expect(notarizedPdfOpenErrorMessage(err)).toBe(NOTARIZED_PDF_OPEN_FAILED_MESSAGE)
	})
})
