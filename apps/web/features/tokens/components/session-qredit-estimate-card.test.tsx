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
		livenessTokens: 4.5,
		documentTokens: 3,
		livekitTokens: 3,
		kycTokens: 0,
		totalTokens: 10.5,
		availableTokens: 8,
		tokenDebt: 0,
		isEstimate: false,
		breakdown: [
			{ label: "1 Principal Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "1 Witness Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "ENP Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "1 Principal Recorded Live Session", tokens: 1 },
			{ label: "1 Witness Recorded Live Session", tokens: 1 },
			{ label: "ENP Recorded Live Session", tokens: 1 },
			{ label: "1 Principal Blockchain doc storage & security", tokens: 1 },
			{ label: "1 Witness Blockchain doc storage & security", tokens: 1 },
			{ label: "ENP Blockchain doc storage & security", tokens: 1 },
		],
		meetingTimeNote: "+1 Qredit per 30 minutes during the session (not included above).",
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
		expect(
			screen.getByText("1 Principal Liveness + KYC & ID Verification")
		).toBeInTheDocument()
		expect(screen.getByText("ENP Recorded Live Session")).toBeInTheDocument()
		expect(
			screen.getByText("1 Witness Blockchain doc storage & security")
		).toBeInTheDocument()
		expect(screen.getByText("Total")).toBeInTheDocument()
		expect(screen.getByText("10.5 Qredits")).toBeInTheDocument()
		expect(
			screen.getByText(/Additional participants cannot be added during the session/)
		).toBeInTheDocument()
		expect(
			screen.getByText("+1 Qredit per 30 minutes during the session (not included above).")
		).toBeInTheDocument()
		expect(screen.getByText(/You may need .* more before this session ends/)).toBeInTheDocument()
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
				preview={preview({ isEstimate: true, availableTokens: 20, totalTokens: 5 })}
				signerCountLabel="2 signers for this session (including you and the principal)."
			/>
		)

		expect(screen.getByText("Estimated session Qredits")).toBeInTheDocument()
		expect(
			screen.getByText(/Final Qredits may change when you send the quote with signer counts per document/)
		).toBeInTheDocument()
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
