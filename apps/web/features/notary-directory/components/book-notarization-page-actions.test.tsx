import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	clearUploadLocationVerification,
	markUploadLocationVerified,
} from "@/features/document-review/lib/upload-location-cache"

import { BookNotarizationPageActions } from "./book-notarization-page-actions"

const nav = vi.hoisted(() => {
	let searchParams = new URLSearchParams()

	function setParams(init?: string | Record<string, string> | URLSearchParams) {
		searchParams = new URLSearchParams(init)
	}

	return {
		dialog: vi.fn(),
		/**
		 * Any page but /transactions mounts the upload dialog in place; /transactions hands off to
		 * /transactions/create instead (covered on its own below).
		 */
		pathname: "/book-notarization",
		push: vi.fn(),
		/** The signed-in profile id; `undefined` until the profile query resolves. */
		profile: { id: "user-1" as string | undefined },
		setParams,
		getSearchParams: () => searchParams,
		/** Mirror App Router: `replace` updates the search params the next render reads. */
		replace: vi.fn((url: string) => {
			const qIndex = url.indexOf("?")
			searchParams = new URLSearchParams(qIndex >= 0 ? url.slice(qIndex + 1) : "")
		}),
	}
})

const router = { replace: nav.replace, push: nav.push }

vi.mock("next/navigation", () => ({
	useRouter: () => router,
	usePathname: () => nav.pathname,
	useSearchParams: () => nav.getSearchParams(),
}))

vi.mock("@/features/document-review/components/upload-document-dialog", () => ({
	UploadDocumentDialog: (props: { open: boolean; onOpenChange?: (open: boolean) => void }) => {
		nav.dialog(props)
		return props.open ? <div>Upload form open</div> : null
	},
}))

// These tests are about the handoff, not the location check: a fresh cached success stands in for
// it (the gate itself is covered in gated-upload-document-dialog.test.tsx).
vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: nav.profile.id ? { id: nav.profile.id } : undefined }),
}))

vi.mock("@/features/document-review/hooks/use-upload-location-pipeline", () => ({
	useUploadLocationPipeline: () => ({
		phase: "idle",
		isUnsupportedGeolocation: false,
		recoveryFailed: false,
		vpnLaneEnabled: false,
		retry: vi.fn(),
		acceptBrowserLocation: vi.fn(),
		markRecoveryFailed: vi.fn(),
	}),
}))

vi.mock("@/features/guided-tours/lib/upload-document-tour-bridge", () => ({
	registerUploadDocumentTourHandlers: () => () => {},
}))

/**
 * The page can mount more than one upload dialog (header action plus per-view actions).
 * Assert on the handoff by finding its call rather than taking the last, or another
 * dialog silently becomes the thing under test.
 */
function handoffDialogCall() {
	return nav.dialog.mock.calls.map(call => call[0]).findLast(props => props.open === true)
}

function latestDialogProps() {
	return nav.dialog.mock.calls.at(-1)?.[0] as
		| { open: boolean; onOpenChange?: (open: boolean) => void }
		| undefined
}

function handoffParams(overrides?: Record<string, string>) {
	return {
		enpId: "chosen-enp",
		enpName: "Atty. Maria Santos",
		scheduledAt: "2030-10-08T03:00:00.000Z",
		purpose: "notarization",
		upload: "1",
		...overrides,
	}
}

describe("ENP booking upload handoff", () => {
	afterEach(() => {
		vi.useRealTimers()
	})

	beforeEach(() => {
		vi.clearAllMocks()
		sessionStorage.clear()
		clearUploadLocationVerification()
		markUploadLocationVerified("user-1")
		nav.profile.id = "user-1"
		nav.pathname = "/book-notarization"
		nav.setParams(handoffParams())
	})

	it("hands the deep link on /transactions to the create page instead of opening a dialog", async () => {
		nav.pathname = "/transactions"
		render(<BookNotarizationPageActions />)

		await waitFor(() => expect(nav.push).toHaveBeenCalledTimes(1))
		const url = new URL(nav.push.mock.calls[0]![0], "https://example.com")
		expect(url.pathname).toBe("/transactions/create")
		expect(url.searchParams.get("upload")).toBeNull()
		expect(url.searchParams.get("purpose")).toBe("notarization")
		expect(url.searchParams.get("enpId")).toBe("chosen-enp")
		expect(url.searchParams.get("scheduledAt")).toBe("2030-10-08T03:00:00.000Z")
		expect(nav.dialog).not.toHaveBeenCalled()
	})

	it("automatically opens notarization uploads for the chosen ENP and schedule", async () => {
		render(<BookNotarizationPageActions />)
		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(handoffDialogCall()).toMatchObject({
			open: true,
			lockedEnp: { id: "chosen-enp", displayName: "Atty. Maria Santos" },
			initialScheduledAtIso: "2030-10-08T03:00:00.000Z",
			lockNotarizationRen: false,
			lockConsultationRen: false,
		})
		const returnUrl = new URL(nav.replace.mock.calls[0]![0], "https://example.com")
		expect(returnUrl.searchParams.get("upload")).toBeNull()
		expect(returnUrl.searchParams.get("enpId")).toBe("chosen-enp")
		expect(returnUrl.searchParams.get("scheduledAt")).toBe("2030-10-08T03:00:00.000Z")
	})

	it("still locks REN when an older handoff URL includes mode=remote", async () => {
		nav.setParams(handoffParams({ mode: "remote" }))
		render(<BookNotarizationPageActions />)
		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(handoffDialogCall()).toMatchObject({
			lockNotarizationRen: true,
			lockConsultationRen: false,
		})
	})

	it("retains the existing consultation handoff", async () => {
		nav.setParams(handoffParams({ purpose: "consultation", mode: "remote" }))
		render(<BookNotarizationPageActions />)
		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(handoffDialogCall()).toMatchObject({
			lockConsultationRen: true,
			lockNotarizationRen: false,
		})
	})

	it("reopens after dismiss when Find a Notary continues again", async () => {
		const { rerender } = render(<BookNotarizationPageActions />)
		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())

		// Let the post-open `replace` (strips `upload`) flow into the next render.
		rerender(<BookNotarizationPageActions />)

		act(() => {
			latestDialogProps()?.onOpenChange?.(false)
		})
		await waitFor(() => expect(screen.queryByText("Upload form open")).not.toBeInTheDocument())

		// Second continue on the same mounted actions — no full page refresh.
		nav.setParams(
			handoffParams({
				scheduledAt: "2030-10-08T04:00:00.000Z",
			})
		)
		rerender(<BookNotarizationPageActions />)

		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(handoffDialogCall()).toMatchObject({
			open: true,
			initialScheduledAtIso: "2030-10-08T04:00:00.000Z",
		})
	})

	it("books a consultation through the directory, never the shared pool", async () => {
		// A consultation is always direct — booked with a chosen professional. The tab's verb
		// therefore opens the directory to pick one; the dialog only opens afterwards, via the
		// handoff with that professional locked. It must never open unlocked, because an
		// unassigned request would land in the shared pool no lawyer can browse.
		nav.setParams()
		const user = userEvent.setup()
		render(<BookNotarizationPageActions purpose="consultation" />)

		expect(screen.queryByRole("button", { name: /upload a document/i })).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /book a consultation/i }))

		expect(nav.replace).toHaveBeenCalledWith("/transactions?tab=find-lawyer", {
			scroll: false,
		})
		expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
	})

	it("stays an upload under the notarization tab, with no consultation directory in sight", () => {
		nav.setParams()
		render(<BookNotarizationPageActions />)

		expect(screen.getByRole("button", { name: /upload a document/i })).toBeInTheDocument()
		expect(handoffDialogCall() ?? nav.dialog.mock.calls.at(-1)?.[0]).toMatchObject({
			lockedPurpose: "notarization",
		})
		// The directory lists the professionals taking consultations; offering it here sent
		// someone looking for a notary into the wrong list.
		expect(screen.queryByRole("button", { name: /browse professionals/i })).not.toBeInTheDocument()
	})

	describe("location gate on the deep link", () => {
		it("keeps upload=1 and the notary params while the check runs, and dismiss cleans them", async () => {
			clearUploadLocationVerification()
			render(<BookNotarizationPageActions />)
			expect(
				await screen.findByRole("heading", { name: "Verifying location…" })
			).toBeInTheDocument()
			// The form is not open and the URL still carries the whole handoff.
			expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
			expect(nav.replace).not.toHaveBeenCalled()
			expect(nav.getSearchParams().get("upload")).toBe("1")

			await userEvent.click(screen.getByRole("button", { name: "Close" }))

			await waitFor(() => expect(nav.replace).toHaveBeenCalled())
			const url = new URL(nav.replace.mock.calls.at(-1)![0], "https://example.com")
			expect(url.searchParams.get("upload")).toBeNull()
			expect(url.searchParams.get("enpId")).toBeNull()
			expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
		})

		it("cold load: shows the verifying state while the profile loads, then runs the check and keeps the modal up", async () => {
			vi.useFakeTimers()
			clearUploadLocationVerification()
			nav.profile.id = undefined
			const { rerender } = render(<BookNotarizationPageActions />)
			await act(async () => {
				await vi.advanceTimersByTimeAsync(50)
			})
			// The deep link opened the request: the labeled state is up, the form is not, and the URL
			// still carries the whole handoff.
			expect(screen.getByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
			expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
			expect(nav.getSearchParams().get("upload")).toBe("1")

			nav.profile.id = "user-1"
			rerender(<BookNotarizationPageActions />)
			await act(async () => {
				await vi.advanceTimersByTimeAsync(50)
			})
			// The late profile id is initialization, not a user switch: the modal stays.
			expect(screen.getByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
			expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
			expect(nav.getSearchParams().get("upload")).toBe("1")
		})

		it("cold load with a cached success for the user opens the form once the profile arrives", async () => {
			nav.profile.id = undefined
			const { rerender } = render(<BookNotarizationPageActions />)
			expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
			nav.profile.id = "user-1"
			rerender(<BookNotarizationPageActions />)
			await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		})

		it("runs the location gate on the consultation handoff too", async () => {
			clearUploadLocationVerification()
			nav.setParams(handoffParams({ purpose: "consultation", mode: "remote" }))
			render(<BookNotarizationPageActions />)
			await waitFor(() =>
				expect(screen.getByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
			)
			expect(screen.queryByText("Upload form open")).not.toBeInTheDocument()
		})
	})
})
