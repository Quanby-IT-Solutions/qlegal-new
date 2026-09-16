import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { SessionTokenChargePreview } from "@repo/contracts"

import { DocumentReviewQreditEstimate } from "./enp-session-qredit-estimate"

vi.mock("@/features/tokens/api/session-token-estimate.hooks", () => ({
	useDocumentReviewTokenEstimateQuery: () => ({
		data: {
			reviewRequestId: "rev_1",
			expectedSessionSignerCount: 2,
			participantCount: 2,
			documentCount: 1,
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 2,
			availableTokens: 20,
			tokenDebt: 0,
			isEstimate: true,
			alreadyCharged: false,
			breakdown: [
				{ label: "1 Principal × 1 Qredit", tokens: 1 },
				{ label: "ENP × 1 Qredit", tokens: 1 },
			],
			meetingTimeNote: null,
		} satisfies SessionTokenChargePreview,
		isLoading: false,
		isError: false,
	}),
	useSessionTokenChargePreviewQuery: () => ({
		data: undefined,
		isLoading: false,
		isError: false,
	}),
}))

describe("DocumentReviewQreditEstimate live draft", () => {
	it("updates breakdown total from liveDraft signer count", () => {
		render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={3}
				liveDraft={{
					expectedSessionSignerCount: 3,
					sessionSignerRoles: ["enp", "principal", "witness"],
					documentCount: 1,
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					clientRecordingRequested: true,
					enpRecordingRequested: true,
				}}
			/>
		)

		expect(screen.getByText("Estimated session Qredits")).toBeInTheDocument()
		expect(screen.getByText("1 Principal × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("1 Witness × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("ENP × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("3 Qredits")).toBeInTheDocument()
	})

	it("ignores recording opt-ins for Qredit totals", () => {
		render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={2}
				liveDraft={{
					expectedSessionSignerCount: 2,
					sessionSignerRoles: ["enp", "principal"],
					documentCount: 1,
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					clientRecordingRequested: false,
					enpRecordingRequested: true,
				}}
			/>
		)

		expect(screen.getByText("1 Principal × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("ENP × 1 Qredit")).toBeInTheDocument()
		expect(screen.getAllByText("1 Qredit").length).toBeGreaterThanOrEqual(2)
		expect(screen.queryByText(/Recorded Live/i)).not.toBeInTheDocument()
	})

	it("shows consultation flat per-signer breakdown", () => {
		render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={2}
				appointmentPurpose="consultation"
				sessionMode="remote"
				liveDraft={{
					expectedSessionSignerCount: 2,
					documentCount: 1,
					sessionMode: "remote",
					appointmentPurpose: "consultation",
				}}
			/>
		)

		expect(screen.getByText("1 Client × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("ENP × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("2 Qredits")).toBeInTheDocument()
		expect(
			screen.getByText(/2 participants \(you and the client\) for this consultation\./)
		).toBeInTheDocument()
	})

	it("hides estimate for in-person consultation", () => {
		const { container } = render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={2}
				appointmentPurpose="consultation"
				sessionMode="in_person"
			/>
		)

		expect(container).toBeEmptyDOMElement()
	})
})
