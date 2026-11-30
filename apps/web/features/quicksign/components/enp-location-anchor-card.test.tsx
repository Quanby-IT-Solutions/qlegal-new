import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { EnpLocationAnchorCard } from "./enp-location-anchor-card"

const hooks = vi.hoisted(() => ({
	attested: false,
	anchorReady: false,
	record: vi.fn(async () => {}),
	refetch: vi.fn(async () => {}),
}))

vi.mock("@/features/appointments/api/ien-attestation.hooks", () => ({
	useListAppointmentIenAttestationsQuery: () => ({
		data: {
			attestations: [],
			requiredRoles: ["enp", "principal"],
			attestationRequired: true,
			signingMode: "live",
			viewerEnpSessionAttested: hooks.attested,
		},
		isPending: false,
		refetch: hooks.refetch,
	}),
	usePreviewAppointmentIenAttestationQuery: () => ({
		data: { content: "Before me personally appeared the principal." },
		isPending: false,
	}),
	useRecordAppointmentIenAttestationMutation: () => ({
		mutateAsync: hooks.record,
		isPending: false,
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { dailyLivenessRequired: false },
		isPending: false,
	}),
}))

vi.mock("@/features/appointments/api/session-presence.hooks", () => ({
	useEnpAnchorStatusQuery: () => ({
		data: { anchorCaptured: hooks.anchorReady, anchorFresh: hooks.anchorReady },
		refetch: hooks.refetch,
	}),
	useCaptureEnpAnchorMutation: () => ({ mutateAsync: vi.fn() }),
}))

vi.mock("@/features/appointments/components/daily-liveness-session-gate", () => ({
	DailyLivenessSessionGate: () => <div>Today&apos;s liveness</div>,
}))

vi.mock("@/features/sessions/components/lobby-location-blocker", () => ({
	LobbyLocationBlocker: () => <div>Confirm anchor location</div>,
}))

afterEach(() => vi.clearAllMocks())

beforeEach(() => {
	hooks.attested = false
	hooks.anchorReady = false
})

describe("EnpLocationAnchorCard", () => {
	it("records the editable ENP certification before location verification can continue", async () => {
		const user = userEvent.setup()
		render(
			<EnpLocationAnchorCard
				appointmentId="apt-1"
				documentFileId="file-1"
				requireEnpAttestation
				notarizationType="acknowledgment"
				signerCount="individual"
				returnPath="/ien-session"
				enabled
				open
				onOpenChange={vi.fn()}
				continueToEnpSeal={false}
				onContinueToEnpSeal={vi.fn()}
				onReady={vi.fn()}
			/>
		)

		expect(screen.queryByText("Confirm anchor location")).not.toBeInTheDocument()
		await user.click(screen.getByRole("checkbox"))
		await user.click(screen.getByRole("button", { name: "Confirm notarial certification" }))

		await waitFor(() =>
			expect(hooks.record).toHaveBeenCalledWith({
				id: "apt-1",
				documentFileId: "file-1",
				role: "enp",
				acknowledged: true,
				acknowledgmentText: "Before me personally appeared the principal.",
				signerCount: "individual",
			})
		)
		expect(screen.getByText("Confirm anchor location")).toBeInTheDocument()
	})

	it("shows a session-recorded certification and reports ready only with a fresh anchor", async () => {
		hooks.attested = true
		hooks.anchorReady = true
		const onReady = vi.fn()
		render(
			<EnpLocationAnchorCard
				appointmentId="apt-1"
				documentFileId="file-2"
				requireEnpAttestation
				notarizationType="acknowledgment"
				signerCount="individual"
				returnPath="/ien-session"
				enabled
				open
				onOpenChange={vi.fn()}
				continueToEnpSeal={false}
				onContinueToEnpSeal={vi.fn()}
				onReady={onReady}
			/>
		)

		expect(
			screen.getByText("Notarial certification confirmed for this session")
		).toBeInTheDocument()
		await waitFor(() => expect(onReady).toHaveBeenLastCalledWith(true))
	})

	it("keeps onReady false when certification is recorded but the anchor is missing", async () => {
		hooks.attested = true
		const onReady = vi.fn()
		render(
			<EnpLocationAnchorCard
				appointmentId="apt-1"
				documentFileId="file-2"
				requireEnpAttestation
				notarizationType="acknowledgment"
				signerCount="individual"
				returnPath="/ien-session"
				enabled
				open
				onOpenChange={vi.fn()}
				continueToEnpSeal={false}
				onContinueToEnpSeal={vi.fn()}
				onReady={onReady}
			/>
		)

		await waitFor(() => expect(onReady).toHaveBeenLastCalledWith(false))
	})

	it("keeps the shared hybrid anchor location-only when IEN certification does not apply", () => {
		render(
			<EnpLocationAnchorCard
				appointmentId="apt-1"
				returnPath="/appointments/apt-1/meeting"
				enabled
				open
				onOpenChange={vi.fn()}
				continueToEnpSeal={false}
				onContinueToEnpSeal={vi.fn()}
				onReady={vi.fn()}
			/>
		)

		expect(screen.queryByText("Confirm notarial certification")).not.toBeInTheDocument()
		expect(screen.getByText("Confirm anchor location")).toBeInTheDocument()
	})
})
