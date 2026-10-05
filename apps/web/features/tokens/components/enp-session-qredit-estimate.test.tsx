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
					clientRecordingRequested: false,
					enpRecordingRequested: false,
				}}
			/>
		)

		expect(screen.getByText("Estimated session Qredits")).toBeInTheDocument()
		expect(screen.getByText("1 Principal × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("1 Witness × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("ENP × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("3 Qredits")).toBeInTheDocument()
	})

	it("adds recording opt-in lines when liveDraft flags are set", () => {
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
					clientRecordingRequested: true,
					enpRecordingRequested: true,
				}}
			/>
		)

		expect(screen.getByText("1 Principal × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("ENP × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("Client recording × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("ENP recording × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("4 Qredits")).toBeInTheDocument()
	})

	it("adds 1 Qredit when the client chose the 50 MB upload limit", () => {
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
					uploadLimitMb: 50,
				}}
			/>
		)

		expect(screen.getByText("Upload limit upgrade (50 MB) × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("3 Qredits")).toBeInTheDocument()
	})

	it("shows consultation time-block breakdown (1 Qredit / 30 min)", () => {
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
					durationMinutes: 30,
				}}
			/>
		)

		expect(screen.getByText("1 × 30 min × 1 Qredit")).toBeInTheDocument()
		expect(screen.getAllByText("1 Qredit").length).toBeGreaterThanOrEqual(1)
		expect(
			screen.getByText(/Estimated from a 30 min session \(1 Qredit \/ 30 min\)\./)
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
