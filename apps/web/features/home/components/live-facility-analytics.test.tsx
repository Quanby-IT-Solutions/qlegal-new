import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CUSTOMER_SERVICE_REVIEW_URL, type LiveFacilityAnalytics } from "@repo/contracts"

import { LiveFacilityAnalytics as LiveFacilityAnalyticsSection } from "./live-facility-analytics"

const refetch = vi.hoisted(() => vi.fn())
const query = vi.hoisted(() => ({
	current: {
		data: undefined as unknown,
		isPending: true,
		isError: false,
		refetch,
	},
}))

vi.mock("@/features/home/api/live-facility-analytics.hooks", () => ({
	useLiveFacilityAnalyticsQuery: () => query.current,
}))

const snapshot: LiveFacilityAnalytics = {
	generatedAt: "2026-10-31T09:00:00.000Z",
	averageNotarizationSeconds: 900,
	averageSampleSize: 4,
	lawyersOnline: 3,
	enpsOnline: 8,
	consultationsOngoing: 1,
	notarizationsOngoing: 2,
	reviewUrl: CUSTOMER_SERVICE_REVIEW_URL,
}

function renderSection() {
	return render(<LiveFacilityAnalyticsSection />)
}

describe("LiveFacilityAnalytics", () => {
	beforeEach(() => {
		refetch.mockReset()
		query.current = { data: undefined, isPending: true, isError: false, refetch }
	})

	it("shows a loading state before the snapshot arrives", () => {
		renderSection()

		expect(screen.getByRole("status")).toHaveTextContent(/loading live facility analytics/i)
		expect(screen.queryByText("Lawyers online")).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Customer service reviews" })).toHaveAttribute(
			"href",
			CUSTOMER_SERVICE_REVIEW_URL
		)
	})

	it("shows an error state and retries the live analytics request", async () => {
		query.current = { data: undefined, isPending: false, isError: true, refetch }
		const user = userEvent.setup()
		renderSection()

		expect(screen.getByRole("alert")).toHaveTextContent(/unavailable right now/i)
		await user.click(screen.getByRole("button", { name: "Try again" }))
		expect(refetch).toHaveBeenCalledOnce()
	})

	it("treats a payload that fails LiveFacilityAnalyticsSchema as an error", () => {
		query.current = { data: { lawyersOnline: 1 }, isPending: false, isError: false, refetch }
		renderSection()

		expect(screen.getByRole("alert")).toHaveTextContent(/unavailable right now/i)
		expect(screen.queryByText("Lawyers online")).not.toBeInTheDocument()
	})

	it("shows an empty state when nobody is online and no notarization average exists", () => {
		query.current = {
			data: {
				...snapshot,
				averageNotarizationSeconds: null,
				averageSampleSize: 0,
				lawyersOnline: 0,
				enpsOnline: 0,
				consultationsOngoing: 0,
				notarizationsOngoing: 0,
			},
			isPending: false,
			isError: false,
			refetch,
		}
		renderSection()

		expect(
			screen.getByText("No lawyers, ENPs, or sessions are active right now.")
		).toBeInTheDocument()
		expect(screen.getByRole("time")).toHaveAttribute("datetime", snapshot.generatedAt)
		expect(screen.queryByText("Lawyers online")).not.toBeInTheDocument()
	})

	it("shows live counts from the public snapshot and links reviews to the customer service URL", () => {
		query.current = { data: snapshot, isPending: false, isError: false, refetch }
		renderSection()

		expect(screen.getByRole("region", { name: "Live facility" })).toBeInTheDocument()
		expect(valueOf("Lawyers online")).toBe("3")
		expect(valueOf("ENPs online")).toBe("8")
		expect(valueOf("Consultations ongoing")).toBe("1")
		expect(valueOf("Notarizations ongoing")).toBe("2")
		expect(valueOf("Average notarization")).toBe("15 min")
		expect(screen.getByText("Mean of 4 sessions in the last 30 days")).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Customer service reviews" })).toHaveAttribute(
			"href",
			CUSTOMER_SERVICE_REVIEW_URL
		)
		expect(screen.getByRole("time")).toHaveAttribute("datetime", snapshot.generatedAt)
	})
})

function valueOf(label: string): string {
	const term = screen.getByText(label)
	const value = term.parentElement?.querySelector("dd")
	return value?.textContent ?? ""
}
