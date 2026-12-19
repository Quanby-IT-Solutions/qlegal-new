import { AVERAGE_MAX_NOTARIZATION_SECONDS, HomeService } from "./home.service"

jest.mock("@/config/env.config", () => ({
	env: new Proxy(
		{ NODE_ENV: "test" },
		{ get: (target, key) => (key in target ? target[key as keyof typeof target] : undefined) }
	),
	publicAppUrl: () => "http://localhost:3000",
}))

jest.mock("@/modules/v1/files/file-storage.adapter", () => ({
	hasS3Credentials: jest.fn().mockReturnValue(false),
}))

type Captured = { wheres: unknown[] }

const captured: Captured = { wheres: [] }
let nextRows: unknown[] = []

jest.mock("@/common/database/database.client", () => {
	const chain: Record<string, unknown> = {}
	const passthrough = () => chain
	chain.select = passthrough
	chain.from = passthrough
	chain.innerJoin = passthrough
	chain.where = (clause: unknown) => {
		captured.wheres.push(clause)
		return Promise.resolve(nextRows)
	}
	return { db: chain }
})

function renderSql(node: unknown): { text: string; params: unknown[] } {
	const text: string[] = []
	const params: unknown[] = []
	const walk = (n: any) => {
		if (n === null || n === undefined) return
		if (Array.isArray(n)) return n.forEach(walk)
		if (typeof n === "number") {
			params.push(n)
			text.push(String(n))
			return
		}
		if (typeof n !== "object") return
		if (Array.isArray(n.queryChunks)) return n.queryChunks.forEach(walk)
		if (typeof n.name === "string" && n.table) {
			text.push(n.name)
			return
		}
		if (Array.isArray(n.value) && n.constructor?.name === "StringChunk") {
			text.push(n.value.join(""))
			return
		}
		if (typeof n === "number") {
			params.push(n)
			text.push(String(n))
			return
		}
		if ("value" in n && !("queryChunks" in n)) {
			params.push(n.value)
			text.push("?")
			return
		}
	}
	walk(node)
	return { text: text.join(" "), params }
}

describe("HomeService live analytics average notarization time", () => {
	beforeEach(() => {
		captured.wheres = []
		nextRows = []
	})

	it("caps abandoned sessions at 2 hours", () => {
		expect(AVERAGE_MAX_NOTARIZATION_SECONDS).toBe(7200)
	})

	it("excludes ended notarizations longer than 2 hours from the 30-day average", async () => {
		nextRows = [{ seconds: "904.4", sampleSize: 377 }]
		const result = await new HomeService().getLiveAnalytics()

		// 5 queries run in parallel; the average query is the one that filters ended notarizations.
		const rendered = captured.wheres.map(renderSql)
		const average = rendered.find(r => r.text.includes("ended_at") && r.text.includes("started_at"))
		expect(average).toBeDefined()
		expect(average!.text).toMatch(/extract\(epoch from \(\s*ended_at\s*-\s*started_at\s*\)\) <=\s*7200/)
		expect(average!.params).toContain(7200)
		expect(result.averageNotarizationSeconds).toBe(904)
		expect(result.averageSampleSize).toBe(377)
	})

	it("returns a null average when no sessions qualify", async () => {
		nextRows = [{ seconds: null, sampleSize: 0 }]
		const result = await new HomeService().getLiveAnalytics()
		expect(result.averageNotarizationSeconds).toBeNull()
		expect(result.averageSampleSize).toBe(0)
	})
})
