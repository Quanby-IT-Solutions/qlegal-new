import * as React from "react"
import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
	SigningScreenShareGate,
	type SigningScreenShareGateHandle,
} from "./signing-screen-share-gate"

let screenShareEnabled = false
const setScreenShareEnabled = vi.fn()
const acknowledge = vi.fn()

vi.mock("@livekit/components-react", () => ({
	useLocalParticipant: () => ({
		isScreenShareEnabled: screenShareEnabled,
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
	it("requires screen sharing and acknowledgment before running the signing action", async () => {
		screenShareEnabled = false
		setScreenShareEnabled.mockResolvedValue(undefined)
		acknowledge.mockResolvedValue(undefined)

		const { rerender } = render(<GateHarness />)

		await userEvent.click(screen.getByRole("button", { name: "Request signing" }))

		expect(screen.getByRole("dialog", { name: "Share your screen before signing" })).toBeVisible()
		expect(acknowledge).not.toHaveBeenCalled()

		await userEvent.click(screen.getByRole("button", { name: "Start screen sharing" }))
		expect(setScreenShareEnabled).toHaveBeenCalledWith(true)

		act(() => {
			screenShareEnabled = true
		})
		rerender(<GateHarness />)

		await userEvent.click(screen.getByRole("button", { name: "Continue to signing" }))

		expect(acknowledge).toHaveBeenNthCalledWith(1, {
			targetKind: "document",
			targetId: "doc_123",
			signerRole: "principal",
		})
		expect(acknowledge).toHaveBeenNthCalledWith(2, "after-ready")
	})
})
