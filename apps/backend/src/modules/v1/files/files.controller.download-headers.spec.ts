import { randomBytes } from "node:crypto"

import { FILE_RESPONSE_CSP } from "./lib/file-response-headers"

jest.setTimeout(240_000)

/** T-013: headers on `GET /v1/files/:id` (the streamed body, not `?variant=signed`). */
describe("FilesController.download headers (T-013)", () => {
	let FilesController: new (...args: unknown[]) => {
		download: (id: string, req: unknown, res: unknown) => Promise<void>
	}

	beforeAll(async () => {
		// Same throwaway env as the other controller specs; nothing here touches a DB or storage.
		process.env.DATABASE_URL ??= "postgres://postgres:@localhost:5432/unused_t013_test"
		process.env.CORS_ORIGINS ??= "http://localhost"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost"
		process.env.BETTER_AUTH_SECRET ??= randomBytes(24).toString("hex")
		;({ FilesController } = (await import("./files.controller")) as never)
	})

	function harness(opened: { contentType: string; fileName?: string; contentLength?: number }) {
		const piped: unknown[] = []
		const service = {
			openDownloadStream: jest.fn(async () => ({
				stream: { pipe: (res: unknown) => piped.push(res) },
				contentLength: 10,
				...opened,
			})),
		}
		const headers: Record<string, string> = {}
		const res = {
			setHeader: (name: string, value: string) => {
				headers[name] = value
			},
			status: jest.fn(),
		}
		const controller = new FilesController(service, {})
		const download = (query: Record<string, string> = {}) =>
			controller.download(
				"file-1",
				{ query, qlegalSessionContext: { userId: "u" } } as never,
				res as never
			)
		return { piped, headers, download }
	}

	it("streams a QChat image inline with nosniff and the sandbox CSP", async () => {
		const { piped, headers, download } = harness({
			contentType: "image/png",
			fileName: "photo.png",
		})
		await download()
		expect(headers).toEqual({
			"Content-Type": "image/png",
			"X-Content-Type-Options": "nosniff",
			"Content-Disposition": `inline; filename="photo.png"; filename*=UTF-8''photo.png`,
			"Content-Security-Policy": FILE_RESPONSE_CSP,
			"Content-Length": "10",
		})
		expect(piped).toHaveLength(1)
	})

	it("makes the image an attachment with ?download=1", async () => {
		const { headers, download } = harness({ contentType: "image/png", fileName: "photo.png" })
		await download({ download: "1" })
		expect(headers["Content-Disposition"]).toBe(
			`attachment; filename="photo.png"; filename*=UTF-8''photo.png`
		)
	})

	it("keeps a PDF viewable inline (no sandbox)", async () => {
		const { headers, download } = harness({ contentType: "application/pdf", fileName: "a.pdf" })
		await download()
		expect(headers["Content-Disposition"]).toBe(`inline; filename="a.pdf"; filename*=UTF-8''a.pdf`)
		expect(headers["Content-Security-Policy"]).toBeUndefined()
		expect(headers["X-Content-Type-Options"]).toBe("nosniff")
	})

	it("sends a legacy SVG as an attachment under the sandbox CSP", async () => {
		const { headers, download } = harness({ contentType: "image/svg+xml", fileName: "logo.svg" })
		await download()
		expect(headers["Content-Type"]).toBe("image/svg+xml")
		expect(headers["Content-Disposition"]).toBe(
			`attachment; filename="logo.svg"; filename*=UTF-8''logo.svg`
		)
		expect(headers["Content-Security-Policy"]).toBe(FILE_RESPONSE_CSP)
	})

	it("falls back to file-<id> when the service gives no name", async () => {
		const { headers, download } = harness({
			contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})
		await download()
		expect(headers["Content-Disposition"]).toBe(
			`attachment; filename="file-file-1"; filename*=UTF-8''file-file-1`
		)
	})
})
