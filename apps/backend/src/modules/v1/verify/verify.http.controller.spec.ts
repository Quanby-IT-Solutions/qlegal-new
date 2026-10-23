import { HttpException, type INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import * as os from "node:os"
import { join } from "node:path"
import { ORPCError } from "@orpc/server"
import type { Express, Request } from "express"
import request from "supertest"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import { VerifyDocumentRateLimitGuard } from "./verify-document-rate-limit.guard"
import { VerifyHttpController } from "./verify.http.controller"
import { VerifyService } from "./verify.service"

jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous: () => () => undefined,
}))

jest.mock("./verify.service", () => ({
	VerifyService: class VerifyService {},
}))

jest.mock("@/common/rate-limit/sliding-window-rate-limit.service", () => ({
	SlidingWindowRateLimitService: class SlidingWindowRateLimitService {},
}))

jest.mock("@/config/env.config", () => ({
	env: { VERIFY_DOCUMENT_RATE_LIMIT_PER_IP: 20 },
}))

jest.mock("node:os", () => ({
	...jest.requireActual("node:os"),
	tmpdir: jest.fn(),
}))

jest.mock("node:fs/promises", () => ({
	...jest.requireActual("node:fs/promises"),
	readFile: jest.fn(jest.requireActual("node:fs/promises").readFile),
}))

describe("VerifyHttpController upload lifecycle", () => {
	// Real supertest round-trips through a Nest app; under the pre-push turbo
	// gate every package's tests run in parallel and CPU starvation has pushed
	// these past jest's 5s default, failing the gate on a pass-in-isolation
	// suite. Budget for the loaded case, not the idle one.
	jest.setTimeout(20_000)

	let app: INestApplication
	let uploadDir: string
	const check = jest.fn()
	const verifyDocument = jest.fn()
	const streamCertificateOfCompletion = jest.fn()
	const pdf = Buffer.from("%PDF-1.4\nlocal upload lifecycle test\n%%EOF")

	beforeAll(async () => {
		const module = await Test.createTestingModule({
			controllers: [VerifyHttpController],
			providers: [
				VerifyDocumentRateLimitGuard,
				{ provide: SlidingWindowRateLimitService, useValue: { check } },
				{
					provide: VerifyService,
					useValue: { verifyDocument, streamCertificateOfCompletion },
				},
			],
		}).compile()
		app = module.createNestApplication({ logger: false })
		await app.init()
	})

	beforeEach(async () => {
		jest.clearAllMocks()
		check.mockReset().mockResolvedValue(undefined)
		verifyDocument.mockReset().mockResolvedValue({ verified: true })
		jest.mocked(readFile).mockImplementation(jest.requireActual("node:fs/promises").readFile)
		const tmpdir = jest.requireActual<typeof import("node:os")>("node:os").tmpdir()
		uploadDir = await mkdtemp(join(tmpdir, "qlegal-verify-upload-test-"))
		jest.mocked(os.tmpdir).mockReturnValue(uploadDir)
	})

	afterEach(async () => {
		await rm(uploadDir, { recursive: true, force: true })
	})

	afterAll(async () => {
		await app?.close()
	})

	it("does not save a file when the upload is rate limited", async () => {
		check.mockRejectedValue(new HttpException("Too many verification requests", 429))

		await request(app.getHttpServer())
			.post("/verify/document/upload")
			.attach("file", pdf, "sample.pdf")
			.expect(429)

		expect(await readdir(uploadDir)).toEqual([])
		expect(os.tmpdir).not.toHaveBeenCalled()
		expect(readFile).not.toHaveBeenCalled()
		expect(verifyDocument).not.toHaveBeenCalled()
	})

	it.each([
		["TOO_MANY_REQUESTS", 429],
		["SERVICE_UNAVAILABLE", 503],
	] as const)("maps %s to an HTTP error before accepting an upload", async (code, status) => {
		check.mockRejectedValue(new ORPCError(code, { message: "Verification unavailable" }))

		await request(app.getHttpServer())
			.post("/verify/document/upload")
			.attach("file", pdf, "sample.pdf")
			.expect(status)

		expect(await readdir(uploadDir)).toEqual([])
		expect(os.tmpdir).not.toHaveBeenCalled()
		expect(readFile).not.toHaveBeenCalled()
		expect(verifyDocument).not.toHaveBeenCalled()
	})

	it("verifies an allowed upload, charges the limit once, and removes its temporary file", async () => {
		await request(app.getHttpServer())
			.post("/verify/document/upload")
			.set("X-Forwarded-For", "203.0.113.10")
			.field("code", " Q-123 ")
			.attach("file", pdf, "sample.pdf")
			.expect(201, { verified: true })

		expect(check).toHaveBeenCalledTimes(1)
		expect(check).toHaveBeenCalledWith("verify-document:203.0.113.10", {
			limit: 20,
			windowMs: 60_000,
			message: "Too many verification requests from this address. Try again in a minute.",
		})
		expect(verifyDocument).toHaveBeenCalledWith({
			code: "Q-123",
			actNumber: undefined,
			projectUuid: undefined,
			pdf,
			filename: "sample.pdf",
		})
		expect(await readdir(uploadDir)).toEqual([])
	})

	it("removes the temporary file when reading the upload fails", async () => {
		jest.mocked(readFile).mockRejectedValueOnce(new Error("Upload read failed"))

		await request(app.getHttpServer())
			.post("/verify/document/upload")
			.attach("file", pdf, "sample.pdf")
			.expect(500)

		expect(await readdir(uploadDir)).toEqual([])
		expect(verifyDocument).not.toHaveBeenCalled()
	})

	it("removes the temporary file when document verification fails", async () => {
		verifyDocument.mockRejectedValueOnce(new HttpException("Verification upstream failed", 502))

		await request(app.getHttpServer())
			.post("/verify/document/upload")
			.attach("file", pdf, "sample.pdf")
			.expect(502)

		expect(await readdir(uploadDir)).toEqual([])
	})

	it("removes the temporary file when upload metadata cannot be converted", async () => {
		const filePath = join(uploadDir, "sample.pdf")
		await writeFile(filePath, pdf)
		const req = {
			body: {
				code: {
					toString() {
						throw new Error("Invalid code value")
					},
				},
			},
		} as unknown as Request
		const file = { path: filePath, originalname: "sample.pdf" } as Express.Multer.File

		await expect(app.get(VerifyHttpController).verifyUpload(req, file)).rejects.toThrow(
			"Invalid code value"
		)

		expect(await readdir(uploadDir)).toEqual([])
		expect(readFile).not.toHaveBeenCalled()
		expect(verifyDocument).not.toHaveBeenCalled()
	})

	it("continues to accept code-only multipart verification", async () => {
		await request(app.getHttpServer())
			.post("/verify/document/upload")
			.field("code", "Q-123")
			.expect(201, { verified: true })

		expect(verifyDocument).toHaveBeenCalledWith(expect.objectContaining({ code: "Q-123" }))
		expect(check).toHaveBeenCalledTimes(1)
		expect(await readdir(uploadDir)).toEqual([])
	})

	it("rejects an upload request with neither a file nor a code", async () => {
		await request(app.getHttpServer()).post("/verify/document/upload").send({}).expect(400)

		expect(verifyDocument).not.toHaveBeenCalled()
		expect(await readdir(uploadDir)).toEqual([])
	})

	it.each(["code", "certificate"] as const)(
		"retains the rate limit on %s verification",
		async route => {
			check.mockRejectedValue(new ORPCError("TOO_MANY_REQUESTS", { message: "Try again later" }))
			const client = request(app.getHttpServer())
			const response =
				route === "code"
					? client.post("/verify/document").send({ code: "Q-123" })
					: client.get("/verify/document/certificate/example-key")

			await response.expect(429)

			expect(check).toHaveBeenCalledTimes(1)
			expect(verifyDocument).not.toHaveBeenCalled()
			expect(streamCertificateOfCompletion).not.toHaveBeenCalled()
		}
	)
})
