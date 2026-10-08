import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { SessionQuotationBreakdown } from "./session-quotation-breakdown"

describe("SessionQuotationBreakdown", () => {
	it("renders outside Qredit lines and inside peso quotation for ENP (300+36=336)", () => {
		render(
			<SessionQuotationBreakdown
				qreditLines={[
					{ label: "1 Principal × 1 Qredit", tokens: 1 },
					{ label: "ENP × 1 Qredit", tokens: 1 },
				]}
				qreditsConsumed={2}
				notarialFeePhp={300}
				signerCountLabel="2 signers for this session."
			/>
		)

		expect(screen.getByText("Qredits consumption")).toBeInTheDocument()
		expect(screen.getByText("1 Principal × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("ENP × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("2 Qredits")).toBeInTheDocument()

		expect(screen.getByText("Quotation for review")).toBeInTheDocument()
		expect(screen.getByText("ENP notarial act fee")).toBeInTheDocument()
		expect(screen.queryByText(/Qredits consumed/i)).not.toBeInTheDocument()
		expect(screen.queryByText("Platform fee")).not.toBeInTheDocument()
		expect(screen.getByText("Subtotal")).toBeInTheDocument()
		expect(screen.getByText("VAT (12%)")).toBeInTheDocument()
		expect(screen.getByText("TOTAL")).toBeInTheDocument()
		expect(screen.getByText("₱336")).toBeInTheDocument()
	})

	it("shows client peso table with no Platform fee and no Qredit breakdown", () => {
		render(
			<SessionQuotationBreakdown
				audience="client"
				qreditLines={[
					{ label: "1 Principal × 1 Qredit", tokens: 1 },
					{ label: "ENP × 1 Qredit", tokens: 1 },
				]}
				qreditsConsumed={2}
				notarialFeePhp={300}
			/>
		)

		expect(screen.queryByText("Qredits consumption")).not.toBeInTheDocument()
		expect(screen.queryByText("1 Principal × 1 Qredit")).not.toBeInTheDocument()
		expect(screen.queryByText("Platform fee")).not.toBeInTheDocument()
		expect(screen.queryByText(/Qredits consumed/i)).not.toBeInTheDocument()
		expect(screen.queryByText("₱100")).not.toBeInTheDocument()
		expect(screen.getByText("₱336")).toBeInTheDocument()
		expect(screen.queryByText(/Platform fee \(5%\)/i)).not.toBeInTheDocument()
	})

	it("updates Online payment facility and TOTAL from selected TLPE brand MDR", () => {
		render(
			<SessionQuotationBreakdown
				audience="client"
				qreditLines={[]}
				qreditsConsumed={2}
				notarialFeePhp={300}
				onlineFacilityFeePhp={12}
				onlineFacilityHint="Card · 3%"
			/>
		)

		expect(screen.getByText("Online payment facility")).toBeInTheDocument()
		expect(screen.getByText("Card · 3%")).toBeInTheDocument()
		expect(screen.getByText("₱12")).toBeInTheDocument()
		// 300 + 12 + VAT 37 = 349
		expect(screen.getByText("₱349")).toBeInTheDocument()
		expect(screen.getByText("₱37")).toBeInTheDocument()
	})

	it("hides VAT and keeps the facility fee in TOTAL for a Non-VAT ENP", () => {
		render(
			<SessionQuotationBreakdown
				audience="client"
				qreditLines={[]}
				qreditsConsumed={2}
				notarialFeePhp={300}
				onlineFacilityFeePhp={12}
				showVat={false}
			/>
		)

		expect(screen.queryByText("VAT (12%)")).not.toBeInTheDocument()
		// 300 notarial + 12 facility, no VAT and no Qredit charge (PAL-73)
		expect(screen.getByText("₱312")).toBeInTheDocument()
	})

	it("does not bill the 50 MB upgrade Qredit to the client and nets out wallet credit", () => {
		render(
			<SessionQuotationBreakdown
				audience="client"
				qreditLines={[{ label: "Upload limit upgrade (50 MB) × 1 Qredit", tokens: 1 }]}
				qreditsConsumed={3}
				notarialFeePhp={300}
				walletCreditPhp={100}
			/>
		)

		// 300 + VAT 36 = 336, - 100 credit = 236
		expect(screen.queryByText("Upload limit upgrade (50 MB)")).not.toBeInTheDocument()
		expect(screen.queryByText("₱150")).not.toBeInTheDocument()
		expect(screen.getByText("₱336")).toBeInTheDocument()
		expect(screen.getByText("Wallet credit applied")).toBeInTheDocument()
		expect(screen.getByText("-₱100")).toBeInTheDocument()
		expect(screen.getByText("₱236")).toBeInTheDocument()
		expect(screen.queryByText("Signer wallet")).not.toBeInTheDocument()
	})
})
