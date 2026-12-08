import { describe, expect, it } from "vitest"

import {
	effectiveTransactionsView,
	mobileTransactionsSearch,
	transactionsLocationFromParams,
	transactionsSearch,
} from "./transactions-view"

function view(query: string, isMobile: boolean) {
	const params = new URLSearchParams(query)
	return effectiveTransactionsView(transactionsLocationFromParams(params), params, isMobile)
}

describe("effectiveTransactionsView", () => {
	it("keeps the calendar default on desktop", () => {
		expect(view("", false)).toBe("calendar")
	})
	it("opens the bare page on the list on a phone", () => {
		expect(view("", true)).toBe("list")
		expect(view("service=consultation", true)).toBe("list")
	})
	it("honours an explicit view or an old tab link on a phone", () => {
		expect(view("view=calendar", true)).toBe("calendar")
		expect(view("view=uploads", true)).toBe("uploads")
		expect(view("tab=ien-signing", true)).toBe("signing")
		expect(view("tab=find-lawyer", true)).toBe("list")
	})
})

describe("mobileTransactionsSearch", () => {
	it("spells out the calendar view, which is not the phone default", () => {
		expect(mobileTransactionsSearch({ service: "all", view: "calendar" })).toBe("view=calendar")
		expect(mobileTransactionsSearch({ service: "consultation", view: "calendar" })).toBe(
			"service=consultation&view=calendar"
		)
	})
	it("matches the desktop query for every other location", () => {
		for (const location of [
			{ service: "all", view: "list" },
			{ service: "notarization", view: "signing" },
			{ service: "all", view: "list", directory: "lawyer" },
		] as const) {
			expect(mobileTransactionsSearch(location)).toBe(transactionsSearch(location))
		}
	})
})
