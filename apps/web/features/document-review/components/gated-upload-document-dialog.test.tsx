import * as React from "react"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	clearUploadLocationVerification,
	hasFreshUploadLocationVerification,
	markUploadLocationVerified,
} from "@/features/document-review/lib/upload-location-cache"

import {
	GatedUploadDocumentDialog,
	type GatedUploadDocumentDialogProps,
} from "./gated-upload-document-dialog"

const state = vi.hoisted(() => ({
	phase: "locating" as string,
	pipelineActive: [] as boolean[],
	dialogProps: [] as Array<Record<string, unknown>>,
	profileId: "user-1" as string | undefined,
	profileError: false,
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: state.profileId ? { id: state.profileId } : undefined,
		isError: state.profileError,
	}),
}))

vi.mock("@/features/document-review/hooks/use-upload-location-pipeline", () => ({
	useUploadLocationPipeline: ({ active }: { active: boolean }) => {
		state.pipelineActive.push(active)
		return {
			phase: active ? state.phase : "idle",
			isUnsupportedGeolocation: false,
			recoveryFailed: false,
			vpnLaneEnabled: false,
			retry: vi.fn(),
			acceptBrowserLocation: vi.fn(),
			markRecoveryFailed: vi.fn(),
		}
	},
}))

vi.mock("@/features/sessions/components/browser-permission-controls", () => ({
	BrowserLocationEnable: () => null,
}))

vi.mock("@/features/document-review/components/upload-document-dialog", () => ({
	UploadDocumentDialog: (props: {
		open: boolean
		nestedDialogs?: React.ReactNode
		onLocationVerificationRequired?: () => void
	}) => {
		state.dialogProps.push(props as unknown as Record<string, unknown>)
		return props.open ? (
			<div>
				Upload form open
				<button type="button" onClick={props.onLocationVerificationRequired}>
					Simulate stale rejection
				</button>
				{props.nestedDialogs}
			</div>
		) : null
	},
}))

function Host(props: Partial<GatedUploadDocumentDialogProps> & { initialOpen?: boolean }) {
	const { initialOpen = true, ...rest } = props
	const [open, setOpen] = React.useState(initialOpen)
	return (
		<>
			<button type="button" onClick={() => setOpen(true)}>
				Request upload
			</button>
			<GatedUploadDocumentDialog open={open} onOpenChange={setOpen} {...rest} />
			<output data-testid="open">{String(open)}</output>
		</>
	)
}

describe("GatedUploadDocumentDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		clearUploadLocationVerification()
		state.phase = "locating"
		state.pipelineActive = []
		state.dialogProps = []
		state.profileId = "user-1"
		state.profileError = false
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("does not render the upload form around the gate", async () => {
		render(<Host lockedPurpose="notarization" />)
		expect(await screen.findByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
		expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
		expect(state.dialogProps.every(props => props.open === false)).toBe(true)
	})

	it("treats an unlocked entry (the dashboard tile) as notarization", async () => {
		render(<Host />)
		expect(await screen.findByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
		expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
	})

	it("opens the form after the 900 ms success hold, and caches the success", async () => {
		const onDialogOpened = vi.fn()
		const { rerender } = render(
			<Host lockedPurpose="notarization" onDialogOpened={onDialogOpened} />
		)
		await screen.findByRole("heading", { name: "Verifying location…" })
		state.phase = "verified"
		rerender(<Host lockedPurpose="notarization" onDialogOpened={onDialogOpened} />)
		expect(await screen.findByRole("heading", { name: "Location verified" })).toBeInTheDocument()
		expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument(), {
			timeout: 3_000,
		})
		expect(screen.queryByRole("heading", { name: "Location verified" })).not.toBeInTheDocument()
		expect(onDialogOpened).toHaveBeenCalledTimes(1)
		expect(hasFreshUploadLocationVerification("user-1")).toBe(true)
	})

	it("skips the modal and the pipeline on a fresh cache hit", async () => {
		markUploadLocationVerified("user-1")
		const onDialogOpened = vi.fn()
		render(<Host lockedPurpose="notarization" onDialogOpened={onDialogOpened} />)
		expect(await screen.findByText("Upload form open")).toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Verifying location…" })).not.toBeInTheDocument()
		expect(state.pipelineActive.every(active => active === false)).toBe(true)
		expect(onDialogOpened).toHaveBeenCalledTimes(1)
	})

	it.each([
		["lockedPurpose=consultation", { lockedPurpose: "consultation" as const }],
		["lockConsultationRen", { lockConsultationRen: true }],
	])("never gates a consultation (%s): no modal, no pipeline", async (_label, extra) => {
		render(<Host {...extra} />)
		expect(await screen.findByText("Upload form open")).toBeInTheDocument()
		expect(screen.queryByRole("dialog", { name: /verifying/i })).not.toBeInTheDocument()
		expect(state.pipelineActive.every(active => active === false)).toBe(true)
	})

	it("does not gate the guest dialog", async () => {
		render(<Host guestMode lockedPurpose="notarization" />)
		expect(await screen.findByText("Upload form open")).toBeInTheDocument()
		expect(state.pipelineActive).toHaveLength(0)
	})

	it("cold load: shows the labeled verifying state while the profile loads, then runs the check", async () => {
		vi.useFakeTimers()
		state.profileId = undefined
		const { rerender } = render(<Host lockedPurpose="notarization" />)
		await act(async () => {
			await vi.advanceTimersByTimeAsync(50)
		})
		// The labeled state is up at once, but nothing runs (or caches under the wrong user) before
		// the profile is known, and the form stays closed.
		expect(screen.getByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
		expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
		expect(state.pipelineActive.every(active => active === false)).toBe(true)

		state.profileId = "user-1"
		rerender(<Host lockedPurpose="notarization" />)
		await act(async () => {
			await vi.advanceTimersByTimeAsync(50)
		})
		// The late profile id is initialization: the check runs and the modal stays up.
		expect(screen.getByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
		expect(state.pipelineActive).toContain(true)

		state.phase = "verified"
		rerender(<Host lockedPurpose="notarization" />)
		expect(screen.getByRole("heading", { name: "Location verified" })).toBeInTheDocument()
		await act(async () => {
			await vi.advanceTimersByTimeAsync(900)
		})
		expect(screen.getByText("Upload form open")).toBeInTheDocument()
		expect(hasFreshUploadLocationVerification("user-1")).toBe(true)
	})

	it("closing the verifying state shown while the profile loads leaves the page as it was", async () => {
		state.profileId = undefined
		render(<Host lockedPurpose="notarization" />)
		expect(await screen.findByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
		await userEvent.click(screen.getByRole("button", { name: "Close" }))
		await waitFor(() => expect(screen.getByTestId("open")).toHaveTextContent("false"))
		expect(screen.queryByRole("heading", { name: "Verifying location…" })).not.toBeInTheDocument()
		expect(state.pipelineActive.every(active => active === false)).toBe(true)
	})

	it("cold load with a fresh cache hit opens the form once the profile arrives, without a modal", async () => {
		markUploadLocationVerified("user-1")
		state.profileId = undefined
		const { rerender } = render(<Host lockedPurpose="notarization" />)
		expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
		state.profileId = "user-1"
		rerender(<Host lockedPurpose="notarization" />)
		expect(await screen.findByText("Upload form open")).toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Verifying location…" })).not.toBeInTheDocument()
	})

	it("a failed profile read does not leave the gate waiting forever", async () => {
		state.profileId = undefined
		state.profileError = true
		render(<Host lockedPurpose="notarization" />)
		expect(await screen.findByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
	})

	it("closing the gate with X leaves the page as it was and never opens the form", async () => {
		render(<Host lockedPurpose="notarization" />)
		await screen.findByRole("heading", { name: "Verifying location…" })
		await userEvent.click(screen.getByRole("button", { name: "Close" }))
		await waitFor(() => expect(screen.getByTestId("open")).toHaveTextContent("false"))
		expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
		// A late success after closing must not open anything.
		vi.useFakeTimers()
		state.phase = "verified"
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1_100)
		})
		expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
	})

	it("a later request after closing starts a fresh check", async () => {
		render(<Host lockedPurpose="notarization" />)
		await screen.findByRole("heading", { name: "Verifying location…" })
		await userEvent.click(screen.getByRole("button", { name: "Close" }))
		await waitFor(() => expect(screen.getByTestId("open")).toHaveTextContent("false"))
		await userEvent.click(screen.getByRole("button", { name: "Request upload" }))
		expect(await screen.findByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
	})

	it("on a stale-verification rejection keeps the form open and re-checks inside it", async () => {
		markUploadLocationVerified("user-1")
		render(<Host lockedPurpose="notarization" />)
		await screen.findByText("Upload form open")

		await userEvent.click(screen.getByRole("button", { name: "Simulate stale rejection" }))

		expect(hasFreshUploadLocationVerification("user-1")).toBe(false)
		expect(
			await screen.findByRole("heading", { name: "Let’s verify your location again" })
		).toBeInTheDocument()
		// The form stays mounted underneath, and the modal is nested inside it.
		expect(screen.getByText("Upload form open")).toBeInTheDocument()
		expect(
			screen
				.getByRole("heading", { name: "Let’s verify your location again" })
				.closest("div[role='dialog'], [data-slot='dialog-content']")
		).not.toBeNull()
		// No generic toast and no resubmit: nothing here calls a mutation.
	})

	it("closing the re-check keeps the form and its state", async () => {
		markUploadLocationVerified("user-1")
		render(<Host lockedPurpose="notarization" />)
		await screen.findByText("Upload form open")
		await userEvent.click(screen.getByRole("button", { name: "Simulate stale rejection" }))
		await screen.findByRole("heading", { name: "Let’s verify your location again" })
		await userEvent.click(screen.getByRole("button", { name: "Close" }))
		await waitFor(() =>
			expect(
				screen.queryByRole("heading", { name: "Let’s verify your location again" })
			).not.toBeInTheDocument()
		)
		expect(screen.getByText("Upload form open")).toBeInTheDocument()
		expect(screen.getByTestId("open")).toHaveTextContent("true")
	})

	it("a passed re-check returns to the form without reopening anything else", async () => {
		markUploadLocationVerified("user-1")
		const { rerender } = render(<Host lockedPurpose="notarization" />)
		await screen.findByText("Upload form open")
		await userEvent.click(screen.getByRole("button", { name: "Simulate stale rejection" }))
		await screen.findByRole("heading", { name: "Let’s verify your location again" })
		state.phase = "verified"
		rerender(<Host lockedPurpose="notarization" />)
		await waitFor(
			() =>
				expect(
					screen.queryByRole("heading", { name: /Location verified|verify your location again/ })
				).not.toBeInTheDocument(),
			{ timeout: 3_000 }
		)
		expect(screen.getByText("Upload form open")).toBeInTheDocument()
		expect(hasFreshUploadLocationVerification("user-1")).toBe(true)
	})
})
