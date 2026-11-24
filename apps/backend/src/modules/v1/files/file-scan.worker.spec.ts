import { Readable } from "node:stream"

import { db } from "@/common/database/database.client"

import { FileScanWorker } from "./file-scan.worker"

jest.mock("@/config/env.config", () => ({
	env: { FILE_SCAN_OPERATOR_EMAIL: "security@example.test" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn(), execute: jest.fn() },
}))

function chainedUpdate(values: Array<Record<string, unknown>>) {
	return jest.fn().mockReturnValue({
		set: jest.fn((value: Record<string, unknown>) => {
			values.push(value)
			return { where: jest.fn().mockResolvedValue(undefined) }
		}),
	})
}

describe("FileScanWorker", () => {
	const mockDb = db as unknown as { select: jest.Mock; update: jest.Mock }
	const notifier = { infected: jest.fn(), exhausted: jest.fn() }
	const storage = {
		openReadStream: jest.fn().mockResolvedValue({ stream: Readable.from([Buffer.from("bytes")]) }),
		putObjectFromFile: jest.fn(),
		copyObject: jest.fn(),
		getSignedGetUrl: jest.fn(),
		deleteObject: jest.fn(),
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReturnValue({
			from: jest.fn().mockReturnValue({
				innerJoin: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([
							{
								id: "file-eicar",
								bucket: "qlegal-documents",
								s3Key: "sub-org/file-eicar",
								ownerEmail: "owner@example.test",
							},
						]),
					}),
				}),
			}),
		})
	})

	it("transitions a detected EICAR upload from pending to infected and notifies its owner", async () => {
		const updates: Array<Record<string, unknown>> = []
		mockDb.update.mockImplementation(chainedUpdate(updates))
		const scanner = {
			scanStream: jest.fn().mockResolvedValue({
				infected: true,
				signature: "Win.Test.EICAR_HDB-1",
			}),
		}
		const worker = new FileScanWorker(storage, scanner as never, notifier as never)

		await (worker as any).process({ id: 1, file_object_id: "file-eicar", attempts: 1 })

		expect(updates).toEqual(
			expect.arrayContaining([
				{ virusScanStatus: "pending" },
				{ virusScanStatus: "infected" },
				expect.objectContaining({ status: "complete" }),
			])
		)
		expect(notifier.infected).toHaveBeenCalledWith({
			email: "owner@example.test",
			fileId: "file-eicar",
			signature: "Win.Test.EICAR_HDB-1",
		})
	})

	it("marks the file error and raises an operator alert when the final retry fails", async () => {
		const updates: Array<Record<string, unknown>> = []
		mockDb.update.mockImplementation(chainedUpdate(updates))
		const scanner = { scanStream: jest.fn().mockRejectedValue(new Error("clamd unavailable")) }
		const worker = new FileScanWorker(storage, scanner as never, notifier as never)

		await (worker as any).process({ id: 1, file_object_id: "file-eicar", attempts: 3 })

		expect(updates).toEqual(
			expect.arrayContaining([
				{ virusScanStatus: "pending" },
				{ virusScanStatus: "error" },
				expect.objectContaining({ status: "failed", lastError: "clamd unavailable" }),
			])
		)
		expect(notifier.exhausted).toHaveBeenCalledWith({
			operatorEmail: "security@example.test",
			fileId: "file-eicar",
			reason: "clamd unavailable",
		})
	})
})
