import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { IenSignRouteEntry } from "./ien-sign-route-entry"

const replace = vi.fn()
const push = vi.fn()
let search = new URLSearchParams()
vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace, push }),
	useSearchParams: () => search,
}))

let sessionUserId: string | null = "enp-1"
vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		useSession: () => ({
			data: sessionUserId ? { user: { id: sessionUserId } } : null,
			isPending: false,
		}),
	},
}))
vi.mock("@/services/orpc/client", () => ({ orpc: {}, orpcClient: {} }))

let appointment: Record<string, unknown> | undefined
vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({
		data: appointment,
		isPending: false,
		isLoading: false,
		isError: false,
	}),
	usePendingPrincipalIenQuicksignQuery: () => ({ data: undefined, isLoading: false }),
}))

const recordAttestation = vi.fn()
vi.mock("@/features/appointments/api/ien-attestation.hooks", () => ({
	useListAppointmentIenAttestationsQuery: () => ({
		data: { attestations: [], signingMode: "live" },
		isPending: false,
		refetch: vi.fn(),
	}),
	usePreviewAppointmentIenAttestationQuery: () => ({ data: { content: "I attest." } }),
	useRecordAppointmentIenAttestationMutation: () => ({
		mutateAsync: recordAttestation,
		isPending: false,
	}),
	useResolveIenSignUrlMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

let signers: { data: unknown; isPending: boolean }
vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({ data: undefined, isLoading: false }),
	useListMeetingDocumentSignersQuery: () => ({
		...signers,
		isLoading: signers.isPending,
		isError: false,
	}),
}))
vi.mock("@/features/appointments/api/session-presence.hooks", () => ({
	usePresenceStatusQuery: () => ({ data: undefined }),
}))
vi.mock("@/features/appointments/components/ien-presence-gate", () => ({
	IenPresenceGate: () => <div data-testid="presence-gate" />,
}))
vi.mock("@/features/appointments/components/ien-attestation-prompt", () => ({
	IenAttestationPrompt: () => <div data-testid="attestation-prompt" />,
}))
vi.mock("@/features/qsign-signing/components/qsign-signer-ceremony", () => ({
	QsignSignerCeremony: () => <div data-testid="qsign-ceremony" />,
}))
vi.mock("@/features/appointments/components/meeting/dialogs/sign-confirm-dialog", () => ({
	SignConfirmDialog: () => null,
}))

const ienSessionDeepLink = "/ien-session?appointmentId=apt-1&documentFileId=file-1&action=enp-sign"

function inPersonAppointment(overrides: Record<string, unknown> = {}) {
	return {
		id: "apt-1",
		kind: "quicksign",
		sessionMode: "in_person",
		notarizationType: "acknowledgment",
		enpId: "enp-1",
		clientId: "client-1",
		scheduledAt: null,
		sessionSignerSlots: [],
		status: "scheduled",
		...overrides,
	}
}

function signersResult(signingProvider: string) {
	return {
		data: {
			signingProvider,
			signers: [
				{ userId: "client-1", signerRole: "principal", status: "signed", isViewer: false },
				{ userId: "enp-1", signerRole: "notary", status: "pending", isViewer: true },
			],
		},
		isPending: false,
	}
}

describe("IenSignRouteEntry: old ENP page for QSign documents", () => {
	beforeEach(() => {
		replace.mockClear()
		push.mockClear()
		recordAttestation.mockReset()
		sessionStorage.clear()
		sessionUserId = "enp-1"
		search = new URLSearchParams({ documentFileId: "file-1", role: "enp" })
		appointment = inPersonAppointment()
		signers = signersResult("qsign")
	})

	it("sends the appointment's ENP to the /ien-session deep link and records nothing", async () => {
		// A leftover checkbox from an earlier visit must not record an attestation here.
		sessionStorage.setItem("qlegal:ien-attest-ack:apt-1:file-1:enp", "1")
		render(<IenSignRouteEntry appointmentId="apt-1" />)

		await waitFor(() => expect(replace).toHaveBeenCalledWith(ienSessionDeepLink))
		expect(screen.getByText("Opening the notary session…")).toBeTruthy()
		expect(screen.queryByTestId("presence-gate")).toBeNull()
		expect(screen.queryByTestId("qsign-ceremony")).toBeNull()
		expect(recordAttestation).not.toHaveBeenCalled()
	})

	it("redirects the appointment's ENP even when the link has another role", async () => {
		search = new URLSearchParams({ documentFileId: "file-1", role: "principal" })
		render(<IenSignRouteEntry appointmentId="apt-1" />)
		await waitFor(() => expect(replace).toHaveBeenCalledWith(ienSessionDeepLink))
		expect(recordAttestation).not.toHaveBeenCalled()
	})

	it("waits (no gate, no record) while the document's signing provider loads", () => {
		signers = { data: undefined, isPending: true }
		render(<IenSignRouteEntry appointmentId="apt-1" />)
		expect(screen.getByText("Opening the notary session…")).toBeTruthy()
		expect(screen.queryByTestId("presence-gate")).toBeNull()
		expect(replace).not.toHaveBeenCalled()
		expect(recordAttestation).not.toHaveBeenCalled()
	})

	it.each([
		["a DocOnChain document", () => (signers = signersResult("doconchain"))],
		["an additional ENP", () => (sessionUserId = "enp-2")],
		["a hybrid session", () => (appointment = inPersonAppointment({ sessionMode: "hybrid" }))],
	])("keeps the old page for %s", async (_label, arrange) => {
		arrange()
		render(<IenSignRouteEntry appointmentId="apt-1" />)
		// The old page's presence gate renders as before.
		expect(await screen.findByTestId("presence-gate")).toBeTruthy()
		expect(screen.queryByText("Opening the notary session…")).toBeNull()
		expect(replace).not.toHaveBeenCalledWith(ienSessionDeepLink)
	})
})
