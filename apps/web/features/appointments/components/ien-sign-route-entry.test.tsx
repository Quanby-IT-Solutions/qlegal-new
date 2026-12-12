import * as React from "react"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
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
let appointmentLoading = false
const refetchAppointment = vi.fn()
let pendingPrincipalItems: Record<string, unknown>[] | undefined
vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({
		data: appointmentLoading ? undefined : appointment,
		isPending: appointmentLoading,
		isLoading: appointmentLoading,
		isError: false,
		refetch: refetchAppointment,
	}),
	usePendingPrincipalIenQuicksignQuery: () => ({
		data: pendingPrincipalItems ? { items: pendingPrincipalItems } : undefined,
		isLoading: false,
	}),
}))

const recordAttestation = vi.fn()
const previewAttestation = vi.fn((..._args: unknown[]) => ({ data: { content: "I attest." } }))
let attestationResponse: {
	attestations: { role: string; userId: string }[]
	signingMode: string
}
vi.mock("@/features/appointments/api/ien-attestation.hooks", () => ({
	useListAppointmentIenAttestationsQuery: () => ({
		data: attestationResponse,
		isPending: false,
		refetch: vi.fn(),
	}),
	usePreviewAppointmentIenAttestationQuery: (...args: unknown[]) => previewAttestation(...args),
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
	useMeetingEnbSigningStatusQuery: () => ({ data: undefined, isPending: false, refetch: vi.fn() }),
	useSignMeetingEnbEntryMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	SIGNER_ASSIGNMENT_POLL_MS: 5_000,
	useViewerAssignedMeetingDocuments: (args: { documentIds: readonly string[] }) => ({
		documentIds: [...args.documentIds],
		loading: false,
	}),
}))
vi.mock("@/features/appointments/api/session-presence.hooks", () => ({
	usePresenceStatusQuery: () => ({ data: undefined }),
}))
vi.mock("@/features/appointments/components/ien-presence-gate", () => ({
	IenPresenceGate: () => <div data-testid="presence-gate" />,
}))
vi.mock("@/features/appointments/components/meeting/dialogs/enb-signing-modal", () => ({
	EnbSigningModal: () => null,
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
				{
					userId: "client-1",
					role: "principal",
					signerRole: "principal",
					status: "signed",
					isViewer: false,
				},
				{
					userId: "w-1",
					role: "witness",
					signerRole: "witness",
					status: "signed",
					isViewer: false,
				},
				{
					userId: "enp-1",
					role: "notary",
					signerRole: "notary",
					status: "pending",
					isViewer: true,
				},
			],
		},
		isPending: false,
	}
}

describe("IenSignRouteEntry: attestation template variant", () => {
	beforeEach(() => {
		replace.mockClear()
		previewAttestation.mockClear()
		sessionStorage.clear()
		sessionUserId = "enp-1"
		search = new URLSearchParams({ documentFileId: "file-1", role: "enp" })
		appointment = inPersonAppointment()
		attestationResponse = { attestations: [], signingMode: "live" }
		refetchAppointment.mockReset()
	})

	function lastPreviewOptions() {
		return previewAttestation.mock.calls.at(-1)?.[3] as
			| { enabled?: boolean; signerCount?: string }
			| undefined
	}

	it("previews the 'multiple' text for a document with two principals", async () => {
		signers = signersResult("doconchain")
		;(signers.data as { signers: unknown[] }).signers.push({
			userId: "client-2",
			role: "principal",
			signerRole: "principal",
			status: "signed",
			isViewer: false,
		})
		render(<IenSignRouteEntry appointmentId="apt-1" />)
		expect(await screen.findByTestId("presence-gate")).toBeTruthy()
		expect(lastPreviewOptions()).toEqual(
			expect.objectContaining({ enabled: true, signerCount: "multiple" })
		)
	})

	it("previews the 'individual' text for one principal (witnesses and notary excluded)", async () => {
		signers = signersResult("doconchain")
		render(<IenSignRouteEntry appointmentId="apt-1" />)
		expect(await screen.findByTestId("presence-gate")).toBeTruthy()
		expect(lastPreviewOptions()).toEqual(
			expect.objectContaining({ enabled: true, signerCount: "individual" })
		)
	})

	it("waits for the signers before previewing", () => {
		signers = { data: undefined, isPending: true }
		search = new URLSearchParams({ documentFileId: "file-1", role: "principal" })
		sessionUserId = "client-1"
		render(<IenSignRouteEntry appointmentId="apt-1" />)
		expect(lastPreviewOptions()?.enabled).toBe(false)
	})
})

describe("IenSignRouteEntry: old ENP page for QSign documents", () => {
	beforeEach(() => {
		replace.mockClear()
		push.mockClear()
		recordAttestation.mockReset()
		sessionStorage.clear()
		sessionUserId = "enp-1"
		search = new URLSearchParams({ documentFileId: "file-1", role: "enp" })
		appointment = inPersonAppointment()
		attestationResponse = { attestations: [], signingMode: "live" }
		refetchAppointment.mockReset()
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

	it.each([
		["enp", "Opening the notary session…"],
		["principal", "Loading…"],
	])("while the appointment loads, a role=%s link says %s", (role, label) => {
		appointmentLoading = true
		search = new URLSearchParams({ documentFileId: "file-1", role })
		try {
			render(<IenSignRouteEntry appointmentId="apt-1" />)
			expect(screen.getByText(label)).toBeTruthy()
		} finally {
			appointmentLoading = false
		}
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

	describe("pre-signed principal ENB action", () => {
		function setPreSignedClientState(enbSigningStatus: string) {
			sessionUserId = "client-1"
			search = new URLSearchParams({ documentFileId: "file-1", role: "principal" })
			appointment = inPersonAppointment({ enbSigningStatus })
			attestationResponse = {
				signingMode: "pre_signed",
				attestations: [{ role: "principal", userId: "client-1" }],
			}
			signers = {
				data: {
					signingProvider: "qsign",
					signers: [
						{
							userId: "client-1",
							role: "principal",
							signerRole: "principal",
							status: "signed",
							isViewer: true,
						},
					],
				},
				isPending: false,
			}
		}

		it("keeps the completion message and return action, but hides ENB before sealing", () => {
			setPreSignedClientState("not_started")
			render(<IenSignRouteEntry appointmentId="apt-1" />)

			expect(screen.getByText("Attestation recorded")).toBeTruthy()
			expect(screen.getByRole("button", { name: "Back to appointment" })).toBeTruthy()
			expect(screen.queryByRole("button", { name: "Confirm notarial book" })).toBeNull()
		})

		it("does not show a separate book-confirmation button when ENB signing opens", () => {
			setPreSignedClientState("active")
			render(<IenSignRouteEntry appointmentId="apt-1" />)

			expect(screen.queryByRole("button", { name: "Confirm notarial book" })).toBeNull()
			expect(push).not.toHaveBeenCalledWith("/appointments/apt-1/enb-sign")
			expect(screen.getByRole("button", { name: "Back to appointment" })).toBeTruthy()
		})

		it.each([
			["a witness", "witness", "pre_signed", "witness-1"],
			["a live signing principal", "principal", "live", "client-1"],
		])("does not offer ENB signing to %s", (_label, role, signingMode, userId) => {
			setPreSignedClientState("active")
			sessionUserId = userId
			search = new URLSearchParams({ documentFileId: "file-1", role })
			attestationResponse = {
				signingMode,
				attestations: [{ role, userId }],
			}
			;(
				signers.data as {
					signers: {
						userId: string
						role: string
						signerRole: string
						status: string
						isViewer: boolean
					}[]
				}
			).signers[0] = {
				userId,
				role,
				signerRole: role,
				status: "signed",
				isViewer: true,
			}
			render(<IenSignRouteEntry appointmentId="apt-1" />)

			expect(screen.queryByRole("button", { name: "Confirm notarial book" })).toBeNull()
		})

		it("refreshes appointment status while the attested page waits for ENB signing", async () => {
			vi.useFakeTimers()
			try {
				setPreSignedClientState("not_started")
				const { rerender } = render(<IenSignRouteEntry appointmentId="apt-1" />)

				await act(async () => {
					await vi.advanceTimersByTimeAsync(5000)
				})
				expect(refetchAppointment).toHaveBeenCalledTimes(1)

				appointment = inPersonAppointment({ enbSigningStatus: "active" })
				rerender(<IenSignRouteEntry appointmentId="apt-1" />)
				expect(screen.queryByRole("button", { name: "Confirm notarial book" })).toBeNull()
			} finally {
				vi.useRealTimers()
			}
		})
	})
})

describe("IenSignRouteEntry: in-person booking client opened from Join session", () => {
	beforeEach(() => {
		replace.mockClear()
		sessionStorage.clear()
		sessionUserId = "client-1"
		search = new URLSearchParams({ role: "principal" })
		appointment = inPersonAppointment({ status: "in_session" })
		attestationResponse = { attestations: [], signingMode: "live" }
		refetchAppointment.mockReset()
		signers = { data: undefined, isPending: false }
		pendingPrincipalItems = [
			{ appointmentId: "apt-1", signerRole: "principal", documentFileId: "file-9" },
		]
	})

	it("resolves the principal's assigned document and reopens the link with it", async () => {
		render(<IenSignRouteEntry appointmentId="apt-1" />)

		await waitFor(() =>
			expect(replace).toHaveBeenCalledWith(
				"/appointments/apt-1/ien-sign?documentFileId=file-9&role=principal"
			)
		)
	})

	it("does not guess a document when none is assigned to them", async () => {
		pendingPrincipalItems = []
		render(<IenSignRouteEntry appointmentId="apt-1" />)

		await new Promise(resolve => setTimeout(resolve, 20))
		expect(replace).not.toHaveBeenCalled()
	})
})
