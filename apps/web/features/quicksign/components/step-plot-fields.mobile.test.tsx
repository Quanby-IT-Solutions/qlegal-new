import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { StepPlotFields } from "./step-plot-fields"

/** Mobile (< md) /ien-session: Done lives in the fixed footer as Finish session, never in the body. */

const env = vi.hoisted(() => ({
	mobile: true,
	allLinksSent: true,
	notarizationComplete: false,
	published: false,
	publish: vi.fn(async () => ({ ended: true })),
}))

vi.mock("@/core/hooks/use-mobile", () => ({ useIsMobile: () => env.mobile }))

vi.mock("sonner", () => ({
	toast: Object.assign(vi.fn(), {
		error: vi.fn(),
		success: vi.fn(),
		info: vi.fn(),
		warning: vi.fn(),
	}),
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		documentReviewRequest: { key: () => ["documentReviewRequest"] },
		quicksign: { key: () => ["quicksign"], get: { key: () => ["quicksign", "get"] } },
	},
	orpcClient: {},
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	usePublishIenToNotarialBookMutation: () => ({ mutateAsync: env.publish, isPending: false }),
}))

vi.mock("../api/use-quicksign-plotting", () => ({
	useQuicksignPlotting: () => ({
		handleConfirmPlotDone: vi.fn(),
		handlePlotClick: vi.fn(),
		isConfirmingPlot: false,
		isPlottingPending: false,
		plotConfirmOpen: false,
		setPlotConfirmOpen: vi.fn(),
	}),
}))

vi.mock("@/features/qsign-signing/components/qsign-field-placement", () => ({
	QsignFieldPlacement: () => null,
}))

vi.mock("../api/quicksign.hooks", () => ({
	useInitiateQuicksignSigningMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
	useQuicksignProjectQuery: () => ({
		data: {
			id: "qs-1",
			status: "pending_signatures",
			doconchainProjectUuid: null,
			signingProvider: "qsign",
			signatories: [],
		},
		isSuccess: true,
	}),
	useQuicksignProjectsQuery: () => ({ data: [], isSuccess: true }),
}))

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useDocumentReviewRequestQuery: () => ({ data: null, isSuccess: true }),
	usePrepareReviewQuicksignSigningMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))

vi.mock("@/features/appointments/components/meeting/dialogs/plot-confirm-dialog", () => ({
	PlotConfirmDialog: () => null,
}))

vi.mock("@/features/edst/api/edst.hooks", () => ({
	useEdstDocumentsQuery: () => ({ data: { editable: true, documents: [] } }),
}))

vi.mock("@/features/edst/components/edst-details-card", () => ({ EdstDetailsCard: () => null }))

vi.mock("./ien-review-documents-panel", async () => {
	const React = await import("react")
	return {
		IenReviewDocumentsPanel: (props: {
			onAllLinksSentChange?: (sent: boolean) => void
			onAppointmentIdsChange?: (ids: string[]) => void
			onNotarizationCompleteChange?: (complete: boolean) => void
			onNotarialBookPublishedChange?: (published: boolean) => void
		}) => {
			React.useEffect(() => {
				props.onAllLinksSentChange?.(env.allLinksSent)
				props.onAppointmentIdsChange?.(["appt-1"])
				props.onNotarizationCompleteChange?.(env.notarizationComplete)
				props.onNotarialBookPublishedChange?.(env.published)
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, [])
			return <div>Ien review documents</div>
		},
	}
})

const REVIEW_QUEUE = {
	reviewRequestId: "review_123",
	totalDocuments: 1,
	currentIndex: 1,
	completedCount: 0,
	hasMore: false,
}

function renderStep() {
	const queryClient = new QueryClient({
		defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
	})
	return render(
		<QueryClientProvider client={queryClient}>
			<StepPlotFields
				projectId="qs-1"
				projectRef="QS-1"
				documentTitle="OT beacon.pdf"
				signerEmail="client@example.com"
				ienFromReview
				reviewQueue={REVIEW_QUEUE}
				plotCompletedAt="2026-12-06T04:00:00Z"
				isLoading={false}
				error={null}
				onContinue={vi.fn()}
				onStartAnother={() => {}}
			/>
		</QueryClientProvider>
	)
}

beforeEach(() => {
	env.mobile = true
	env.allLinksSent = true
	env.notarizationComplete = false
	env.published = false
})

afterEach(() => {
	cleanup()
	vi.clearAllMocks()
})

describe("StepPlotFields mobile Finish session", () => {
	it("never shows Done in the page body, even after links are sent", async () => {
		renderStep()

		await screen.findByText("Ien review documents")
		expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Finish session" })).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-mobile-footer")).not.toBeInTheDocument()
	})

	it("shows one Finish session in the fixed footer once the session can publish", async () => {
		env.notarizationComplete = true
		const user = userEvent.setup()
		renderStep()

		const footer = await screen.findByTestId("ien-mobile-footer")
		expect(footer).toHaveAttribute("data-placement", "fixed")
		expect(within(footer).getByText("Adds the entries to your notarial book")).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Finish session" })).toHaveLength(1)
		expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument()

		await user.click(within(footer).getByRole("button", { name: "Finish session" }))
		await waitFor(() => expect(env.publish).toHaveBeenCalledWith({ id: "appt-1" }))
	})

	it("drops Finish session once the notarial book is updated", async () => {
		env.notarizationComplete = true
		env.published = true
		renderStep()

		// The completed status card lives in the documents panel on phones; no page pill.
		await waitFor(() =>
			expect(screen.queryByText("Completed · synced to notarial book")).not.toBeInTheDocument()
		)
		expect(screen.queryByRole("button", { name: "Finish session" })).not.toBeInTheDocument()
	})

	it("desktop keeps the page-end Done", async () => {
		env.mobile = false
		renderStep()

		expect(await screen.findByRole("button", { name: "Done" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Finish session" })).not.toBeInTheDocument()
	})
})
