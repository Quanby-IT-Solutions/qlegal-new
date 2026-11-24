import { appointments, paymentIntents } from "@repo/db/schema"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

const state: {
	intents: Array<{ id: string }>
	deletes: unknown[]
	selectError: Error | null
} = { intents: [], deletes: [], selectError: null }

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => {
			if (state.selectError) throw state.selectError
			const node: Record<string, unknown> = {}
			node.from = jest.fn((table: unknown) => {
				expect(table).toBe(paymentIntents)
				return node
			})
			node.where = jest.fn(() => node)
			node.limit = jest.fn(async () => state.intents)
			return node
		}),
		delete: jest.fn((table: unknown) => ({
			where: jest.fn(async () => {
				state.deletes.push(table)
			}),
		})),
	},
}))

function service() {
	const warn = jest.fn()
	const instance = Object.create(DocumentReviewRequestsService.prototype) as {
		log: { warn: jest.Mock }
		removeUnusedQuoteShell(id: string | null): Promise<void>
	}
	instance.log = { warn }
	return { instance, warn }
}

describe("removeUnusedQuoteShell", () => {
	beforeEach(() => {
		state.intents = []
		state.deletes = []
		state.selectError = null
	})

	it("removes a quote appointment no payment ever touched", async () => {
		await service().instance.removeUnusedQuoteShell("shell-1")
		expect(state.deletes).toEqual([appointments])
	})

	it("keeps one with payment history", async () => {
		state.intents = [{ id: "intent-1" }]
		await service().instance.removeUnusedQuoteShell("shell-1")
		expect(state.deletes).toEqual([])
	})

	it("does nothing when the review has none", async () => {
		await service().instance.removeUnusedQuoteShell(null)
		expect(state.deletes).toEqual([])
	})

	it("never fails the acceptance", async () => {
		state.selectError = new Error("db down")
		const { instance, warn } = service()
		await expect(instance.removeUnusedQuoteShell("shell-1")).resolves.toBeUndefined()
		expect(state.deletes).toEqual([])
		expect(warn).toHaveBeenCalledTimes(1)
	})
})
