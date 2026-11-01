import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { QuoteExpiryCountdown } from "./quote-expiry-countdown"

describe("QuoteExpiryCountdown", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-10-29T00:00:00.000Z"))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("shows a 24-hour payment window as hh:mm:ss", () => {
		render(<QuoteExpiryCountdown expiresAt="2026-10-30T00:00:00.000Z" />)

		expect(screen.getByText("24:00:00 left to pay")).toBeVisible()
		expect(screen.queryByText("1440:00 left to pay")).not.toBeInTheDocument()
	})

	it("keeps hours out of the minutes field", () => {
		render(<QuoteExpiryCountdown expiresAt="2026-10-29T01:30:00.000Z" />)

		expect(screen.getByText("01:30:00 left to pay")).toBeVisible()
		expect(screen.queryByText("90:00 left to pay")).not.toBeInTheDocument()
	})
})
