import { describe, expect, it } from "vitest"

import { directoryRotationSeed, rotationRank, rotationRanks } from "./directory-rotation"

const IDS = Array.from({ length: 200 }, (_, i) => `enp-${i}`)

function orderFor(seed: string): string[] {
	const rank = rotationRanks(IDS, seed)
	return [...IDS].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0))
}

describe("directory rotation", () => {
	it("gives one viewer the same order all day", () => {
		// The list must not rearrange between pages, or while someone types in the search box.
		expect(orderFor("2026-10-30:viewer-a")).toEqual(orderFor("2026-10-30:viewer-a"))
	})

	it("gives a different viewer a different order on the same day", () => {
		expect(orderFor("2026-10-30:viewer-a")).not.toEqual(orderFor("2026-10-30:viewer-b"))
	})

	it("gives the same viewer a different order the next day", () => {
		expect(orderFor("2026-10-30:viewer-a")).not.toEqual(orderFor("2026-10-31:viewer-a"))
	})

	it("spreads first place around rather than favouring one id", () => {
		// The bug this replaces: one arbitrary row order meant one professional led every
		// list, for every client, forever. Over a month of seeds no id should own the top.
		const leaders = new Set<string>()
		for (let day = 1; day <= 30; day++) {
			leaders.add(orderFor(`2026-11-${String(day).padStart(2, "0")}:viewer-a`)[0] ?? "")
		}
		expect(leaders.size).toBeGreaterThan(20)
	})

	it("puts every id somewhere, exactly once", () => {
		const order = orderFor("2026-10-30:viewer-a")
		expect(order).toHaveLength(IDS.length)
		expect(new Set(order).size).toBe(IDS.length)
	})

	it("does not collide its way into a stable sub-order", () => {
		// Equal ranks would fall back to input order, quietly restoring the original bias.
		const ranks = [...rotationRanks(IDS, "2026-10-30:viewer-a").values()]
		expect(new Set(ranks).size).toBe(IDS.length)
	})

	it("shares first place evenly, not just differently", () => {
		// The trap this guards: ids differ only in their last characters, and a hash without a
		// finalizer leaves that similarity in the low bits — so the order looks shuffled while
		// the same few still lead. Measured over many seeds, every id's share of first place
		// has to sit near the even 1/N, not merely be non-constant.
		// A small pool and many draws, so ~100 expected wins each: wide enough that ordinary
		// sampling noise stays inside the bounds and only real favouritism breaks them.
		const pool = Array.from({ length: 40 }, (_, i) => `enp-${i}`)
		const draws = 4000
		const wins = new Map(pool.map(id => [id, 0]))
		for (let i = 0; i < draws; i++) {
			const seed = `2026-11-${(i % 30) + 1}:viewer-${i}`
			const rank = rotationRanks(pool, seed)
			const leader = [...pool].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0))[0]
			if (leader) wins.set(leader, (wins.get(leader) ?? 0) + 1)
		}
		const even = draws / pool.length
		const shares = [...wins.values()]
		expect(Math.min(...shares)).toBeGreaterThan(even * 0.5)
		expect(Math.max(...shares)).toBeLessThan(even * 1.6)
	})

	it("hashes the seed and the id together, not either alone", () => {
		expect(rotationRank("enp-1", "seed-a")).not.toBe(rotationRank("enp-1", "seed-b"))
		expect(rotationRank("enp-1", "seed-a")).not.toBe(rotationRank("enp-2", "seed-a"))
	})

	it("dates the seed so it turns over at midnight UTC", () => {
		const seed = directoryRotationSeed(new Date("2026-10-30T23:59:00.000Z"))
		expect(seed.startsWith("2026-10-30:")).toBe(true)
		expect(directoryRotationSeed(new Date("2026-10-31T00:01:00.000Z"))).not.toBe(seed)
	})
})
