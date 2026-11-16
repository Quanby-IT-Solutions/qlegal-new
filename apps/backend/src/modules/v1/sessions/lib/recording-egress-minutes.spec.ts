import { egressEndedAt, egressHasEndedAt } from "./recording-egress-minutes"

const ns = (iso: string) => BigInt(new Date(iso).getTime()) * 1_000_000n
const now = new Date("2026-11-14T06:00:00.000Z")
const started = new Date("2026-11-14T01:00:00.000Z")

describe("egressEndedAt", () => {
	it("converts nanoseconds to milliseconds", () => {
		expect(
			egressEndedAt({ endedAt: ns("2026-11-14T01:30:00.000Z") }, started, now).toISOString()
		).toBe("2026-11-14T01:30:00.000Z")
	})

	it("accepts a numeric value too", () => {
		const value = Number(ns("2026-11-14T01:30:00.000Z") / 1000n) * 1000
		expect(egressEndedAt({ endedAt: value }, started, now).toISOString()).toBe(
			"2026-11-14T01:30:00.000Z"
		)
	})

	it("clamps a future end to now", () => {
		expect(egressEndedAt({ endedAt: ns("2026-11-14T09:00:00.000Z") }, started, now)).toEqual(now)
	})

	it("clamps an end before the start up to the start", () => {
		expect(
			egressEndedAt({ endedAt: ns("2026-11-14T00:10:00.000Z") }, started, now).toISOString()
		).toBe(started.toISOString())
	})

	it("falls back to now only when the end is missing, zero or negative", () => {
		expect(egressEndedAt({}, started, now)).toEqual(now)
		expect(egressEndedAt(null, started, now)).toEqual(now)
		expect(egressEndedAt({ endedAt: 0n }, started, now)).toEqual(now)
		expect(egressEndedAt({ endedAt: -5n }, started, now)).toEqual(now)
	})

	it("reports whether an end time is present", () => {
		expect(egressHasEndedAt({ endedAt: ns("2026-11-14T01:30:00.000Z") })).toBe(true)
		expect(egressHasEndedAt({ endedAt: 0n })).toBe(false)
		expect(egressHasEndedAt(undefined)).toBe(false)
	})
})
