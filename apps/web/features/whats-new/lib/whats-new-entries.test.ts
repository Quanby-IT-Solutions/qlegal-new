import { describe, expect, it } from "vitest"

import { latestWhatsNewId, WHATS_NEW_ENTRIES, whatsNewReleases } from "./whats-new-entries"

describe("WHATS_NEW_ENTRIES", () => {
	it("has at least one entry — the menu renders nothing without entries", () => {
		expect(WHATS_NEW_ENTRIES.length).toBeGreaterThan(0)
	})

	it("has unique ids — the seen watermark stores one id and must not be ambiguous", () => {
		const ids = WHATS_NEW_ENTRIES.map(entry => entry.id)
		expect(new Set(ids).size).toBe(ids.length)
	})

	it("has valid yyyy-MM-dd dates, newest first — the first entry is the unread watermark", () => {
		for (const entry of WHATS_NEW_ENTRIES) {
			expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
			expect(Number.isNaN(new Date(entry.date).getTime())).toBe(false)
		}
		const times = WHATS_NEW_ENTRIES.map(entry => new Date(entry.date).getTime())
		for (let i = 1; i < times.length; i++) {
			expect(times[i - 1]!).toBeGreaterThanOrEqual(times[i]!)
		}
	})

	it("never ships empty copy", () => {
		for (const entry of WHATS_NEW_ENTRIES) {
			expect(entry.title.trim()).not.toBe("")
			expect(entry.body.trim()).not.toBe("")
		}
	})

	it("latestWhatsNewId returns the first entry's id", () => {
		expect(latestWhatsNewId()).toBe(WHATS_NEW_ENTRIES[0]!.id)
	})
})

describe("whatsNewReleases", () => {
	it("folds entries into one release per date, keeping every entry and the newest-first order", () => {
		const releases = whatsNewReleases()
		expect(releases.map(release => release.date)).toEqual([
			...new Set(WHATS_NEW_ENTRIES.map(entry => entry.date)),
		])
		expect(releases.flatMap(release => release.entries)).toEqual(WHATS_NEW_ENTRIES)
		for (const release of releases) {
			for (const entry of release.entries) expect(entry.date).toBe(release.date)
		}
	})
})
