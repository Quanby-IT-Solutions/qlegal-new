import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentActions } from "./document-actions"

const {
	onPlotClick,
	onSignClick,
	signersState,
	placementState,
	openQsignWorkTab,
	workTabMessages,
} = vi.hoisted(() => {
	const listeners = new Set<() => void>()
	const workTabMessages = new Set<(message: unknown) => void>()
	return {
		// Hand-placed fields (the certificate slot is not counted). 0 = nothing plotted yet.
		placementState: { fieldCount: 0, locked: false, confirmationRequired: false },
		onPlotClick: vi.fn(),
		onSignClick: vi.fn(),
		openQsignWorkTab: vi.fn(() => ({ focus: vi.fn() })),
		workTabMessages,
		signersState: {
			signingProvider: "qsign" as "qsign" | "doconchain" | "docusign" | null,
			plotCompletedAt: null as string | null,
			signersConfirmedAt: null as string | null,
			subscribe(listener: () => void) {
				listeners.add(listener)
				return () => {
					listeners.delete(listener)
				}
			},
			completePlot() {
				signersState.plotCompletedAt = "2026-11-11T12:00:00.000Z"
				for (const listener of listeners) listener()
			},
		},
	}
})

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/features/qsign-signing/lib/qsign-work-tab", async importOriginal => {
	const actual =
		await importOriginal<typeof import("@/features/qsign-signing/lib/qsign-work-tab")>()
	return {
		...actual,
		openQsignWorkTab: (...args: unknown[]) => openQsignWorkTab(...args),
		subscribeQsignWorkDone: (
			_meetingId: string,
			onMessage: (message: {
				meetingId: string
				documentId: string
				kind: "plot" | "sign"
				at: string
			}) => void
		) => {
			workTabMessages.add(onMessage as (message: unknown) => void)
			return () => {
				workTabMessages.delete(onMessage as (message: unknown) => void)
			}
		},
	}
})

// Placement status is its own query; these tests cover ENP-placed fields.
vi.mock("@/features/qsign-signing/api/field-placement.hooks", () => ({
	fieldPlacementStatusKey: () => ["field-placement-status"],
	useFieldPlacementStatusQuery: () => ({
		data: {
			canPlace: true,
			actor: "enp",
			blockedReason: null,
			locked: placementState.locked,
			appointmentStatus: "in_session",
			fieldCount: placementState.fieldCount,
			confirmationRequired: placementState.confirmationRequired,
			secretaryEditedAt: null,
			secretaryEditedBy: null,
			confirmedAt: null,
			confirmedBy: null,
		},
		isPending: false,
	}),
	useConfirmSigningFieldsMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock("../../../api/meeting.hooks", async () => {
	const React = await import("react")
	return {
		useMeetingSignerParticipantsQuery: () => ({ data: undefined, isPending: false }),
		useListMeetingDocumentSignerAssignmentsQuery: () => ({
			data: {
				signers: [{ userId: "user-1", role: "principal", signingOrder: 1 }],
			},
			isPending: false,
		}),
		useListMeetingDocumentSignersQuery: () => {
			const [, setTick] = React.useState(0)
			React.useEffect(() => signersState.subscribe(() => setTick(tick => tick + 1)), [])
			return {
				data: {
					signers: [
						{
							userId: "user-1",
							email: "ana@example.com",
							displayName: "Ana",
							sequence: 1,
							role: "principal",
							signedAt: null,
							status: "waiting",
							appearanceMode: null,
						},
					],
					persistedSignerCount: 1,
					signedCount: 0,
					totalCount: 1,
					completed: false,
					plotCompletedAt: signersState.plotCompletedAt,
					signersConfirmedAt: signersState.signersConfirmedAt,
					doconchainProjectUuid: "dc-1",
					notarizedDocumentUrl: null,
					notarizationStatus: "draft",
					signingMode: "live",
					signingProvider: signersState.signingProvider,
					notarizedStoredInDb: false,
					notarizedPdfReady: false,
					documentPassword: null,
				},
				isPending: false,
				refetch: vi.fn(),
			}
		},
		useSessionNotaryPresence: (own: boolean | undefined) => own,
		useSetMeetingDocumentSignersMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
		useReorderMeetingDocumentSignersMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
		useRestartMeetingDocumentSigningMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	}
})

function renderActions(options?: { isEnp?: boolean; currentUserId?: string }) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	const isEnp = options?.isEnp ?? true
	return render(
		<QueryClientProvider client={queryClient}>
			<DocumentActions
				meetingId="apt-1"
				documentId="file-1"
				hasDoconchainProject
				participants={[]}
				participantsLoaded
				isEnp={isEnp}
				enpUserId="enp-1"
				currentUserId={options?.currentUserId ?? "enp-1"}
				currentUserEmail="enp@example.com"
				onSignClick={onSignClick}
				isLocallySigned={() => false}
				isSigningThisDocument={false}
				isSigningPending={false}
				onPlotClick={onPlotClick}
				documentName="Deed.pdf"
			/>
		</QueryClientProvider>
	)
}

describe("DocumentActions qsign plotting", () => {
	beforeEach(() => {
		onPlotClick.mockReset()
		onSignClick.mockReset()
		openQsignWorkTab.mockClear()
		openQsignWorkTab.mockImplementation(() => ({ focus: vi.fn() }))
		signersState.signingProvider = "qsign"
		signersState.plotCompletedAt = null
		signersState.signersConfirmedAt = null
		placementState.fieldCount = 0
		placementState.locked = false
		placementState.confirmationRequired = false
	})

	afterEach(() => {
		cleanup()
	})

	it("opens a new tab for a qsign meeting document plot", async () => {
		const user = userEvent.setup()
		renderActions()

		await user.click(screen.getByRole("button", { name: /plot signature fields/i }))

		expect(openQsignWorkTab).toHaveBeenCalledWith(
			expect.stringContaining("/appointments/apt-1/qsign-plot?"),
			"qsign-plot-apt-1-file-1"
		)
		expect(onPlotClick).not.toHaveBeenCalled()
		expect(screen.queryByRole("dialog")).toBeNull()
	})

	it("keeps Plot for pre-signed qsign without a DocOnChain UUID once signers are assigned", async () => {
		const user = userEvent.setup()
		signersState.signersConfirmedAt = "2026-11-16T05:00:00.000Z"
		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
		})
		render(
			<QueryClientProvider client={queryClient}>
				<DocumentActions
					meetingId="apt-1"
					documentId="file-1"
					hasDoconchainProject
					participants={[]}
					participantsLoaded
					isEnp
					enpUserId="enp-1"
					currentUserId="enp-1"
					currentUserEmail="enp@example.com"
					onSignClick={onSignClick}
					isLocallySigned={() => false}
					isSigningThisDocument={false}
					isSigningPending={false}
					onPlotClick={onPlotClick}
					documentName="Deed.pdf"
					isPreSigned
					presignedEnpDoconchain
				/>
			</QueryClientProvider>
		)

		expect(screen.getByRole("button", { name: /plot signature fields/i })).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /plot signature fields/i }))
		expect(openQsignWorkTab).toHaveBeenCalledWith(
			expect.stringContaining("/appointments/apt-1/qsign-plot?"),
			"qsign-plot-apt-1-file-1"
		)
	})

	it("hides Plot/Sign for archive-only pre-signed without an ENP seal project", () => {
		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
		})
		render(
			<QueryClientProvider client={queryClient}>
				<DocumentActions
					meetingId="apt-1"
					documentId="file-1"
					hasDoconchainProject={false}
					participants={[]}
					participantsLoaded
					isEnp
					enpUserId="enp-1"
					currentUserId="enp-1"
					currentUserEmail="enp@example.com"
					onSignClick={onSignClick}
					isLocallySigned={() => false}
					isSigningThisDocument={false}
					isSigningPending={false}
					onPlotClick={onPlotClick}
					documentName="Deed.pdf"
					isPreSigned
					presignedEnpDoconchain={false}
				/>
			</QueryClientProvider>
		)

		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
		expect(screen.queryByRole("button", { name: /sign document/i })).toBeNull()
	})

	it("keeps the pop-up plotter for a legacy meeting document", async () => {
		const user = userEvent.setup()
		signersState.signingProvider = "docusign"
		renderActions()

		await user.click(screen.getByRole("button", { name: /plot signature fields/i }))

		expect(onPlotClick).toHaveBeenCalledWith("file-1")
		expect(openQsignWorkTab).not.toHaveBeenCalled()
	})

	it("shows Sign Document after a plot tab reports completion", async () => {
		const user = userEvent.setup()
		renderActions({ isEnp: true, currentUserId: "user-1" })

		expect(screen.getByText("Plot signature fields before signers can sign.")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Sign Document" })).toBeNull()

		await user.click(screen.getByRole("button", { name: /plot signature fields/i }))
		signersState.completePlot()
		for (const listener of workTabMessages) {
			listener({
				meetingId: "apt-1",
				documentId: "file-1",
				kind: "plot",
				at: "2026-11-11T12:00:00.000Z",
			})
		}

		expect(await screen.findByRole("button", { name: "Sign Document" })).toBeInTheDocument()
		expect(screen.queryByText("Plot signature fields before signers can sign.")).toBeNull()

		cleanup()
		renderActions({ isEnp: false, currentUserId: "user-1" })

		expect(screen.getByRole("button", { name: "Sign Document" })).toBeInTheDocument()
		expect(screen.queryByText("Plot signature fields before signers can sign.")).toBeNull()
	})

	it("offers Edit signature fields once fields are saved without completing the plot", async () => {
		const user = userEvent.setup()
		// Pre-session Save and close: fields exist, plotCompletedAt stays null.
		placementState.fieldCount = 3
		renderActions()

		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
		expect(screen.getByText("3 fields placed")).toBeInTheDocument()
		expect(screen.queryByText("Plot signature fields before signers can sign.")).toBeNull()

		await user.click(screen.getByRole("button", { name: "Edit signature fields" }))
		expect(openQsignWorkTab).toHaveBeenCalledWith(
			expect.stringContaining("/appointments/apt-1/qsign-plot?"),
			"qsign-plot-apt-1-file-1"
		)
	})

	it("says 1 field placed for a single field", () => {
		placementState.fieldCount = 1
		renderActions()
		expect(screen.getByText("1 field placed")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Edit signature fields" })).toBeInTheDocument()
	})

	it("labels the button Review fields while the ENP must confirm secretary fields", () => {
		placementState.fieldCount = 2
		placementState.confirmationRequired = true
		renderActions()
		expect(screen.getByRole("button", { name: "Review fields" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
	})

	it("hides both Plot and Edit once placement is locked", () => {
		placementState.fieldCount = 2
		placementState.locked = true
		renderActions()
		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
		expect(screen.queryByRole("button", { name: "Edit signature fields" })).toBeNull()
	})

	it("keeps DocOnChain on Plot Signature Fields regardless of qsign field counts", () => {
		signersState.signingProvider = "doconchain"
		placementState.fieldCount = 3
		renderActions()
		expect(screen.getByRole("button", { name: /plot signature fields/i })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Edit signature fields" })).toBeNull()
	})

	it("opens a new tab for qsign signing and leaves legacy signing on the pop-up", async () => {
		const user = userEvent.setup()
		signersState.plotCompletedAt = "2026-11-11T12:00:00.000Z"
		renderActions({ isEnp: true, currentUserId: "user-1" })

		await user.click(screen.getByRole("button", { name: "Sign Document" }))

		expect(openQsignWorkTab).toHaveBeenCalledWith(
			expect.stringContaining("/appointments/apt-1/qsign-sign?"),
			"qsign-sign-apt-1-file-1"
		)
		expect(onSignClick).not.toHaveBeenCalled()

		cleanup()
		signersState.signingProvider = "docusign"
		openQsignWorkTab.mockClear()
		renderActions({ isEnp: false, currentUserId: "user-1" })
		await user.click(screen.getByRole("button", { name: "Sign Document" }))
		expect(onSignClick).toHaveBeenCalledWith("enp@example.com", "file-1", "principal")
		expect(openQsignWorkTab).not.toHaveBeenCalled()
	})
})
