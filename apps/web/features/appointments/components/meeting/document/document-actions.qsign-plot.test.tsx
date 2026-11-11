import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentActions } from "./document-actions"

const { onPlotClick, signersState } = vi.hoisted(() => ({
	onPlotClick: vi.fn(),
	signersState: {
		signingProvider: "qsign" as "qsign" | "doconchain" | "docusign" | null,
	},
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/features/qsign-signing/components/qsign-field-placement", () => ({
	QsignPlacementDialog: ({ open }: { open: boolean }) =>
		open ? <div role="dialog">qsign placement dialog</div> : null,
}))

vi.mock("../../../api/meeting.hooks", () => ({
	useListMeetingDocumentSignerAssignmentsQuery: () => ({
		data: {
			signers: [{ userId: "user-1", role: "principal", signingOrder: 1 }],
		},
		isPending: false,
	}),
	useListMeetingDocumentSignersQuery: () => ({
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
			plotCompletedAt: null,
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
	}),
	useSetMeetingDocumentSignersMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

function renderActions() {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(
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
				onSignClick={() => undefined}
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
		signersState.signingProvider = "qsign"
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
})
