import { BadRequestException } from "@nestjs/common"
import { getTableName } from "drizzle-orm"

import { db } from "@/common/database/database.client"

import { AdminManualIdentityService } from "./admin-manual-identity.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), transaction: jest.fn() },
}))
jest.mock("../files/files.service", () => ({ FilesService: class {} }))

type Row = Record<string, unknown>

function chain(rows: Row[]) {
	const self: Record<string, unknown> = {}
	for (const method of ["where", "orderBy", "limit", "leftJoin"]) self[method] = () => self
	self.then = (resolve: (v: Row[]) => unknown, reject?: (e: unknown) => unknown) =>
		Promise.resolve(rows).then(resolve, reject)
	return self
}

type Write = { kind: "insert" | "update"; table: string; values: Row }

function installDb(tables: Record<string, Row[]>, writes: Write[]) {
	;(db.select as jest.Mock).mockImplementation(() => ({
		from: (table: unknown) => chain(tables[getTableName(table as never)] ?? []),
	}))
	const tx = {
		insert: (table: unknown) => ({
			values: (values: Row) => {
				const name = getTableName(table as never)
				writes.push({ kind: "insert", table: name, values })
				if (name === "hyperverge_transactions") {
					const row = { id: "manual-1", ...values }
					tables.hyperverge_transactions = [row, ...(tables.hyperverge_transactions ?? [])]
				}
				return { returning: async () => [{ id: "manual-1" }] }
			},
		}),
		update: (table: unknown) => ({
			set: (values: Row) => ({
				where: async () => {
					const name = getTableName(table as never)
					writes.push({ kind: "update", table: name, values })
					for (const row of tables[name] ?? []) Object.assign(row, values)
				},
			}),
		}),
	}
	;(db.transaction as jest.Mock).mockImplementation(async (cb: (t: unknown) => unknown) => cb(tx))
}

const NOW = new Date("2026-12-07T04:00:00.000Z")

function baseTables(): Record<string, Row[]> {
	return {
		users: [
			{
				id: "user-1",
				name: "Juan Dela Cruz",
				email: "juan@example.com",
				kycBypass: false,
				deletedAt: null,
			},
		],
		client_profiles: [
			{
				userId: "user-1",
				identityStatus: "failed",
				latestHypervergeTxnId: "hv-old",
				firstName: "Juan",
				lastName: "Dela Cruz",
			},
		],
		enp_profiles: [],
		file_objects: [
			{
				id: "fo-front",
				bucket: "qlegal-kyc",
				purpose: "kyc_id",
				ownerUserId: "user-1",
				mime: "image/jpeg",
				sizeBytes: 1000,
				deletedAt: null,
			},
		],
		hyperverge_transactions: [
			{
				id: "hv-old",
				userId: "user-1",
				status: "fail",
				source: "hyperverge",
				rawResponseJson: { workflowKind: "onboarding" },
				createdAt: NOW,
				updatedAt: NOW,
			},
		],
	}
}

const input = {
	userId: "user-1",
	idType: "Philippine Postal ID" as const,
	idNumber: "PRN 1234 5678",
	dateOfIssue: "2023-03-14",
	placeOfIssue: "PHLPost Legazpi",
	expiryKind: "dated" as const,
	validUntil: "2028-03-14",
	reason: "ID type not supported by HyperVerge",
	frontFileObjectId: "fo-front",
	skipLiveness: true,
}

describe("AdminManualIdentityService.save", () => {
	const files = {
		getSignedDownloadUrlById: jest.fn(async (id: string) => ({
			url: `https://signed.invalid/${id}`,
			expiresInSeconds: 300,
		})),
	}

	it("records the ID, verifies the profile, skips liveness and audits without the full number", async () => {
		const tables = baseTables()
		const writes: Write[] = []
		installDb(tables, writes)
		const service = new AdminManualIdentityService(files as never)

		const summary = await service.save(input, "admin-1")

		const txn = writes.find(w => w.table === "hyperverge_transactions")?.values
		expect(txn).toMatchObject({
			userId: "user-1",
			hvTransactionId: null,
			status: "success",
			source: "admin_manual",
			idImageFileId: "fo-front",
			idImageBackFileId: null,
			verifiedByUserId: "admin-1",
		})
		expect((txn?.ocrJson as Row).mergedFields).toMatchObject({
			idType: "Philippine Postal ID",
			idNumber: "PRN 1234 5678",
			dateOfIssue: "2023-03-14",
			placeOfIssue: "PHLPost Legazpi",
			expiryDate: "2028-03-14",
		})
		const profile = writes.find(w => w.table === "client_profiles")?.values
		expect(profile).toMatchObject({
			identityStatus: "verified",
			latestHypervergeTxnId: "manual-1",
			governmentIdType: "Philippine Postal ID",
			governmentIdExpiryKind: "dated",
		})
		expect((profile?.governmentIdValidUntil as Date).toISOString()).toBe("2028-03-14T12:00:00.000Z")
		expect(profile).not.toHaveProperty("firstName")
		expect(writes.find(w => w.table === "users")?.values).toMatchObject({ kycBypass: true })
		const audit = writes.find(w => w.table === "audit_events")?.values
		expect(audit).toMatchObject({
			eventType: "admin_user_manual_id_recorded",
			targetId: "user-1",
		})
		expect(JSON.stringify(audit)).not.toContain("1234 5678")
		expect((audit?.payload as Row).idNumberMasked).toBe("****5678")
		expect((audit?.payload as Row).previousTxnId).toBe("hv-old")

		expect(summary.identityStatus).toBe("verified")
		expect(summary.manual).toMatchObject({
			txnId: "manual-1",
			idType: "Philippine Postal ID",
			idNumber: "PRN 1234 5678",
			reason: "ID type not supported by HyperVerge",
			front: { fileObjectId: "fo-front", url: "https://signed.invalid/fo-front" },
			back: null,
		})
		expect(summary.latestHyperverge).toMatchObject({ status: "fail" })
	})

	it("leaves the liveness bypass alone when the checkbox is off", async () => {
		const tables = baseTables()
		const writes: Write[] = []
		installDb(tables, writes)
		await new AdminManualIdentityService(files as never).save(
			{ ...input, skipLiveness: false },
			"admin-1"
		)
		expect(writes.some(w => w.table === "users")).toBe(false)
	})

	it.each([
		["another user's file", { ownerUserId: "user-2" }],
		["a non-KYC file", { purpose: "document" }],
		["a PDF", { mime: "application/pdf" }],
	])("refuses %s and writes nothing", async (_, patch) => {
		const tables = baseTables()
		Object.assign(tables.file_objects![0]!, patch)
		const writes: Write[] = []
		installDb(tables, writes)
		await expect(
			new AdminManualIdentityService(files as never).save(input, "admin-1")
		).rejects.toBeInstanceOf(BadRequestException)
		expect(writes).toHaveLength(0)
	})

	it("refuses a user with no client or ENP profile", async () => {
		const tables = baseTables()
		tables.client_profiles = []
		const writes: Write[] = []
		installDb(tables, writes)
		await expect(
			new AdminManualIdentityService(files as never).save(input, "admin-1")
		).rejects.toBeInstanceOf(BadRequestException)
		expect(writes).toHaveLength(0)
	})
})
