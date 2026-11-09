import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { SessionQuotationBreakdown } from "./session-quotation-breakdown"

describe("SessionQuotationBreakdown", () => {
	it("labels consultation quotes without changing the 100 + 100 total", () => {
		render(
			<SessionQuotationBreakdown
				audience="client"
				qreditLines={[]}
				qreditsConsumed={2}
				notarialFeePhp={100}
				isConsultation
				showVat={false}
			/>
		)
		expect(screen.getByText("ENP Consultation Fee")).toBeInTheDocument()
		expect(screen.queryByText(/notarial/i)).not.toBeInTheDocument()
		expect(screen.getAllByText("₱200")).toHaveLength(2)
	})

	it("splits eDST without adding it again to subtotal, VAT, or total", () => {
		const { unmount } = render(
			<SessionQuotationBreakdown
				qreditLines={[]}
				qreditsConsumed={5}
				notarialFeePhp={100}
				inclusiveNotarialFeePhp={130}
				edstFeePhp={30}
				showVat={false}
			/>
		)
		expect(screen.getByText("Electronic Documentary Stamp Tax (eDST)")).toBeVisible()
		expect(screen.getByText("₱100")).toBeVisible()
		expect(screen.getByText("₱30")).toBeVisible()
		expect(screen.getAllByText("₱380")).toHaveLength(2)
		unmount()
		render(
			<SessionQuotationBreakdown
				audience="client"
				qreditLines={[]}
				qreditsConsumed={5}
				notarialFeePhp={100}
				inclusiveNotarialFeePhp={130}
				edstFeePhp={30}
				showVat={false}
			/>
		)
		expect(screen.getByText("Electronic Documentary Stamp Tax (eDST)")).toBeVisible()
		expect(screen.getAllByText("₱380")).toHaveLength(2)
	})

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
		// 400 + 12 + VAT 49 = 461
		expect(screen.getByText("₱461")).toBeInTheDocument()
		expect(screen.getByText("₱49")).toBeInTheDocument()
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
		// 400 + 12, no VAT
		expect(screen.getByText("₱412")).toBeInTheDocument()
	})

	it("bills the 50 MB upgrade Qredit inside the Platform fee", () => {
		render(
			<SessionQuotationBreakdown
				audience="client"
				qreditLines={[{ label: "Upload limit upgrade (50 MB) × 1 Qredit", tokens: 1 }]}
				qreditsConsumed={3}
				notarialFeePhp={300}
			/>
		)

		// 300 + 150 platform + VAT 54 = 504
		expect(screen.queryByText("Upload limit upgrade (50 MB)")).not.toBeInTheDocument()
		expect(screen.getByText("₱150")).toBeInTheDocument()
		expect(screen.getByText("₱504")).toBeInTheDocument()
		expect(screen.queryByText("Wallet credit applied")).not.toBeInTheDocument()
		expect(screen.queryByText("Signer wallet")).not.toBeInTheDocument()
	})

	it("highlights the ENP available balance above the peso quotation", () => {
		render(
			<SessionQuotationBreakdown
				qreditLines={[{ label: "ENP × 1 Qredit", tokens: 1 }]}
				qreditsConsumed={2}
				notarialFeePhp={70}
				availableTokens={99872}
				showVat={false}
			/>
		)

		expect(screen.getByRole("status", { name: /Your balance: 99,872 Qredits/i })).toBeVisible()
		expect(screen.getByText("Your balance")).toBeVisible()
		expect(screen.getByText("99,872 Qredits")).toBeVisible()
	})
})
