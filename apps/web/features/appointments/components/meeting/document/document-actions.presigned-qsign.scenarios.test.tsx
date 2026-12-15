/**
 * Scenario matrix for REN pre-signed Docs actions after qsign initiate.
 * Covers the bug that wiped Plot/Sign when no DocOnChain UUID existed.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentActions } from "./document-actions"

const { onPlotClick, onSignClick, openQsignWorkTab, signersState, placementState } = vi.hoisted(
	() => {
		const listeners = new Set<() => void>()
		return {
			// Hand-placed fields (the certificate slot is not counted). 0 = nothing plotted yet.
			placementState: { fieldCount: 0, locked: false, confirmationRequired: false },
			onPlotClick: vi.fn(),
			onSignClick: vi.fn(),
			openQsignWorkTab: vi.fn(() => ({ focus: vi.fn() })),
			signersState: {
				signingProvider: "qsign" as "qsign" | "doconchain" | "docusign" | null,
				plotCompletedAt: null as string | null,
				signersConfirmedAt: null as string | null,
				enpSigned: false,
				subscribe(listener: () => void) {
					listeners.add(listener)
					return () => {
						listeners.delete(listener)
					}
				},
				completePlot() {
					signersState.plotCompletedAt = "2026-11-16T06:00:00.000Z"
					for (const listener of listeners) listener()
				},
				markEnpSigned() {
					signersState.enpSigned = true
					for (const listener of listeners) listener()
				},
			},
		}
	}
)

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/features/qsign-signing/lib/qsign-work-tab", async importOriginal => {
	const actual =
		await importOriginal<typeof import("@/features/qsign-signing/lib/qsign-work-tab")>()
	return {
		...actual,
		openQsignWorkTab: (...args: unknown[]) => openQsignWorkTab(...args),
		subscribeQsignWorkDone: () => () => undefined,
	}
})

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
				signers: [{ userId: "enp-1", role: "notary", signingOrder: 1 }],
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
							userId: "enp-1",
							email: "enp@example.com",
							displayName: "Atty. Elena Reyes",
							sequence: 1,
							role: "notary",
							signedAt: signersState.enpSigned ? "2026-11-16T06:05:00.000Z" : null,
							status: signersState.enpSigned ? "signed" : "current",
							appearanceMode: null,
						},
					],
					persistedSignerCount: 1,
					signedCount: signersState.enpSigned ? 1 : 0,
					totalCount: 1,
					completed: signersState.enpSigned,
					plotCompletedAt: signersState.plotCompletedAt,
					signersConfirmedAt: signersState.signersConfirmedAt,
					doconchainProjectUuid: null,
					notarizedDocumentUrl: null,
					notarizationStatus: "draft",
					signingMode: "pre_signed",
					signingProvider: signersState.signingProvider,
					notarizedStoredInDb: false,
					notarizedPdfReady: false,
					documentPassword: null,
					notaryPresent: true,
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

function renderPresigned(options?: {
	presignedEnpDoconchain?: boolean
	hasDoconchainProject?: boolean
	isEnp?: boolean
	plotReturnTo?: "meeting" | "appointment" | "secretary"
}) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(
		<QueryClientProvider client={queryClient}>
			<DocumentActions
				meetingId="apt-ren-1"
				documentId="file-moa-1"
				hasDoconchainProject={options?.hasDoconchainProject ?? true}
				participants={[]}
				participantsLoaded
				isEnp={options?.isEnp ?? true}
				enpUserId="enp-1"
				currentUserId="enp-1"
				currentUserEmail="enp@example.com"
				onSignClick={onSignClick}
				isLocallySigned={() => false}
				isSigningThisDocument={false}
				isSigningPending={false}
				onPlotClick={onPlotClick}
				documentName="Sample_MOA_2_Signatories_1_EnP.pdf"
				isPreSigned
				presignedEnpDoconchain={options?.presignedEnpDoconchain ?? true}
				plotReturnTo={options?.plotReturnTo}
			/>
		</QueryClientProvider>
	)
}

describe("REN pre-signed qsign Docs scenarios", () => {
	beforeEach(() => {
		onPlotClick.mockReset()
		onSignClick.mockReset()
		openQsignWorkTab.mockClear()
		openQsignWorkTab.mockImplementation(() => ({ focus: vi.fn() }))
		signersState.signingProvider = "qsign"
		signersState.plotCompletedAt = null
		signersState.signersConfirmedAt = null
		signersState.enpSigned = false
		placementState.fieldCount = 0
		placementState.locked = false
		placementState.confirmationRequired = false
	})

	afterEach(() => {
		cleanup()
	})

	it("hides Edit before signers are added and fields are plotted; shows Edit after fields are saved", () => {
		renderPresigned({ presignedEnpDoconchain: true, hasDoconchainProject: true })
		expect(screen.queryByRole("button", { name: "Edit signature fields" })).toBeNull()
		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
		expect(screen.getByRole("button", { name: "Add Signers" })).toBeInTheDocument()
		cleanup()

		signersState.signersConfirmedAt = "2026-11-16T05:00:00.000Z"
		placementState.fieldCount = 2
		renderPresigned({ presignedEnpDoconchain: true, hasDoconchainProject: true })
		expect(screen.getByRole("button", { name: "Edit signature fields" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
		expect(screen.getByText("2 fields placed")).toBeInTheDocument()
	})

	it("Scenario A — after initiate (qsign, no DC UUID): Plot is visible for ENP", () => {
		signersState.signersConfirmedAt = "2026-11-16T05:00:00.000Z"
		renderPresigned({ presignedEnpDoconchain: true, hasDoconchainProject: true })
		expect(screen.getByRole("button", { name: /plot signature fields/i })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /sign document/i })).toBeNull()
		expect(screen.getByText(/plot notary signature fields/i)).toBeInTheDocument()
	})

	it("Scenario A2 — fields saved (Save and close), plot not completed: Edit, not Plot", () => {
		signersState.signersConfirmedAt = "2026-11-16T05:00:00.000Z"
		placementState.fieldCount = 2
		renderPresigned({ presignedEnpDoconchain: true, hasDoconchainProject: true })
		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
		expect(screen.getByRole("button", { name: "Edit signature fields" })).toBeInTheDocument()
		expect(screen.getByText("2 fields placed")).toBeInTheDocument()
		expect(screen.queryByText(/plot notary signature fields/i)).toBeNull()
	})

	it("Scenario B — regression: pre-signed without seal flag still hides Plot/Sign", () => {
		renderPresigned({
			presignedEnpDoconchain: false,
			hasDoconchainProject: false,
		})
		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
		expect(screen.queryByRole("button", { name: /sign document/i })).toBeNull()
	})

	it("Scenario C — Plot opens in-app qsign tab, not legacy DocOnChain pop-up", async () => {
		const user = userEvent.setup()
		signersState.signersConfirmedAt = "2026-11-16T05:00:00.000Z"
		renderPresigned()
		await user.click(screen.getByRole("button", { name: /plot signature fields/i }))
		expect(openQsignWorkTab).toHaveBeenCalledWith(
			expect.stringContaining("/appointments/apt-ren-1/qsign-plot?"),
			"qsign-plot-apt-ren-1-file-moa-1"
		)
		expect(onPlotClick).not.toHaveBeenCalled()
	})

	it("Scenario D — after plot complete: Sign Document appears for ENP", () => {
		signersState.plotCompletedAt = "2026-11-16T06:00:00.000Z"
		renderPresigned()
		expect(screen.getByRole("button", { name: /sign document/i })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
	})

	it("Scenario D2 — pre-session appointment prep: Edit fields yes, Sign Document no", () => {
		signersState.plotCompletedAt = "2026-11-16T06:00:00.000Z"
		renderPresigned({ plotReturnTo: "appointment" })
		expect(screen.queryByRole("button", { name: /sign document/i })).toBeNull()
		expect(
			screen.getByText(/sign the notarial seal after you join the session/i)
		).toBeInTheDocument()
	})

	it("Scenario E — Sign opens qsign sign tab for notary", async () => {
		const user = userEvent.setup()
		signersState.plotCompletedAt = "2026-11-16T06:00:00.000Z"
		renderPresigned()
		await user.click(screen.getByRole("button", { name: /sign document/i }))
		expect(openQsignWorkTab).toHaveBeenCalledWith(
			expect.stringContaining("/appointments/apt-ren-1/qsign-sign?"),
			"qsign-sign-apt-ren-1-file-moa-1"
		)
		expect(onSignClick).not.toHaveBeenCalled()
	})

	it("Scenario F — non-ENP viewer sees waiting copy, not Plot/Sign", () => {
		signersState.plotCompletedAt = null
		renderPresigned({ isEnp: false })
		expect(screen.queryByRole("button", { name: /plot signature fields/i })).toBeNull()
		expect(screen.queryByRole("button", { name: /sign document/i })).toBeNull()
		expect(screen.getByText(/waiting for signature fields to be plotted/i)).toBeInTheDocument()
	})
})
