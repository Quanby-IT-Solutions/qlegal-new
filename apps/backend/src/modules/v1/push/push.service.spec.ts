import { pushDeviceTokens } from "@repo/db/schema"

import { PushService } from "./push.service"

type Call = { op: string; table?: unknown; arg?: unknown }

const mockCalls: Call[] = []
let mockSelectRows: unknown[] = []

jest.mock("@/common/database/database.client", () => {
	const chain = (op: string) => {
		const node: Record<string, unknown> = {}
		for (const method of ["values", "onConflictDoUpdate", "set", "where", "from"]) {
			node[method] = (arg: unknown) => {
				mockCalls.push({ op: `${op}.${method}`, arg })
				return node
			}
		}
		node.then = (resolve: (value: unknown) => void) => resolve(op === "select" ? mockSelectRows : [])
		return node
	}
	return {
		db: {
			insert: (table: unknown) => {
				mockCalls.push({ op: "insert", table })
				return chain("insert")
			},
			update: (table: unknown) => {
				mockCalls.push({ op: "update", table })
				return chain("update")
			},
			select: (arg: unknown) => {
				mockCalls.push({ op: "select", arg })
				return chain("select")
			},
			delete: () => {
				throw new Error("push tokens are retired, never deleted")
			},
		},
	}
})

function argOf(op: string): Record<string, unknown> {
	const call = mockCalls.find(c => c.op === op)
	if (!call) throw new Error(`no ${op} call`)
	return call.arg as Record<string, unknown>
}

describe("PushService", () => {
	beforeEach(() => {
		mockCalls.length = 0
		mockSelectRows = []
	})

	it("registers one row per device, upserting on user and device", async () => {
		const service = new PushService()
		await expect(
			service.register("u1", { deviceId: "d1", platform: "android", token: "t1" })
		).resolves.toEqual({ ok: true })

		expect(mockCalls[0]).toMatchObject({ op: "insert", table: pushDeviceTokens })
		expect(argOf("insert.values")).toMatchObject({
			userId: "u1",
			deviceId: "d1",
			platform: "android",
			token: "t1",
			retiredAt: null,
		})
		const upsert = argOf("insert.onConflictDoUpdate") as {
			target: unknown[]
			set: Record<string, unknown>
		}
		expect(upsert.target).toEqual([pushDeviceTokens.userId, pushDeviceTokens.deviceId])
		// A device signing back in is un-retired and gets its rotated token.
		expect(upsert.set).toMatchObject({ token: "t1", platform: "android", retiredAt: null })
		expect(upsert.set.updatedAt).toBeInstanceOf(Date)
	})

	it("retires the device on sign-out instead of deleting it, and always acknowledges", async () => {
		const service = new PushService()
		await expect(service.deregister("u1", { deviceId: "d1" })).resolves.toEqual({ ok: true })
		await expect(service.deregister("u1", { deviceId: "d1" })).resolves.toEqual({ ok: true })

		expect(mockCalls.filter(c => c.op === "update")).toHaveLength(2)
		const set = argOf("update.set")
		expect(set.retiredAt).toBeInstanceOf(Date)
		expect(set.updatedAt).toBeInstanceOf(Date)
	})

	it("returns only live tokens for a fan-out", async () => {
		mockSelectRows = [{ token: "t1", platform: "ios" }]
		const service = new PushService()
		await expect(service.activeTokensFor("u1")).resolves.toEqual([
			{ token: "t1", platform: "ios" },
		])
		expect(mockCalls.some(c => c.op === "select.where")).toBe(true)
	})
})
