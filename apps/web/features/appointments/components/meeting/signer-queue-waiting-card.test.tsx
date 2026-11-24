import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { SignerQueueWaitingCard } from "./signer-queue-waiting-card"

describe("SignerQueueWaitingCard", () => {
	it("shows schedule-open copy instead of waiting to be called", () => {
		render(
			<SignerQueueWaitingCard
				snapshot={{
					appointmentId: "a1",
					sessionRoomId: null,
					signerAdmissionMode: "queued_1to1",
					entries: [
						{
							id: "q1",
							appointmentId: "a1",
							signerUserId: "u1",
							signerName: "Signer",
							queueNumber: 1,
							status: "waiting",
							pendingDocumentFileObjectIds: [],
							joinedWaitingAt: null,
							calledAt: null,
							notarizationStartedAt: null,
							notarizationEndedAt: null,
						},
					],
					currentSignerUserId: null,
					nextSignerUserId: "u1",
				}}
				currentUserId="u1"
				scheduledAt="2026-09-10T10:00:00.000Z"
				turnOpensAt="2026-09-10T09:45:00.000Z"
			/>
		)

		expect(screen.getByText(/Your turn opens at/i)).toBeTruthy()
		expect(screen.queryByText(/waiting to be called|You're next|notary to call/i)).toBeNull()
	})
})
