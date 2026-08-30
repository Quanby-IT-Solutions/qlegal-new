import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { SessionTokenChargePreview } from "@repo/contracts"

import { SessionQreditEstimateCard } from "./session-qredit-estimate-card"

function preview(overrides: Partial<SessionTokenChargePreview> = {}): SessionTokenChargePreview {
	return {
		appointmentId: "apt_1",
		expectedSessionSignerCount: 4,
		participantCount: 4,
		documentCount: 2,
		livenessTokens: 4,
		documentTokens: 2,
		livekitTokens: 4,
		kycTokens: 1,
		totalTokens: 11,
		availableTokens: 8,
		tokenDebt: 0,
		isEstimate: true,
		breakdown: [
			{ label: "Session liveness (4 participants)", tokens: 4 },
			{ label: "LiveKit (4 participants)", tokens: 4 },
			{ label: "Documents (2 documents)", tokens: 2 },
			{ label: "Session KYC", tokens: 1 },
		],
		meetingTimeNote: "+1 Qredit per 30 minutes during the session (not included above).",
		...overrides,
	}
}

describe("SessionQreditEstimateCard", () => {
	it("renders breakdown lines, total, disclaimer, and shortfall warning", () => {
		render(
			<SessionQreditEstimateCard
				preview={preview()}
				signerCountLabel="Client declared 4 signers (including you and the principal)."
			/>
		)

		expect(screen.getByText("Estimated session Qredits")).toBeInTheDocument()
		expect(screen.getByText(/Client declared 4 signers \(including you and the principal\)/)).toBeInTheDocument()
		expect(screen.getByText("Session liveness (4 participants)")).toBeInTheDocument()
		expect(screen.getByText("Total")).toBeInTheDocument()
		expect(
			screen.getByText("Final Qredits may increase if additional signers join the session.")
		).toBeInTheDocument()
		expect(
			screen.getByText("+1 Qredit per 30 minutes during the session (not included above).")
		).toBeInTheDocument()
		expect(screen.getByText(/You may need .* more before this session ends/)).toBeInTheDocument()
	})

	it("shows loading skeleton while fetching", () => {
		render(<SessionQreditEstimateCard preview={undefined} isLoading />)

		expect(screen.getByText("Loading estimate…")).toBeInTheDocument()
	})

	it("renders nothing on error", () => {
		const { container } = render(<SessionQreditEstimateCard preview={undefined} isError />)

		expect(container).toBeEmptyDOMElement()
	})
})
