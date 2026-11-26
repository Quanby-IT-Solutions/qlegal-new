/**
 * T-014: Contract AI reads a file by id. Being in the file's org is not enough; the caller must be
 * able to open it (uploader, job party, firm admin, platform admin), so a QR-joined client can't
 * run AI over another member's file.
 */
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
		const svc = new ContractAiService(files as never, {} as never, {} as never, {} as never)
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
})
