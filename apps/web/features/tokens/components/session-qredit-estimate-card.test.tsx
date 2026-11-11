import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { SessionTokenChargePreview } from "@repo/contracts"

import { SessionQreditEstimateCard } from "./session-qredit-estimate-card"

function preview(overrides: Partial<SessionTokenChargePreview> = {}): SessionTokenChargePreview {
	return {
		appointmentId: "apt_1",
		expectedSessionSignerCount: 3,
		participantCount: 3,
		documentCount: 1,
		livenessTokens: 0,
		documentTokens: 0,
		livekitTokens: 0,
		kycTokens: 0,
		totalTokens: 3,
		availableTokens: 2,
		tokenDebt: 0,
		isEstimate: false,
		breakdown: [
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "1 Witness × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
		],
		meetingTimeNote: null,
		...overrides,
	}
}

describe("SessionQreditEstimateCard", () => {
	it("renders final breakdown, total, locked copy, and shortfall warning", () => {
		render(
			<SessionQreditEstimateCard
				preview={preview()}
				signerCountLabel="3 signers for this session (including you and the principal). Locked when you sent the quote."
			/>
		)

		expect(screen.getByText("Session Qredits")).toBeInTheDocument()
		expect(
			screen.getByText(/3 signers for this session \(including you and the principal\)/)
		).toBeInTheDocument()
		expect(screen.getByText("1 Principal × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("1 Witness × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("ENP × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("Total")).toBeInTheDocument()
		expect(screen.getByText("3 Qredits")).toBeInTheDocument()
		expect(
			screen.getByText(/Additional participants cannot be added during the session/)
		).toBeInTheDocument()
		expect(screen.queryByText(/per 30 minutes/i)).not.toBeInTheDocument()
		expect(screen.getByText(/You may need .* more before this session ends/)).toBeInTheDocument()
		expect(screen.queryByRole("status", { name: /Your balance/i })).not.toBeInTheDocument()
		expect(screen.queryByText("Your balance")).not.toBeInTheDocument()
	})

	it("shows postpaid shortfall footer without balance banner", () => {
		render(
			<SessionQreditEstimateCard
				preview={preview({
					availableTokens: 0,
					totalTokens: 3,
					postpaidActive: true,
				})}
				signerCountLabel="3 signers for this session (including you and the principal). Locked when you sent the quote."
			/>
		)

		expect(screen.getByText(/3 Qredits billed on your next statement/)).toBeInTheDocument()
		expect(screen.queryByRole("status", { name: /Your balance/i })).not.toBeInTheDocument()
		expect(screen.queryByText("Your balance")).not.toBeInTheDocument()
	})

	it("shows approve gate copy on estimate shortfall", () => {
		render(
			<SessionQreditEstimateCard
				preview={preview({ isEstimate: true, availableTokens: 2, totalTokens: 5 })}
				signerCountLabel="2 signers for this session (including you and the principal)."
			/>
		)

		expect(
			screen.getByText(/You need .* more before you can approve or send a quote/)
		).toBeInTheDocument()
	})

	it("shows estimate copy before quote is finalized", () => {
		render(
			<SessionQreditEstimateCard
				preview={preview({ isEstimate: true, availableTokens: 20, totalTokens: 2 })}
				signerCountLabel="2 signers for this session (including you and the principal)."
			/>
		)

		expect(screen.getByText("Estimated session Qredits")).toBeInTheDocument()
		expect(screen.getByText(/1 Qredit per signer \(including you\)/)).toBeInTheDocument()
	})

	it("shows consultation finalized footer without signer wording", () => {
		render(
			<SessionQreditEstimateCard
				isConsultation
				preview={preview({
					isEstimate: false,
					totalTokens: 1,
					availableTokens: 20,
					breakdown: [{ label: "1 × 30 min × 1 Qredit", tokens: 1 }],
				})}
				signerCountLabel="Estimated from a 30 min session (1 Qredit / 30 min). Locked when you sent the quote."
			/>
		)

		expect(screen.getByText("Session Qredits")).toBeInTheDocument()
		expect(
			screen.getByText(/Estimated from a 30 min session \(1 Qredit \/ 30 min\)/)
		).toBeInTheDocument()
		expect(
			screen.getByText(
				/Based on session length \(1 Qredit \/ 30 min\)\. Final charge uses actual meeting length/
			)
		).toBeInTheDocument()
		expect(screen.queryByText(/signer/i)).not.toBeInTheDocument()
		expect(screen.queryByText(/principal/i)).not.toBeInTheDocument()
	})

	it("shows loading skeleton while fetching", () => {
		render(<SessionQreditEstimateCard preview={undefined} isLoading />)

		expect(screen.getByText("Loading…")).toBeInTheDocument()
	})

	it("renders nothing on error", () => {
		const { container } = render(<SessionQreditEstimateCard preview={undefined} isError />)

		expect(container).toBeEmptyDOMElement()
	})
})
