/**
 * T-014: Contract AI reads a file by id. Being in the file's org is not enough; the caller must be
 * able to open it (uploader, job party, firm admin, platform admin), so a QR-joined client can't
 * run AI over another member's file.
 */

import "@/test-support/signing-spec-env"

import { randomBytes } from "node:crypto"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { ContractAiService } from "./contract-ai.service"

process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex")

jest.mock("../files/files.service", () => ({ FilesService: class {} }))

describe("ContractAiService.assertFileInTenant (T-014)", () => {
	const row = { id: "f1", s3Key: "k/f1.pdf" }
	const qrClient = {
		userId: "cli-b",
		role: "client",
		subOrgIds: ["firm"],
		adminSubOrgIds: [],
	} as unknown as QlegalSessionContext

	function make(canOpen: boolean) {
		const files = {
			getActiveRecordForTenant: jest.fn().mockResolvedValue(row),
			userCanAccessFile: jest.fn().mockResolvedValue(canOpen),
		}
		const rateLimit = { check: jest.fn().mockResolvedValue(undefined) }
		const svc = new ContractAiService(
			files as never,
			{} as never,
			{ mint: jest.fn().mockReturnValue("t") } as never,
			rateLimit as never
		)
		// The stubbed (unconfigured) AI path: it must not short-circuit the file check.
		jest
			.spyOn(svc as unknown as { isAiConfigured: () => boolean }, "isAiConfigured")
			.mockReturnValue(false)
		return { svc, files }
	}

	it("refuses a firm file the caller can't open (QR-joined client, another member's file)", async () => {
		const { svc, files } = make(false)
		await expect(svc.assertFileInTenant("f1", ["firm"], qrClient)).rejects.toMatchObject({
			code: "NOT_FOUND",
		})
		expect(files.userCanAccessFile).toHaveBeenCalledWith("f1", qrClient)
	})

	it("returns the file when the caller may open it", async () => {
		const { svc } = make(true)
		await expect(svc.assertFileInTenant("f1", ["firm"], qrClient)).resolves.toBe(row)
	})

	it("chat refuses another member's fileObjectId even when AI is unconfigured", async () => {
		const { svc, files } = make(false)
		await expect(
			svc.chat("cli-b", ["firm"], { message: "hi", fileObjectId: "f1" }, qrClient)
		).rejects.toMatchObject({ code: "NOT_FOUND" })
		expect(files.userCanAccessFile).toHaveBeenCalledWith("f1", qrClient)
	})

	it("chat still answers (stub) with no file, or with a file the caller may open", async () => {
		const { svc } = make(true)
		await expect(svc.chat("cli-a", ["firm"], { message: "hi" }, qrClient)).resolves.toMatchObject({
			reply: expect.any(String),
		})
		await expect(
			svc.chat("cli-a", ["firm"], { message: "hi", fileObjectId: "f1" }, qrClient)
		).resolves.toMatchObject({ reply: expect.any(String) })
	})

	it("analyze refuses another member's fileObjectId even when AI is unconfigured", async () => {
		const { svc } = make(false)
		await expect(
			svc.analyze("cli-b", ["firm"], { fileObjectId: "f1", analysisType: "summary" }, qrClient)
		).rejects.toMatchObject({ code: "NOT_FOUND" })
	})
})
