/* eslint-disable @typescript-eslint/no-explicit-any -- In-memory database boundary for service lifecycle tests. */
import { randomUUID } from "node:crypto"

import { linkDigest } from "./lib/partner-linking"
import { PartnerLinkingService } from "./partner-linking.service"

const mockSecret = "a".repeat(32)
const mockTables: Record<string, any[]> = {}
const mockLocks: unknown[] = []
let mockTransactionTail = Promise.resolve()

jest.mock("@/config/env.config", () => ({
	env: { DATA_ENCRYPTION_KEY: "a".repeat(32) },
	notarioPhAppUrl: () => "https://nph.example.test",
}))
jest.mock("@/modules/v1/auth-profile/lib/effective-app-role", () => ({
	qlegalRoleFromProfiles: (role: string, enp: unknown, client: unknown) =>
		role !== "none" ? role : enp ? "enp" : client ? "client" : "none",
}))
jest.mock("@repo/db/schema", () => {
	const table = (name: string) =>
		new Proxy(
			{ _name: name },
			{
				get: (target, key: string) => (key === "_name" ? target._name : { table: name, name: key }),
			}
		)
	return Object.fromEntries(
		[
			"users",
			"clientProfiles",
			"enpProfiles",
			"integrationApiKeys",
			"integrationUserLinks",
			"integrationLinkRequests",
			"integrationLinkEvents",
			"sessions",
		].map(name => [name, table(name)])
	)
})
jest.mock("drizzle-orm", () => ({
	eq: (column: any, value: unknown) => (row: any) => row[column.name] === value,
	ne: (column: any, value: unknown) => (row: any) => row[column.name] !== value,
	lt: (column: any, value: unknown) => (row: any) =>
		row[column.name] !== null && row[column.name] !== undefined && row[column.name] < value!,
	isNull: (column: any) => (row: any) =>
		row[column.name] === null || row[column.name] === undefined,
	and:
		(...conditions: any[]) =>
		(row: any) =>
			conditions.every(test => !test || test(row)),
	or:
		(...conditions: any[]) =>
		(row: any) =>
			conditions.some(test => test(row)),
	sql: (parts: TemplateStringsArray, ...values: any[]) =>
		parts.join("").includes("lower(")
			? (row: any) => row.email.toLowerCase() === values[1]
			: { parts, values },
}))

function mockDb() {
	return {
		select: (projection?: any) => {
			let table: any,
				predicate = (_row: any) => true,
				limit = Infinity
			const builder: any = {
				from: (value: any) => {
					table = value
					return builder
				},
				where: (value: any) => {
					predicate = value
					return builder
				},
				limit: (value: number) => {
					limit = value
					return builder
				},
				for: () => builder,
				then: (resolve: any, reject: any) =>
					Promise.resolve(
						(mockTables[table._name] ?? [])
							.filter(predicate)
							.slice(0, limit)
							.map(row =>
								projection
									? Object.fromEntries(
											Object.entries(projection).map(([key, col]: any) => [key, row[col.name]])
										)
									: { ...row }
							)
					).then(resolve, reject),
			}
			return builder
		},
		insert: (table: any) => ({
			values: (input: any) => {
				const row = {
					id: randomUUID(),
					status: "pending",
					attempts: 0,
					createdAt: new Date(),
					revokedAt: null,
					...input,
				}
				const save = () => {
					;(mockTables[table._name] ??= []).push(row)
					return [{ ...row }]
				}
				return {
					returning: async () => save(),
					then: (resolve: any) => Promise.resolve(save()).then(resolve),
				}
			},
		}),
		update: (table: any) => ({
			set: (values: any) => ({
				where: async (predicate: any) => {
					for (const row of mockTables[table._name] ?? [])
						if (predicate(row)) Object.assign(row, values)
				},
			}),
		}),
		delete: (table: any) => ({
			where: async (predicate: any) => {
				mockTables[table._name] = (mockTables[table._name] ?? []).filter(row => !predicate(row))
			},
		}),
		execute: async (query: unknown) => {
			mockLocks.push(query)
		},
	}
}
jest.mock("@/common/database/database.client", () => ({
	db: {
		select: (...args: any[]) => (mockDb().select as any)(...args),
		update: (...args: any[]) => (mockDb().update as any)(...args),
		transaction: (fn: any) => {
			const result = mockTransactionTail.then(async () => {
				const snapshot = structuredClone(mockTables)
				try {
					return await fn(mockDb())
				} catch (error) {
					for (const key of Object.keys(mockTables)) delete mockTables[key]
					Object.assign(mockTables, snapshot)
					throw error
				}
			})
			mockTransactionTail = result.then(
				() => undefined,
				() => undefined
			)
			return result
		},
	},
}))

describe("existing-account linking lifecycle", () => {
	const check = jest.fn().mockResolvedValue(undefined)
	const service = new PartnerLinkingService({ check } as any)
	const input = () => ({
		externalOrganizationId: "digiplus",
		externalUserId: "dms-1",
		externalUserName: "DMS User",
		externalUserEmail: "dms@example.test",
		externalActorId: "superadmin-1",
		nphEmail: "nph@example.test",
		idempotencyKey: randomUUID(),
	})
	beforeEach(() => {
		for (const key of Object.keys(mockTables)) delete mockTables[key]
		mockTables.users = [
			{
				id: "nph-1",
				name: "NPH Owner",
				email: "nph@example.test",
				platformRole: "none",
				deletedAt: null,
			},
		]
		mockTables.clientProfiles = [{ userId: "nph-1" }]
		mockTables.integrationApiKeys = [
			{ id: "partner-1", name: "DIGIPLUS", scopes: ["notarization"], revokedAt: null },
		]
		mockLocks.length = 0
		check.mockClear()
	})
	async function approved(overrides = {}) {
		const request = await service.create("partner-1", { ...input(), ...overrides }, "127.0.0.1")
		const approval = await service.approve("nph-1", request.id)
		return {
			request,
			approval,
			confirmation: { id: request.id, code: approval.code, idempotencyKey: randomUUID() },
		}
	}
	it("connects different-email accounts and recovers the same credential after a lost response", async () => {
		const { request, confirmation } = await approved()
		const result = await service.confirm("partner-1", confirmation, "127.0.0.1")
		expect(result.connection).toMatchObject({
			externalUserId: "dms-1",
			externalUserEmail: "dms@example.test",
			nphUser: { id: "nph-1", email: "nph@example.test" },
			capabilities: ["connection:read"],
		})
		expect(await service.confirm("partner-1", confirmation, "127.0.0.1")).toEqual(result)
		expect(mockTables.integrationUserLinks).toHaveLength(1)
		expect(mockTables.integrationUserLinks![0]).toMatchObject({
			source: "link_code",
			accessMode: "connection_only",
		})
		expect(JSON.stringify(mockTables)).not.toContain(result.userToken)
		expect(JSON.stringify(mockTables)).not.toContain(confirmation.code)
		expect(await service.getRequest("partner-1", request.id)).not.toHaveProperty("userToken")
		expect(mockLocks.length).toBeGreaterThan(0)
	})
	it("keeps unknown emails generic and never binds a later registered account", async () => {
		const request = await service.create(
			"partner-1",
			{ ...input(), nphEmail: "later@example.test" },
			"ip"
		)
		expect(request.status).toBe("pending")
		expect(request).not.toHaveProperty("nphUser")
		mockTables.users![0].email = "later@example.test"
		await expect(service.approve("nph-1", request.id)).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
	})
	it("rejects consent by another owner and confirmation by another partner", async () => {
		const { request, confirmation } = await approved()
		await expect(service.consent("nph-other", request.id)).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
		await expect(service.confirm("partner-other", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
	})
	it("commits wrong-code attempts, locks at five, and cannot reset the budget by approving again", async () => {
		const { request, confirmation } = await approved()
		for (let n = 0; n < 5; n++)
			await expect(
				service.confirm("partner-1", { ...confirmation, code: "WRONG" }, "ip")
			).rejects.toMatchObject({ code: "LINK_CODE_INVALID" })
		expect(mockTables.integrationLinkRequests![0]).toMatchObject({
			attempts: 5,
			status: "locked",
			codeHash: null,
		})
		await expect(service.approve("nph-1", request.id)).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
		await expect(service.confirm("partner-1", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_CODE_INVALID",
		})
	})
	it("rejects expired codes and requests", async () => {
		const { request, confirmation } = await approved()
		mockTables.integrationLinkRequests![0].codeExpiresAt = new Date(0)
		await expect(service.confirm("partner-1", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_CODE_INVALID",
		})
		mockTables.integrationLinkRequests![0].expiresAt = new Date(0)
		expect((await service.getRequest("partner-1", request.id)).status).toBe("expired")
		await expect(service.approve("nph-1", request.id)).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
	})
	it("makes request creation idempotent but rejects changed identity", async () => {
		const payload = input()
		const first = await service.create("partner-1", payload, "ip")
		expect(await service.create("partner-1", payload, "ip")).toEqual(first)
		await expect(
			service.create("partner-1", { ...payload, externalUserId: "different" }, "ip")
		).rejects.toMatchObject({ code: "LINK_IDEMPOTENCY_CONFLICT" })
	})
	it("requires the original confirmation operation and expires encrypted recovery", async () => {
		const { confirmation } = await approved()
		await service.confirm("partner-1", confirmation, "ip")
		await expect(
			service.confirm("partner-1", { ...confirmation, idempotencyKey: randomUUID() }, "ip")
		).rejects.toMatchObject({ code: "LINK_CODE_INVALID" })
		mockTables.integrationLinkRequests![0].responseExpiresAt = new Date(0)
		await service.cleanup()
		expect(mockTables.integrationLinkRequests![0].responseEncrypted).toBeNull()
		await expect(service.confirm("partner-1", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_RECOVERY_EXPIRED",
		})
	})
	it("preserves the NPH ID through an email change and denies a disabled account", async () => {
		const { confirmation } = await approved()
		mockTables.users![0].email = "changed@example.test"
		const result = await service.confirm("partner-1", confirmation, "ip")
		expect(result.connection.nphUser).toMatchObject({ id: "nph-1", email: "changed@example.test" })
		mockTables.users![0].deletedAt = new Date()
		expect((await service.getConnection("partner-1", result.connection.id)).status).toBe(
			"unavailable"
		)
		await expect(service.confirm("partner-1", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
	})
	it("rejects another DMS user mapping to the same NPH account", async () => {
		const first = await approved()
		await service.confirm("partner-1", first.confirmation, "ip")
		const second = await service.create("partner-1", { ...input(), externalUserId: "dms-2" }, "ip")
		await expect(service.approve("nph-1", second.id)).rejects.toMatchObject({
			code: "LINK_CONFLICT",
		})
	})
	it("does not replace an existing legacy notarization link", async () => {
		mockTables.integrationUserLinks = [
			{ id: "legacy", apiKeyId: "partner-1", userId: "nph-1", source: "connect", revokedAt: null },
		]
		const request = await service.create("partner-1", input(), "ip")
		await expect(service.approve("nph-1", request.id)).rejects.toMatchObject({
			code: "LINK_CONFLICT",
		})
	})
	it("rejects one pending request and cannot confirm its former code", async () => {
		const { request, confirmation } = await approved()
		await service.reject("nph-1", request.id)
		await expect(service.confirm("partner-1", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_CODE_INVALID",
		})
	})
	it("disconnects idempotently, blocks recovery, and permits fresh consent", async () => {
		const { confirmation } = await approved()
		const result = await service.confirm("partner-1", confirmation, "ip")
		await expect(service.revoke(result.connection.id, { userId: "other" })).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
		await service.revoke(result.connection.id, { userId: "nph-1" })
		await service.revoke(result.connection.id, { apiKeyId: "partner-1" })
		await expect(service.confirm("partner-1", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
		const next = await approved()
		expect((await service.confirm("partner-1", next.confirmation, "ip")).connection.id).not.toBe(
			result.connection.id
		)
		expect(mockTables.integrationLinkEvents!.filter(row => row.event === "revoked")).toHaveLength(1)
	})
	it("serializes duplicate confirmations without creating duplicate connections", async () => {
		// This boundary serializes transactions; real PostgreSQL lock/unique-index behavior needs staging validation.
		const { confirmation } = await approved()
		const results = await Promise.all([
			service.confirm("partner-1", confirmation, "ip"),
			service.confirm("partner-1", confirmation, "ip"),
		])
		expect(results[0]!.userToken).toBe(results[1]!.userToken)
		expect(mockTables.integrationUserLinks).toHaveLength(1)
	})
	it("binds code digests to the request and server key", () => {
		const digest = linkDigest(mockSecret, "request-1", "23456789AB")
		expect(digest).not.toBe(linkDigest(mockSecret, "request-2", "23456789AB"))
		expect(digest).not.toBe(linkDigest("b".repeat(32), "request-1", "23456789AB"))
	})
	it("rejects two approved requests trying to bind the same DMS user to different NPH clients", async () => {
		const first = await approved()
		mockTables.users!.push({
			id: "nph-2",
			name: "Second Owner",
			email: "second@example.test",
			platformRole: "none",
			deletedAt: null,
		})
		mockTables.clientProfiles!.push({ userId: "nph-2" })
		const second = await service.create(
			"partner-1",
			{ ...input(), nphEmail: "second@example.test" },
			"ip"
		)
		const secondCode = await service.approve("nph-2", second.id)
		await service.confirm("partner-1", first.confirmation, "ip")
		await expect(
			service.confirm(
				"partner-1",
				{ id: second.id, code: secondCode.code, idempotencyKey: randomUUID() },
				"ip"
			)
		).rejects.toMatchObject({ code: "LINK_CONFLICT" })
		expect(mockTables.integrationUserLinks).toHaveLength(1)
	})
	it("refuses confirmation if the partner key is revoked after consent", async () => {
		const { confirmation } = await approved()
		mockTables.integrationApiKeys![0].revokedAt = new Date()
		await expect(service.confirm("partner-1", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
		expect(mockTables.integrationUserLinks ?? []).toHaveLength(0)
	})
	it("invalidates the prior code on regeneration and preserves failed attempts", async () => {
		const { request, confirmation } = await approved()
		await expect(
			service.confirm("partner-1", { ...confirmation, code: "WRONG" }, "ip")
		).rejects.toMatchObject({ code: "LINK_CODE_INVALID" })
		const replacement = await service.approve("nph-1", request.id)
		await expect(service.confirm("partner-1", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_CODE_INVALID",
		})
		expect(mockTables.integrationLinkRequests![0].attempts).toBe(2)
		expect(
			(await service.confirm("partner-1", { ...confirmation, code: replacement.code }, "ip"))
				.connection.status
		).toBe("connected")
	})
	it("rechecks client eligibility after approval", async () => {
		const { confirmation } = await approved()
		mockTables.users![0].platformRole = "admin"
		await expect(service.confirm("partner-1", confirmation, "ip")).rejects.toMatchObject({
			code: "LINK_UNAVAILABLE",
		})
	})
})
