import { BadRequestException, NotFoundException, PayloadTooLargeException } from "@nestjs/common"
import { existsSync } from "node:fs"
import { readFile, rm } from "node:fs/promises"
import type { Express } from "express"

import { fileObjects, uploadSessions } from "@repo/db/schema"

import { maxBytesForBucket } from "./file-buckets"
import type { FilesService } from "./files.service"
import { RESUMABLE_UPLOAD_MAX_BYTES, ResumableUploadsService } from "./resumable-uploads.service"

type SessionRow = {
	id: string
	userId: string
	filename: string
	mime: string
	totalBytes: number
	receivedBytes: number
	tempPath: string
	completedFileObjectId: string | null
	updatedAt: Date
}

const mockStore: { session: SessionRow | null; storedMime: string | null; deleted: number } = {
	session: null,
	storedMime: null,
	deleted: 0,
}

jest.mock("@/config/env.config", () => ({ env: {} }))

jest.mock("@/common/database/database.client", () => {
	const select = () => {
		let table: unknown
		const node: Record<string, unknown> = {}
		node.from = (t: unknown) => {
			table = t
			return node
		}
		const rows = () => {
			if (table === fileObjects) return mockStore.storedMime ? [{ mime: mockStore.storedMime }] : []
			return mockStore.session ? [mockStore.session] : []
		}
		node.where = () => node
		node.limit = () => node
		node.for = () => node
		node.then = (resolve: (value: unknown) => void, reject: (e: unknown) => void) =>
			Promise.resolve(rows()).then(resolve, reject)
		return node
	}
	const update = (table: unknown) => ({
		set: (values: Partial<SessionRow>) => ({
			where: async () => {
				if (table === uploadSessions && mockStore.session) Object.assign(mockStore.session, values)
			},
		}),
	})
	const db = {
		select,
		update,
		insert: () => ({
			values: (values: Omit<SessionRow, "id" | "completedFileObjectId">) => ({
				returning: async () => {
					mockStore.session = { ...values, id: "up-1", completedFileObjectId: null }
					return [{ id: "up-1" }]
				},
			}),
		}),
		delete: () => ({
			where: async () => {
				mockStore.deleted += 1
				mockStore.session = null
			},
		}),
		transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
	}
	return { db }
})

function makeService() {
	const files = {
		uploadOpenDocumentForClient: jest.fn(async (_args: { file: Express.Multer.File }) => ({
			fileObjectId: "fo-1",
		})),
	}
	return {
		service: new ResumableUploadsService(files as unknown as FilesService),
		files,
	}
}

describe("ResumableUploadsService", () => {
	afterEach(async () => {
		if (mockStore.session) await rm(mockStore.session.tempPath, { force: true })
		mockStore.session = null
		mockStore.storedMime = null
		mockStore.deleted = 0
	})

	it("refuses a declared size that is not a positive integer", async () => {
		const { service } = makeService()
		for (const totalBytes of [0, -1, 1.5, Number.NaN]) {
			await expect(
				service.begin({ userId: "u1", filename: "a.pdf", mime: "application/pdf", totalBytes })
			).rejects.toBeInstanceOf(BadRequestException)
		}
	})

	it("refuses at begin a declared size over the documents bucket cap, and accepts the cap", async () => {
		const { service } = makeService()
		expect(RESUMABLE_UPLOAD_MAX_BYTES).toBe(maxBytesForBucket("qlegal-documents"))
		expect(RESUMABLE_UPLOAD_MAX_BYTES).toBe(50 * 1024 * 1024)
		for (const totalBytes of [RESUMABLE_UPLOAD_MAX_BYTES + 1, 4 * 1024 * 1024 * 1024]) {
			await expect(
				service.begin({ userId: "u1", filename: "a.pdf", mime: "application/pdf", totalBytes })
			).rejects.toBeInstanceOf(PayloadTooLargeException)
		}
		expect(mockStore.session).toBeNull()

		await expect(
			service.begin({
				userId: "u1",
				filename: "a.pdf",
				mime: "application/pdf",
				totalBytes: RESUMABLE_UPLOAD_MAX_BYTES,
			})
		).resolves.toMatchObject({ receivedBytes: 0 })
	})

	it("keeps only the extension of the client's file name in the fragment path", async () => {
		const { service } = makeService()
		await service.begin({
			userId: "u1",
			filename: "../../etc/passwd.pdf",
			mime: "application/pdf",
			totalBytes: 4,
		})
		expect(mockStore.session!.tempPath.startsWith(ResumableUploadsService.fragmentDir)).toBe(true)
		expect(mockStore.session!.tempPath).not.toContain("passwd")
		expect(mockStore.session!.tempPath.endsWith(".pdf")).toBe(true)
	})

	it("appends only at the server's offset and reports what is on disk", async () => {
		const { service } = makeService()
		const { uploadId } = await service.begin({
			userId: "u1",
			filename: "a.pdf",
			mime: "application/pdf",
			totalBytes: 6,
		})

		await expect(service.append("u1", uploadId, 0, Buffer.from("abc"))).resolves.toEqual({
			receivedBytes: 3,
		})
		await expect(service.append("u1", uploadId, 0, Buffer.from("abc"))).rejects.toThrow(
			"it holds 3 bytes"
		)
		await expect(service.append("u1", uploadId, 3, Buffer.from("defg"))).rejects.toThrow(
			"exceed the declared total"
		)
		await expect(service.append("u1", uploadId, 3, Buffer.alloc(0))).rejects.toThrow("empty")
		await expect(service.append("u1", uploadId, 3, Buffer.from("def"))).resolves.toEqual({
			receivedBytes: 6,
		})
		await expect(service.status("u1", uploadId)).resolves.toEqual({
			uploadId,
			receivedBytes: 6,
			totalBytes: 6,
		})
		expect(await readFile(mockStore.session!.tempPath, "utf8")).toBe("abcdef")
	})

	it("refuses to complete a short upload", async () => {
		const { service, files } = makeService()
		const { uploadId } = await service.begin({
			userId: "u1",
			filename: "a.pdf",
			mime: "application/pdf",
			totalBytes: 6,
		})
		await service.append("u1", uploadId, 0, Buffer.from("abc"))
		await expect(service.complete("u1", uploadId)).rejects.toThrow("3 of 6 bytes")
		expect(files.uploadOpenDocumentForClient).not.toHaveBeenCalled()
	})

	it("completes through the open-pool upload path, once, answering with the stored mime", async () => {
		const { service, files } = makeService()
		const { uploadId } = await service.begin({
			userId: "u1",
			filename: "contract.pdf",
			mime: "application/pdf",
			totalBytes: 3,
		})
		await service.append("u1", uploadId, 0, Buffer.from("abc"))
		mockStore.storedMime = "application/pdf"

		await expect(service.complete("u1", uploadId, "personal")).resolves.toEqual({
			fileObjectId: "fo-1",
			mimeType: "application/pdf",
		})
		const handed = files.uploadOpenDocumentForClient.mock.calls[0]![0] as {
			file: Express.Multer.File
			activeContext?: string
		}
		expect(handed.file.originalname).toBe("contract.pdf")
		expect(handed.file.size).toBe(3)
		expect(handed.activeContext).toBe("personal")

		// A retried completion returns the same file without storing a second one.
		await expect(service.complete("u1", uploadId)).resolves.toEqual({
			fileObjectId: "fo-1",
			mimeType: "application/pdf",
		})
		expect(files.uploadOpenDocumentForClient).toHaveBeenCalledTimes(1)
		await expect(service.append("u1", uploadId, 3, Buffer.from("x"))).rejects.toThrow(
			"already been completed"
		)
	})

	it("answers an unknown upload as not found", async () => {
		const { service } = makeService()
		await expect(service.status("u1", "missing")).rejects.toBeInstanceOf(NotFoundException)
	})

	it("purges an abandoned fragment and its session", async () => {
		const { service } = makeService()
		const { uploadId } = await service.begin({
			userId: "u1",
			filename: "a.pdf",
			mime: "application/pdf",
			totalBytes: 6,
		})
		await service.append("u1", uploadId, 0, Buffer.from("abc"))
		const fragment = mockStore.session!.tempPath
		await expect(service.purgeAbandoned()).resolves.toBe(1)
		expect(existsSync(fragment)).toBe(false)
		expect(mockStore.deleted).toBe(1)
	})
})
