import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BookNotarizationPageActions } from "./book-notarization-page-actions"

const nav = vi.hoisted(() => {
	let searchParams = new URLSearchParams()

	function setParams(init?: string | Record<string, string> | URLSearchParams) {
		searchParams = new URLSearchParams(init)
	}

	return {
		dialog: vi.fn(),
		setParams,
		getSearchParams: () => searchParams,
		/** Mirror App Router: `replace` updates the search params the next render reads. */
		replace: vi.fn((url: string) => {
			const qIndex = url.indexOf("?")
			searchParams = new URLSearchParams(qIndex >= 0 ? url.slice(qIndex + 1) : "")
		}),
	}
})

const router = { replace: nav.replace }

vi.mock("next/navigation", () => ({
	useRouter: () => router,
	usePathname: () => "/book-appointments",
	useSearchParams: () => nav.getSearchParams(),
}))

vi.mock("@/features/document-review/components/upload-document-dialog", () => ({
	UploadDocumentDialog: (props: { open: boolean; onOpenChange?: (open: boolean) => void }) => {
		nav.dialog(props)
		return props.open ? <div>Upload form open</div> : null
	},
}))

vi.mock("@/features/guided-tours/lib/upload-document-tour-bridge", () => ({
	registerUploadDocumentTourHandlers: () => () => {},
}))

/**
 * The page renders two upload dialogs: the one a lawyer's profile hands off to, and the one
 * "Book a Consultation" opens directly. Assert on the handoff by finding its call rather
 * than taking the last, or the second dialog silently becomes the thing under test.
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
		mode: "remote",
		upload: "1",
		...overrides,
	}
}

describe("ENP booking upload handoff", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		sessionStorage.clear()
		nav.setParams(handoffParams())
	})

	it("automatically opens notarization uploads for the chosen ENP and schedule", async () => {
		render(<BookNotarizationPageActions />)
		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(handoffDialogCall()).toMatchObject({
			open: true,
			lockedEnp: { id: "chosen-enp", displayName: "Atty. Maria Santos" },
			initialScheduledAtIso: "2030-10-08T03:00:00.000Z",
			lockNotarizationRen: true,
			lockConsultationRen: false,
		})
		const returnUrl = new URL(nav.replace.mock.calls[0]![0], "https://example.com")
		expect(returnUrl.searchParams.get("upload")).toBeNull()
		expect(returnUrl.searchParams.get("enpId")).toBe("chosen-enp")
		expect(returnUrl.searchParams.get("scheduledAt")).toBe("2030-10-08T03:00:00.000Z")
	})

	it("retains the existing consultation handoff", async () => {
		nav.setParams(handoffParams({ purpose: "consultation" }))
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

	it("is the tab's own verb, with the service already settled", async () => {
		// The dialog can ask which service this is — two cards in its Mode section — and that
		// is exactly what made the page confusing once a Consultations tab existed: the tab
		// asked, then the dialog asked again. The tab wins; the action follows it.
		nav.setParams()
		const user = userEvent.setup()
		render(<BookNotarizationPageActions purpose="consultation" />)

		expect(screen.queryByRole("button", { name: /upload a document/i })).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /book a consultation/i }))

		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(handoffDialogCall()).toMatchObject({ open: true, lockedPurpose: "consultation" })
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

	it("offers the professional directory on the consultations tab", () => {
		nav.setParams()
		render(<BookNotarizationPageActions purpose="consultation" />)

		expect(screen.getByRole("button", { name: /browse professionals/i })).toBeInTheDocument()
	})
})
