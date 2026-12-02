import { useEffect } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { QsignMeetingPlotPage } from "./qsign-meeting-plot-page"

const mocks = vi.hoisted(() => ({
	flush: vi.fn(),
	complete: vi.fn(),
	leave: vi.fn(),
	error: vi.fn(),
	params: new URLSearchParams("documentFileId=file-1"),
}))
vi.mock("next/navigation", () => ({ useSearchParams: () => mocks.params }))
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: vi.fn() } }))
vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: { useSession: () => ({ data: { user: { id: "enp-1" } }, isPending: false }) },
}))
vi.mock("@/services/orpc/client", () => ({
	orpcClient: { qsignSigning: { completeFieldPlacement: mocks.complete } },
}))
vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useListMeetingDocumentSignersQuery: () => ({
		data: {
			signingProvider: "qsign",
			signers: [
				{
					userId: "client-1",
					displayName: "Client",
					email: "client@example.com",
					role: "principal",
				},
			],
		},
	}),
}))
vi.mock("@/features/qsign-signing/api/field-placement.hooks", () => ({
	fieldPlacementStatusKey: () => ["placement"],
	useFieldPlacementStatusQuery: () => ({
		data: { canPlace: true, actor: "enp", confirmationRequired: false },
	}),
	useConfirmSigningFieldsMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock("@/features/qsign-signing/lib/qsign-work-tab", () => ({
	returnToMeetingSession: mocks.leave,
}))
vi.mock("./qsign-field-placement", () => ({
	QsignFieldPlacement: ({
		onDone,
		doneLabel,
		onRegisterFlush,
	}: {
		onDone: () => void
		doneLabel: string
		onRegisterFlush: (flush: () => Promise<void>) => void
	}) => {
		useEffect(() => {
			onRegisterFlush(mocks.flush)
		}, [onRegisterFlush])
		return <button onClick={onDone}>{doneLabel}</button>
	},
}))

function mount() {
	return render(
		<QueryClientProvider client={new QueryClient()}>
			<QsignMeetingPlotPage meetingId="meeting-1" />
		</QueryClientProvider>
	)
}

describe("meeting plotting completion", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.params = new URLSearchParams("documentFileId=file-1")
		mocks.flush.mockResolvedValue(undefined)
		mocks.complete.mockResolvedValue({})
	})
	it("Return to session saves the draft without sending it", async () => {
		mount()
		await userEvent.click(screen.getByRole("button", { name: "Return to session" }))
		await waitFor(() => expect(mocks.leave).toHaveBeenCalledOnce())
		expect(mocks.flush).toHaveBeenCalledOnce()
		expect(mocks.complete).not.toHaveBeenCalled()
	})

	it("Complete plotting flushes pending fields and sends before leaving", async () => {
		mount()
		await userEvent.click(screen.getByRole("button", { name: "Complete plotting" }))
		await waitFor(() => expect(mocks.leave).toHaveBeenCalledOnce())
		expect(mocks.complete).toHaveBeenCalledWith({
			kind: "meeting",
			appointmentId: "meeting-1",
			documentFileObjectId: "file-1",
		})
		expect(mocks.flush.mock.invocationCallOrder[0]).toBeLessThan(
			mocks.complete.mock.invocationCallOrder[0]!
		)
		expect(mocks.complete.mock.invocationCallOrder[0]).toBeLessThan(
			mocks.leave.mock.invocationCallOrder[0]!
		)
	})

	it("stays in the plotter when the server refuses incomplete signatures", async () => {
		mocks.complete.mockRejectedValueOnce(new Error("Missing client signature"))
		mount()
		await userEvent.click(screen.getByRole("button", { name: "Complete plotting" }))
		await waitFor(() => expect(mocks.error).toHaveBeenCalled())
		expect(mocks.leave).not.toHaveBeenCalled()
	})

	it("pre-session Save and close keeps fields editable for later", async () => {
		mocks.params.set("returnTo", "appointment")
		mount()
		await userEvent.click(screen.getAllByRole("button", { name: "Save and close" }).at(-1)!)
		await waitFor(() => expect(mocks.leave).toHaveBeenCalledOnce())
		expect(mocks.complete).not.toHaveBeenCalled()
	})
})
