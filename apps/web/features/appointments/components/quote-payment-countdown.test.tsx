import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { QuotePaymentCountdown, quotePaymentTimerPaused } from "./quote-payment-countdown"

describe("QuotePaymentCountdown", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-10-29T00:00:00.000Z"))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("stays hidden until the notary sets a deadline", () => {
		const { container } = render(<QuotePaymentCountdown quoteSentAt="2026-10-29T00:00:00.000Z" />)
		expect(container).toBeEmptyDOMElement()
	})

	it("counts down to the deadline the notary set", () => {
		render(
			<QuotePaymentCountdown
				quoteSentAt="2026-10-29T00:00:00.000Z"
				quoteExpiresAt="2026-10-29T01:00:00.000Z"
			/>
		)

		expect(screen.getByText("Time left to pay")).toBeVisible()
		expect(screen.getByText("01:00:00")).toBeVisible()
		expect(screen.getByText(/Pay by/)).toBeVisible()

		act(() => {
			vi.advanceTimersByTime(1000)
		})

		expect(screen.getByText("00:59:59")).toBeVisible()
	})

	it("counts a full day down as hh:mm:ss", () => {
		render(
			<QuotePaymentCountdown
				quoteSentAt="2026-10-29T00:00:00.000Z"
				quoteExpiresAt="2026-10-30T00:00:00.000Z"
			/>
		)

		expect(screen.getByText("24:00:00")).toBeVisible()

		act(() => {
			vi.advanceTimersByTime(1000)
		})

		expect(screen.getByText("23:59:59")).toBeVisible()
		expect(screen.queryByText(/1439:/)).not.toBeInTheDocument()
	})

	it("pauses the clock while a payment proof is under review", () => {
		render(
			<QuotePaymentCountdown
				quoteSentAt="2026-10-29T00:00:00.000Z"
				quoteExpiresAt="2026-10-29T01:00:00.000Z"
				paused
			/>
		)

		expect(screen.getByText("Payment timer paused")).toBeVisible()
		expect(screen.queryByText("01:00:00")).not.toBeInTheDocument()

		act(() => {
			vi.advanceTimersByTime(5000)
		})

		expect(screen.queryByText("23:59:55")).not.toBeInTheDocument()
		expect(screen.getByText(/once your payment is in/)).toBeVisible()
	})

	it("pauses once the client has paid or uploaded a receipt", () => {
		expect(quotePaymentTimerPaused(null)).toBe(false)
		expect(
			quotePaymentTimerPaused({
				paid: false,
				status: "pending",
				externalPayment: {
					details: { method: "gcash", accountName: "Ana", accountNumber: "09170000000" },
					proofStatus: "awaiting_proof",
					referenceNo: null,
					proofSubmittedAt: null,
					rejectionReason: null,
					hasProof: false,
				},
			})
		).toBe(false)
		expect(
			quotePaymentTimerPaused({
				paid: false,
				status: "pending",
				externalPayment: {
					details: { method: "gcash", accountName: "Ana", accountNumber: "09170000000" },
					proofStatus: "awaiting_proof",
					referenceNo: null,
					proofSubmittedAt: null,
					rejectionReason: null,
					hasProof: true,
				},
			})
		).toBe(true)
		expect(
			quotePaymentTimerPaused({ paid: true, status: "succeeded", externalPayment: null })
		).toBe(true)
		expect(
			quotePaymentTimerPaused({ paid: false, status: "processing", externalPayment: null })
		).toBe(false)
	})
})
