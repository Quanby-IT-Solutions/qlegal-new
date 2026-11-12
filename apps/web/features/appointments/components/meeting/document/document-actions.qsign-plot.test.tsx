import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentActions } from "./document-actions"

const { onPlotClick, onSignClick, signersState } = vi.hoisted(() => {
	const listeners = new Set<() => void>()
	return {
		onPlotClick: vi.fn(),
		onSignClick: vi.fn(),
		signersState: {
			signingProvider: "qsign" as "qsign" | "doconchain" | "docusign" | null,
			plotCompletedAt: null as string | null,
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

vi.mock("@/features/qsign-signing/components/qsign-signer-ceremony", () => ({
	QsignCeremonyDialog: ({
		open,
		signer,
	}: {
		open: boolean
		signer: { name: string }
	}) =>
		open ? (
			<div role="dialog" aria-label={`Sign as ${signer.name}`}>
				<section aria-label={`${signer.name} signing`}>Notario.PH by Qlegal</section>
			</div>
		) : null,
	QsignSignerCeremony: ({ signer }: { signer: { name: string } }) => (
		<section aria-label={`${signer.name} signing`}>Notario.PH by Qlegal</section>
	),
}))

vi.mock("@/features/qsign-signing/components/qsign-field-placement", () => ({
	QsignPlacementDialog: ({ open, onSaved }: { open: boolean; onSaved?: () => void }) =>
		open ? (
			<div role="dialog">
				qsign placement dialog
				<button
					type="button"
					onClick={() => {
						signersState.completePlot()
						onSaved?.()
					}}
				>
					Save fields
				</button>
			</div>
		) : null,
}))

vi.mock("../../../api/meeting.hooks", async () => {
	const React = await import("react")
	return {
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
		useSetMeetingDocumentSignersMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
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
		signersState.signingProvider = "qsign"
		signersState.plotCompletedAt = null
	})

	it("opens the embedded editor for a qsign meeting document", async () => {
		const user = userEvent.setup()
		renderActions()

		await user.click(screen.getByRole("button", { name: /plot signature fields/i }))

		expect(screen.getByRole("dialog", { name: "" })).toHaveTextContent("qsign placement dialog")
		expect(onPlotClick).not.toHaveBeenCalled()
	})

	it("keeps the pop-up plotter for a legacy meeting document", async () => {
		const user = userEvent.setup()
		signersState.signingProvider = "docusign"
		renderActions()

		await user.click(screen.getByRole("button", { name: /plot signature fields/i }))

		expect(onPlotClick).toHaveBeenCalledWith("file-1")
		expect(screen.queryByRole("dialog")).toBeNull()
	})

	it("shows Sign Document after a meeting save refreshes plot completion", async () => {
		const user = userEvent.setup()
		renderActions({ isEnp: true, currentUserId: "user-1" })

		expect(screen.getByText("Plot signature fields before signers can sign.")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Sign Document" })).toBeNull()

		await user.click(screen.getByRole("button", { name: /plot signature fields/i }))
		await user.click(screen.getByRole("button", { name: "Save fields" }))

		expect(await screen.findByRole("button", { name: "Sign Document" })).toBeInTheDocument()
		expect(screen.queryByText("Plot signature fields before signers can sign.")).toBeNull()
		expect(screen.queryByText("Waiting for signature fields to be plotted.")).toBeNull()

		cleanup()
		renderActions({ isEnp: false, currentUserId: "user-1" })

		expect(screen.getByRole("button", { name: "Sign Document" })).toBeInTheDocument()
		expect(screen.queryByText("Plot signature fields before signers can sign.")).toBeNull()
		expect(screen.queryByText("Waiting for signature fields to be plotted.")).toBeNull()
	})

	it("opens the meeting ceremony dialog for qsign and leaves legacy signing on the pop-up", async () => {
		const user = userEvent.setup()
		signersState.plotCompletedAt = "2026-11-11T12:00:00.000Z"
		renderActions({ isEnp: true, currentUserId: "user-1" })

		await user.click(screen.getByRole("button", { name: "Sign Document" }))

		expect(screen.getByRole("dialog", { name: "Sign as Signer" })).toHaveTextContent(
			"Notario.PH by Qlegal"
		)
		expect(onSignClick).not.toHaveBeenCalled()

		cleanup()
		signersState.signingProvider = "docusign"
		renderActions({ isEnp: false, currentUserId: "user-1" })
		await user.click(screen.getByRole("button", { name: "Sign Document" }))
		expect(onSignClick).toHaveBeenCalledWith("enp@example.com", "file-1", "principal")
		expect(screen.queryByRole("dialog", { name: "Sign as Signer" })).toBeNull()
	})
})
