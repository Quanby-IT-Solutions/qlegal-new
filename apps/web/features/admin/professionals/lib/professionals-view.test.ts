import { describe, expect, it } from "vitest"

import {
	cannotNotarizeChip,
	describeFilters,
	hasActiveFilters,
	initialsOf,
	parseProfessionalFilters,
	scStatusView,
	serializeProfessionalFilters,
	toListInput,
} from "./professionals-view"

const parse = (qs: string) => parseProfessionalFilters(new URLSearchParams(qs))

describe("professionals list filters (T-008 design §8)", () => {
	it("round-trips plain query values and drops unknown ones", () => {
		const filters = parse("q=Reyes&role=lawyer&cert=revoked&sc=never&expiring=1&missing=1&page=3")
		expect(filters).toEqual({
			q: "Reyes",
			role: "lawyer",
			cert: "revoked",
			sc: "never",
			expiring: true,
			missing: true,
			page: 3,
		})
		expect(serializeProfessionalFilters(filters)).toBe(
			"q=Reyes&role=lawyer&cert=revoked&sc=never&expiring=1&missing=1&page=3"
		)
		expect(parse("role=maxwell&cert=x&sc=y&page=-2")).toMatchObject({
			role: null,
			cert: null,
			sc: null,
			page: 1,
		})
		expect(hasActiveFilters(parse("page=2"))).toBe(false)
	})

	it("maps to the API input; search needs two characters; pages are zero-based", () => {
		expect(toListInput(parse("q=a&page=2"))).toEqual({ page: 1, pageSize: 25 })
		expect(toListInput(parse("q=12345&expiring=1&sc=blocked"))).toEqual({
			search: "12345",
			scStatus: "blocked",
			expiringSoon: true,
			page: 0,
			pageSize: 25,
		})
	})

	it("describes filters for the no-results copy", () => {
		expect(describeFilters(parse("role=enp&missing=1"))).toBe("role ENP, missing credential")
		expect(describeFilters(parse(""))).toBe("no other filters")
	})
})

describe("professionals display helpers", () => {
	it("title-cases SC words with tone", () => {
		expect(scStatusView("active")).toEqual({ label: "Active", tone: "active" })
		expect(scStatusView("SUSPENDED")).toEqual({ label: "Suspended", tone: "blocked" })
		expect(scStatusView(null)).toEqual({ label: "Never synced", tone: "muted" })
		expect(scStatusView("pending_review")).toEqual({ label: "Pending Review", tone: "muted" })
	})

	it("shows the can't-notarize chip only for paused ENPs", () => {
		expect(cannotNotarizeChip("enp", { available: false, reason: "missing_roll" }, null)).toBe(
			"Can't notarize: Roll missing"
		)
		expect(cannotNotarizeChip("enp", { available: false, reason: "sc_blocked" }, "revoked")).toBe(
			"Can't notarize: SC status Revoked"
		)
		expect(cannotNotarizeChip("enp", { available: true, reason: null }, "active")).toBeNull()
		expect(cannotNotarizeChip("lawyer", { available: false, reason: "not_enp" }, null)).toBeNull()
	})

	it("builds initials", () => {
		expect(initialsOf("Ana Maria Reyes")).toBe("AR")
		expect(initialsOf("")).toBe("?")
	})
})
