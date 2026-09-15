import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
	SigningScreenShareGate,
	type SigningScreenShareGateHandle,
} from "./signing-screen-share-gate"

const setScreenShareEnabled = vi.fn()
const acknowledge = vi.fn()

vi.mock("@livekit/components-react", () => ({
	useLocalParticipant: () => ({
		isScreenShareEnabled: false,
		localParticipant: {
			setScreenShareEnabled,
		},
	}),
}))

vi.mock("sonner", () => ({
	toast: {
		error: vi.fn(),
	},
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAcknowledgeSigningScreenShareMutation: () => ({
		isPending: false,
		mutateAsync: acknowledge,
	}),
}))

function GateHarness({ appointmentId = "apt_123" }: { appointmentId?: string }) {
	const gateRef = React.useRef<SigningScreenShareGateHandle | null>(null)

	return (
		<>
			<SigningScreenShareGate ref={gateRef} appointmentId={appointmentId} />
			<button
				type="button"
				onClick={() => {
					gateRef.current?.requireScreenShareBeforeSigning(
						{
							targetKind: "document",
							targetId: "doc_123",
							signerRole: "principal",
						},
						() => acknowledge("after-ready")
					)
				}}
			>
				Request signing
			</button>
		</>
	)
}

describe("SigningScreenShareGate", () => {
	it("records acknowledgment and continues without asking for another screen share", async () => {
		setScreenShareEnabled.mockResolvedValue(undefined)
		acknowledge.mockResolvedValue(undefined)

		render(<GateHarness />)

		await userEvent.click(screen.getByRole("button", { name: "Request signing" }))

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		expect(setScreenShareEnabled).not.toHaveBeenCalled()
		await waitFor(() => {
			expect(acknowledge).toHaveBeenNthCalledWith(1, {
				targetKind: "document",
				targetId: "doc_123",
				signerRole: "principal",
			})
			expect(acknowledge).toHaveBeenNthCalledWith(2, "after-ready")
		})
	})
})
