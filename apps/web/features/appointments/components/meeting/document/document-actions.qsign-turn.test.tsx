import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentActions } from "./document-actions"

type RosterStatus = "signed" | "current" | "waiting"
type Row = {
	userId: string
	displayName: string
	role: "principal" | "witness" | "notary"
	sequence: number
	status: RosterStatus
}

const { openQsignWorkTab, roster, workTabMessages } = vi.hoisted(() => {
	const listeners = new Set<() => void>()
	const workTabMessages = new Set<(message: unknown) => void>()
	const roster = {
		rows: [] as Row[],
		subscribe(listener: () => void) {
			listeners.add(listener)
			return () => {
				listeners.delete(listener)
			}
		},
		set(rows: Row[]) {
			roster.rows = rows
			for (const listener of listeners) listener()
		},
	}
	return { openQsignWorkTab: vi.fn(() => ({ focus: vi.fn() })), roster, workTabMessages }
})

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))

vi.mock("@/features/qsign-signing/lib/qsign-work-tab", async importOriginal => {
	const actual =
		await importOriginal<typeof import("@/features/qsign-signing/lib/qsign-work-tab")>()
	return {
		...actual,
		openQsignWorkTab: (...args: unknown[]) => openQsignWorkTab(...args),
		subscribeQsignWorkDone: (_meetingId: string, onMessage: (message: unknown) => void) => {
			workTabMessages.add(onMessage)
			return () => {
				workTabMessages.delete(onMessage)
			}
		},
	}
})

// Placement status is its own query; these tests cover ENP-placed fields (no review pending).
vi.mock("@/features/qsign-signing/api/field-placement.hooks", () => ({
	fieldPlacementStatusKey: () => ["field-placement-status"],
	useFieldPlacementStatusQuery: () => ({
		data: {
			canPlace: true,
			actor: "enp",
			blockedReason: null,
			locked: false,
			appointmentStatus: "in_session",
			fieldCount: 1,
			confirmationRequired: false,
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
		useListMeetingDocumentSignerAssignmentsQuery: () => {
			const [, setTick] = React.useState(0)
			React.useEffect(() => roster.subscribe(() => setTick(tick => tick + 1)), [])
			return {
				data: {
					signers: roster.rows.map(row => ({
						userId: row.userId,
						role: row.role,
						signingOrder: row.sequence,
					})),
				},
				isPending: false,
			}
		},
		useListMeetingDocumentSignersQuery: () => {
			const [, setTick] = React.useState(0)
			React.useEffect(() => roster.subscribe(() => setTick(tick => tick + 1)), [])
			const signed = roster.rows.filter(row => row.status === "signed").length
			return {
				data: {
					signers: roster.rows.map(row => ({
						userId: row.userId,
						email: `${row.userId}@example.com`,
						displayName: row.displayName,
						sequence: row.sequence,
						role: row.role,
						signedAt: row.status === "signed" ? "2026-11-14T01:00:00.000Z" : null,
						status: row.status,
						appearanceMode: null,
					})),
					persistedSignerCount: roster.rows.length,
					signedCount: signed,
					totalCount: roster.rows.length,
					completed: false,
					plotCompletedAt: "2026-11-14T00:00:00.000Z",
					doconchainProjectUuid: null,
					notarizedDocumentUrl: null,
					notarizationStatus: "draft",
					signingMode: "live",
					signingProvider: "qsign",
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

const maria = (status: RosterStatus): Row => ({
	userId: "maria",
	displayName: "Maria Santos",
	role: "principal",
	sequence: 1,
	status,
})
const notary = (status: RosterStatus, sequence = 2): Row => ({
	userId: "enp-1",
	displayName: "Atty. Nora Reyes",
	role: "notary",
	sequence,
	status,
})

function renderCard(options: {
	viewerId: string
	isEnp?: boolean
	canManageSigning?: boolean
	queryClient?: QueryClient
}) {
	const queryClient =
		options.queryClient ??
		new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
	return render(
		<QueryClientProvider client={queryClient}>
			<DocumentActions
				meetingId="apt-1"
				documentId="file-1"
				hasDoconchainProject
				participants={[]}
				participantsLoaded
				isEnp={options.isEnp ?? options.viewerId === "enp-1"}
				canManageSigning={options.canManageSigning}
				enpUserId="enp-1"
				currentUserId={options.viewerId}
				currentUserEmail={`${options.viewerId}@example.com`}
				onSignClick={vi.fn()}
				isLocallySigned={() => false}
				isSigningThisDocument={false}
				isSigningPending={false}
				onPlotClick={vi.fn()}
				documentName="Deed.pdf"
			/>
		</QueryClientProvider>
	)
}

/** Any sign or start control on the card, enabled or not (the manager-only reorder control is not one). */
function signControls() {
	return screen
		.queryAllByRole("button", { name: /sign|prepare|start|continue/i })
		.filter(button => button.textContent?.trim() !== "Change signing order")
}

describe("DocumentActions QSIGN turn gating", () => {
	beforeEach(() => {
		openQsignWorkTab.mockClear()
		roster.set([])
	})

	afterEach(() => {
		cleanup()
	})

	it("shows the principal on their turn the button and the your-turn text", async () => {
		const user = userEvent.setup()
		roster.set([maria("current"), notary("waiting")])
		renderCard({ viewerId: "maria" })

		expect(screen.getByText("Your turn to sign.")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Sign Document" }))
		expect(openQsignWorkTab).toHaveBeenCalledWith(
			expect.stringContaining("/appointments/apt-1/qsign-sign?"),
			"qsign-sign-apt-1-file-1"
		)
		expect(screen.getByText("Current")).toBeInTheDocument()
		expect(screen.getByText("Waiting")).toBeInTheDocument()
	})

	it("gives the notary no button at all while the principal is current", () => {
		roster.set([maria("current"), notary("waiting")])
		renderCard({ viewerId: "enp-1" })

		expect(screen.getByText("Waiting for Maria Santos to sign.")).toBeInTheDocument()
		expect(screen.queryByText(/wait for earlier signers/i)).toBeNull()
		expect(screen.queryByText("Prepare signing")).toBeNull()
		expect(signControls()).toHaveLength(0)
		// Sent fields are locked even before the principal signs.
		expect(screen.queryAllByRole("button")).toEqual([])
	})

	it("shows the notary the button on their own step", () => {
		roster.set([maria("signed"), notary("current")])
		renderCard({ viewerId: "enp-1" })

		expect(screen.getByText("Your turn to sign.")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Sign Document" })).toBeEnabled()
	})

	it("hides the button from a signer who already signed and names who is left", () => {
		roster.set([maria("signed"), notary("current")])
		renderCard({ viewerId: "maria" })

		expect(
			screen.getByText("You signed. Waiting for Atty. Nora Reyes to sign.")
		).toBeInTheDocument()
		expect(signControls()).toHaveLength(0)
	})

	it("hides the button from a non-signing manager and from a viewer who is not a signer", () => {
		roster.set([maria("current"), notary("waiting")])
		renderCard({ viewerId: "secretary-1", isEnp: false, canManageSigning: true })
		expect(signControls()).toHaveLength(0)
		cleanup()
		renderCard({ viewerId: "stranger", isEnp: false })
		expect(signControls()).toHaveLength(0)
	})

	it("names every current signer and gives each of them, and only them, the button", () => {
		const juan: Row = { ...maria("current"), userId: "juan", displayName: "Juan Cruz" }
		const ana: Row = {
			userId: "ana",
			displayName: "Ana Lim",
			role: "witness",
			sequence: 2,
			status: "waiting",
		}
		roster.set([maria("current"), juan, ana, notary("waiting", 3)])

		renderCard({ viewerId: "ana" })
		expect(screen.getByText("Waiting for Maria Santos and Juan Cruz to sign.")).toBeInTheDocument()
		expect(signControls()).toHaveLength(0)
		cleanup()

		renderCard({ viewerId: "enp-1" })
		expect(screen.getByText("Waiting for Maria Santos and Juan Cruz to sign.")).toBeInTheDocument()
		expect(signControls()).toHaveLength(0)
		cleanup()

		renderCard({ viewerId: "juan" })
		expect(screen.getByRole("button", { name: "Sign Document" })).toBeInTheDocument()
		expect(screen.getByText("Your turn to sign.")).toBeInTheDocument()
	})

	it("lists three current signers as 'A, B and C' and falls back for a missing name", () => {
		const row = (userId: string, displayName: string): Row => ({
			userId,
			displayName,
			role: "principal",
			sequence: 1,
			status: "current",
		})
		roster.set([row("a", "Ada"), row("b", "Ben"), row("c", "Cy"), notary("waiting")])
		renderCard({ viewerId: "enp-1" })
		expect(screen.getByText("Waiting for Ada, Ben and Cy to sign.")).toBeInTheDocument()
		cleanup()

		roster.set([row("a", "Signer"), notary("waiting")])
		renderCard({ viewerId: "enp-1" })
		expect(screen.getByText("Waiting for another signer to sign.")).toBeInTheDocument()
	})

	it("swaps the notary's waiting text for their button when the turn advances", () => {
		roster.set([maria("current"), notary("waiting")])
		renderCard({ viewerId: "enp-1" })
		expect(screen.getByText("Waiting for Maria Santos to sign.")).toBeInTheDocument()
		expect(signControls()).toHaveLength(0)

		// The roster refetch after Maria completes: the existing query data changes.
		act(() => {
			roster.set([maria("signed"), notary("current")])
		})

		expect(screen.queryByText(/waiting for maria santos/i)).toBeNull()
		expect(screen.getByText("Your turn to sign.")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Sign Document" })).toBeEnabled()
	})

	it("refetches the roster when a sign tab reports it is done, so the next signer is promoted", () => {
		roster.set([maria("current"), notary("waiting")])
		const queryClient = new QueryClient()
		const invalidate = vi.spyOn(queryClient, "invalidateQueries")
		renderCard({ viewerId: "maria", queryClient })

		for (const listener of workTabMessages) {
			listener({
				meetingId: "apt-1",
				documentId: "file-1",
				kind: "sign",
				at: "2026-11-14T01:00:00.000Z",
			})
		}

		// The roster refetch, and (#1004) the field placement status so a lock or review
		// state set in the sign tab shows up.
		expect(invalidate).toHaveBeenCalledTimes(2)
		const keys = invalidate.mock.calls.map(call => JSON.stringify(call[0]?.queryKey))
		const rosterKey = keys.find(key => key.includes("listMeetingDocumentSigners"))
		expect(rosterKey).toContain("file-1")
		const placement = keys.find(key => key.includes("getFieldPlacementStatus"))
		expect(placement).toContain("file-1")
	})

	it("keeps the signer list readable for every viewer", () => {
		roster.set([maria("current"), notary("waiting")])
		renderCard({ viewerId: "enp-1" })
		const list = screen.getByRole("list")
		expect(within(list).getByText("Maria Santos")).toBeInTheDocument()
		expect(within(list).getByText("Current")).toBeInTheDocument()
		expect(within(list).getByText("Waiting")).toBeInTheDocument()
	})
})
