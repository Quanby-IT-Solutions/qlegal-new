import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { QuotePaymentCountdown } from "./quote-payment-countdown"

describe("QuotePaymentCountdown", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-10-29T00:00:00.000Z"))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("shows a 24 hour countdown and ticks every second", () => {
		render(<QuotePaymentCountdown quoteSentAt="2026-10-29T00:00:00.000Z" />)

		expect(screen.getByText("Time left to pay")).toBeVisible()
		expect(screen.getByText("24:00:00")).toBeVisible()
		expect(screen.getByText(/Pay within 24 hours/)).toBeVisible()

		act(() => {
			vi.advanceTimersByTime(1000)
		})

		expect(screen.getByText("23:59:59")).toBeVisible()
	})

	it("pauses the clock while a payment proof is under review", () => {
		render(<QuotePaymentCountdown quoteSentAt="2026-10-29T00:00:00.000Z" paused />)

		expect(screen.getByText("Payment timer paused")).toBeVisible()
		expect(screen.queryByText("24:00:00")).not.toBeInTheDocument()

		act(() => {
			vi.advanceTimersByTime(5000)
		})

		expect(screen.queryByText("23:59:55")).not.toBeInTheDocument()
	})
})
