import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { SessionQuotationBreakdown } from "./session-quotation-breakdown"

describe("SessionQuotationBreakdown", () => {
	it("renders outside Qredit lines and inside peso quotation for ENP (300+100+48=448)", () => {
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
		expect(screen.getByText("Qredits consumed (2)")).toBeInTheDocument()
		expect(screen.queryByText("Platform fee")).not.toBeInTheDocument()
		expect(screen.getByText("Subtotal")).toBeInTheDocument()
		expect(screen.getByText("VAT (12%)")).toBeInTheDocument()
		expect(screen.getByText("TOTAL")).toBeInTheDocument()
		expect(screen.getByText("₱448")).toBeInTheDocument()
	})

	it("shows client peso table only with Platform fee (no Qredit breakdown)", () => {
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
		expect(screen.getByText("Platform fee")).toBeInTheDocument()
		expect(screen.queryByText(/Qredits consumed/i)).not.toBeInTheDocument()
		expect(screen.getByText("₱100")).toBeInTheDocument()
		expect(screen.getByText("₱448")).toBeInTheDocument()
		expect(screen.queryByText(/Platform fee \(5%\)/i)).not.toBeInTheDocument()
	})
})
