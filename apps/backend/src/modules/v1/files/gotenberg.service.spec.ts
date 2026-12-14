import { GotenbergError, GotenbergService } from "./gotenberg.service"

describe("GotenbergService", () => {
	const saved = {
		url: process.env["GOTENBERG_URL"],
		timeout: process.env["GOTENBERG_TIMEOUT_MS"],
	}

	afterEach(() => {
		if (saved.url === undefined) delete process.env["GOTENBERG_URL"]
		else process.env["GOTENBERG_URL"] = saved.url
		if (saved.timeout === undefined) delete process.env["GOTENBERG_TIMEOUT_MS"]
		else process.env["GOTENBERG_TIMEOUT_MS"] = saved.timeout
	})

	it("is disabled without GOTENBERG_URL", () => {
		delete process.env["GOTENBERG_URL"]
		expect(new GotenbergService().isEnabled()).toBe(false)
	})

	it("posts multipart to the LibreOffice route and returns the PDF", async () => {
		process.env["GOTENBERG_URL"] = "http://127.0.0.1:3702/"
		const service = new GotenbergService()
		const fetchFn = jest.fn(async () => new Response(Buffer.from("%PDF-1.7 ok")))
		service.fetchFn = fetchFn as unknown as typeof fetch

		const pdf = await service.convertToPdf(Buffer.from("docx"), "Deed.docx")

		expect(pdf.toString()).toBe("%PDF-1.7 ok")
		const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
		expect(url).toBe("http://127.0.0.1:3702/forms/libreoffice/convert")
		expect(init.method).toBe("POST")
		const file = (init.body as FormData).get("files") as File
		expect(file.name).toBe("Deed.docx")
		expect(init.signal).toBeInstanceOf(AbortSignal)
	})

	it("fails on a non-2xx answer", async () => {
		process.env["GOTENBERG_URL"] = "http://127.0.0.1:3702"
		const service = new GotenbergService()
		service.fetchFn = (async () => new Response("bad", { status: 503 })) as unknown as typeof fetch
		await expect(service.convertToPdf(Buffer.from("x"), "a.docx")).rejects.toMatchObject({
			kind: "http",
		})
	})

	it("fails with a timeout when Gotenberg does not answer in time", async () => {
		process.env["GOTENBERG_URL"] = "http://127.0.0.1:3702"
		process.env["GOTENBERG_TIMEOUT_MS"] = "20"
		const service = new GotenbergService()
		service.fetchFn = ((_url: string, init: RequestInit) =>
			new Promise((_resolve, reject) => {
				init.signal?.addEventListener("abort", () => reject(new Error("aborted")))
			})) as unknown as typeof fetch
		const error = await service.convertToPdf(Buffer.from("x"), "a.docx").catch(e => e)
		expect(error).toBeInstanceOf(GotenbergError)
		expect(error.kind).toBe("timeout")
	})

	it("defaults the timeout to 60 seconds", () => {
		delete process.env["GOTENBERG_TIMEOUT_MS"]
		expect(new GotenbergService().timeoutMs()).toBe(60_000)
	})

	it("reports health from /health", async () => {
		process.env["GOTENBERG_URL"] = "http://127.0.0.1:3702"
		const service = new GotenbergService()
		const fetchFn = jest.fn(async () => new Response("{}"))
		service.fetchFn = fetchFn as unknown as typeof fetch
		expect(await service.isHealthy()).toBe(true)
		expect((fetchFn.mock.calls[0] as unknown as [string])[0]).toBe("http://127.0.0.1:3702/health")
		service.fetchFn = (async () => {
			throw new Error("down")
		}) as unknown as typeof fetch
		expect(await service.isHealthy()).toBe(false)
	})
})
