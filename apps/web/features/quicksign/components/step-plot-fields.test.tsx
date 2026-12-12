import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { StepPlotFields } from "./step-plot-fields"

const {
	handlePlotClick,
	initiateSigning,
	markPlotComplete,
	onContinue,
	prepareSigning,
	projectState,
	toastError,
	toastInfo,
	toastSuccess,
} = vi.hoisted(() => ({
	handlePlotClick: vi.fn(),
	initiateSigning: vi.fn(),
	markPlotComplete: vi.fn(),
	onContinue: vi.fn(),
	prepareSigning: vi.fn(),
	projectState: {
		data: {
			id: "qs-1",
			status: "pending_signatures" as string,
			doconchainProjectUuid: null as string | null,
			signingProvider: null as null | "doconchain" | "docusign" | "qsign",
			signatories: [] as Array<{
				id: string
				name: string
				email: string
				role: "principal" | "witness" | "notary"
				signedAt: string | null
				order: number
			}>,
		},
	},
	toastError: vi.fn(),
	toastInfo: vi.fn(),
	toastSuccess: vi.fn(),
}))

vi.mock("sonner", () => ({
	toast: {
		error: toastError,
		info: toastInfo,
		success: toastSuccess,
	},
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		documentReviewRequest: { key: () => ["documentReviewRequest"] },
		quicksign: {
			key: () => ["quicksign"],
			get: { key: () => ["quicksign", "get"] },
		},
	},
	orpcClient: {},
}))

vi.mock("../api/use-quicksign-plotting", () => ({
	useQuicksignPlotting: () => ({
		handleConfirmPlotDone: markPlotComplete,
		handlePlotClick,
		isConfirmingPlot: false,
		isPlottingPending: false,
		plotConfirmOpen: false,
		setPlotConfirmOpen: vi.fn(),
	}),
}))

vi.mock("@/features/qsign-signing/components/qsign-field-placement", () => ({
	QsignFieldPlacement: () => <div data-testid="qsign-field-placement">Field placement editor</div>,
}))

vi.mock("../api/quicksign.hooks", () => ({
	useInitiateQuicksignSigningMutation: () => ({
		isPending: false,
		mutateAsync: initiateSigning,
	}),
	useQuicksignProjectQuery: () => ({
		data: projectState.data,
		isSuccess: true,
	}),
	useQuicksignProjectsQuery: () => ({
		data: [],
		isSuccess: true,
	}),
}))

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useDocumentReviewRequestQuery: () => ({
		data: null,
		isSuccess: true,
	}),
	usePrepareReviewQuicksignSigningMutation: () => ({
		isPending: false,
		mutateAsync: prepareSigning,
	}),
}))

vi.mock("@/features/appointments/components/meeting/dialogs/plot-confirm-dialog", () => ({
	PlotConfirmDialog: () => null,
}))

vi.mock("./ien-review-documents-panel", () => ({
	IenReviewDocumentsPanel: () => <div>Ien review documents</div>,
}))

vi.mock("@/features/edst/api/edst.hooks", () => ({
	useEdstDocumentsQuery: () => ({
		data: {
			editable: true,
			documents: [
				{
					fileObjectId: "file-1",
					transactionNo: "324567",
					paidAt: "2026-11-04T03:45:00+08:00",
					atcCode: "DS114",
					edstCount: 1,
					// d8ab28b2e: a receipt counts as saved only with the stamp amount too.
					amountPhp: 30,
				},
			],
		},
	}),
}))

vi.mock("@/features/edst/components/edst-details-card", () => ({
	EdstDetailsCard: ({
		source,
		id,
		collapseWhenSaved,
	}: {
		source: string
		id: string
		collapseWhenSaved?: boolean
	}) => (
		<div
			data-testid="edst-details"
			data-source={source}
			data-id={id}
			data-collapse={collapseWhenSaved ? "1" : "0"}
		/>
	),
}))

function renderPlotFields(overrides: Partial<React.ComponentProps<typeof StepPlotFields>> = {}) {
	const queryClient = new QueryClient({
		defaultOptions: {
			mutations: { retry: false },
			queries: { retry: false },
		},
	})

	return render(
		<QueryClientProvider client={queryClient}>
			<StepPlotFields
				projectId="qs-1"
				projectRef="QS-1"
				documentTitle="AffidavitOfDiscrepancy.pdf"
				signerEmail="lxlmiraculum@gmail.com"
				ienFromReview
				reviewQueue={null}
				plotCompletedAt={null}
				isLoading={false}
				error={null}
				onContinue={onContinue}
				onStartAnother={() => {}}
				{...overrides}
			/>
		</QueryClientProvider>
	)
}

describe("StepPlotFields", () => {
	beforeEach(() => {
		sessionStorage.clear()
		initiateSigning.mockReset()
		initiateSigning.mockResolvedValue({})
		handlePlotClick.mockReset()
		markPlotComplete.mockReset()
		onContinue.mockReset()
		prepareSigning.mockReset()
		prepareSigning.mockResolvedValue({
			bootstrappedCount: 0,
			initiatedCount: 0,
			totalDocuments: 1,
			allReady: true,
		})
		toastError.mockReset()
		toastInfo.mockReset()
		toastSuccess.mockReset()
		projectState.data = {
			id: "qs-1",
			status: "pending_signatures",
			doconchainProjectUuid: null,
			signingProvider: null,
			signatories: [],
		}
	})

	it("does not show a standalone initiate button in live IEN mode", () => {
		renderPlotFields()

		expect(screen.queryByRole("button", { name: /initiate signing process/i })).toBeNull()
		expect(screen.getByRole("button", { name: /continue to send links/i })).toBeEnabled()
	})

	it("initiates the signing project from Continue when the project is not ready", async () => {
		const user = userEvent.setup()
		renderPlotFields()

		await user.click(screen.getByRole("button", { name: /continue to send links/i }))

		await waitFor(() => {
			expect(initiateSigning).toHaveBeenCalledWith("qs-1")
		})
		expect(onContinue).not.toHaveBeenCalled()
	})

	it("shows an error and does not continue when hidden initiation fails", async () => {
		const user = userEvent.setup()
		initiateSigning.mockRejectedValueOnce(new Error("DocOnChain failed"))
		renderPlotFields()

		await user.click(screen.getByRole("button", { name: /continue to send links/i }))

		await waitFor(() => {
			expect(toastError).toHaveBeenCalled()
		})
		expect(onContinue).not.toHaveBeenCalled()
	})

	it("shows a blue info toast for missing ENP commission profile details", async () => {
		const user = userEvent.setup()
		initiateSigning.mockRejectedValueOnce(
			new Error(
				"Could not initiate signing project: ENP roll number and NPN commission number are required on the profile before notarizing. Update Profile → Commission details so the seal QR can link to commission status."
			)
		)
		renderPlotFields()

		await user.click(screen.getByRole("button", { name: /continue to send links/i }))

		await waitFor(() => {
			expect(toastInfo).toHaveBeenCalled()
		})
		expect(toastError).not.toHaveBeenCalled()
		expect(onContinue).not.toHaveBeenCalled()
	})

	it("keeps saved eDST collapsed below session actions while the IEN session is open", () => {
		renderPlotFields({
			reviewQueue: {
				reviewRequestId: "review_123",
				totalDocuments: 1,
				currentIndex: 1,
				completedCount: 0,
				hasMore: false,
			},
		})

		const card = screen.getByTestId("edst-details")
		expect(card).toHaveAttribute("data-source", "documentReviewRequest")
		expect(card).toHaveAttribute("data-id", "review_123")
		expect(card).toHaveAttribute("data-collapse", "1")
	})

	it("auto-prepares a single-document IEN review and hides Continue while preparing", async () => {
		let resolvePrepare: (value: {
			bootstrappedCount: number
			initiatedCount: number
			totalDocuments: number
			allReady: boolean
		}) => void = () => {}
		prepareSigning.mockImplementation(
			() =>
				new Promise(resolve => {
					resolvePrepare = resolve
				})
		)

		renderPlotFields({
			reviewQueue: {
				reviewRequestId: "review_single",
				totalDocuments: 1,
				currentIndex: 1,
				completedCount: 0,
				hasMore: false,
			},
		})

		await waitFor(() => {
			expect(prepareSigning).toHaveBeenCalledWith({
				reviewRequestId: "review_single",
				scope: "all",
			})
		})
		expect(
			screen.queryByRole("button", { name: /continue to send links/i })
		).not.toBeInTheDocument()
		expect(screen.getByText(/Preparing the signing project/)).toBeInTheDocument()
		expect(onContinue).not.toHaveBeenCalled()

		resolvePrepare({
			bootstrappedCount: 0,
			initiatedCount: 1,
			totalDocuments: 1,
			allReady: true,
		})
	})

	it("auto-prepares a multi-document IEN review with scope all and hides Continue while preparing", async () => {
		let resolvePrepare: (value: {
			bootstrappedCount: number
			initiatedCount: number
			totalDocuments: number
			allReady: boolean
		}) => void = () => {}
		prepareSigning.mockImplementation(
			() =>
				new Promise(resolve => {
					resolvePrepare = resolve
				})
		)

		renderPlotFields({
			reviewQueue: {
				reviewRequestId: "review_multi",
				totalDocuments: 2,
				currentIndex: 1,
				completedCount: 0,
				hasMore: true,
			},
		})

		await waitFor(() => {
			expect(prepareSigning).toHaveBeenCalledTimes(1)
			expect(prepareSigning).toHaveBeenCalledWith({
				reviewRequestId: "review_multi",
				scope: "all",
			})
		})
		expect(
			screen.queryByRole("button", { name: /continue to send links/i })
		).not.toBeInTheDocument()
		expect(screen.getByText(/Preparing all 2 signing projects/)).toBeInTheDocument()
		expect(onContinue).not.toHaveBeenCalled()
		expect(initiateSigning).not.toHaveBeenCalled()

		resolvePrepare({
			bootstrappedCount: 0,
			initiatedCount: 2,
			totalDocuments: 2,
			allReady: true,
		})
	})
	it("continues when plotting is complete and the signing project is ready", async () => {
		const user = userEvent.setup()
		renderPlotFields({
			plotCompletedAt: "2026-09-01T00:00:00.000Z",
		})

		await user.click(screen.getByRole("button", { name: /continue to send links/i }))

		expect(onContinue).toHaveBeenCalled()
	})

	it("embeds field placement for a qsign project and does not open a window", () => {
		const open = vi.spyOn(window, "open").mockReturnValue(null)
		projectState.data = {
			...projectState.data,
			status: "draft",
			signingProvider: "qsign",
			signatories: [
				{
					id: "signer-1",
					name: "Elena Cruz",
					email: "elena@example.com",
					role: "principal",
					signedAt: null,
					order: 1,
				},
			],
		}
		renderPlotFields({ ienFromReview: false })

		expect(screen.getByTestId("qsign-field-placement")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /open signature plotter/i })).toBeNull()
		expect(handlePlotClick).not.toHaveBeenCalled()
		expect(open).not.toHaveBeenCalled()
		open.mockRestore()
	})

	it("keeps the pop-up plotter for a legacy doconchain project", async () => {
		const user = userEvent.setup()
		projectState.data = {
			...projectState.data,
			status: "draft",
			doconchainProjectUuid: "dc-1",
			signingProvider: "doconchain",
		}
		renderPlotFields({ ienFromReview: false })

		expect(screen.queryByTestId("qsign-field-placement")).toBeNull()
		await user.click(screen.getByRole("button", { name: /open signature plotter/i }))
		expect(handlePlotClick).toHaveBeenCalled()
	})
})
