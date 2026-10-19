import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BookNotarizationPageActions } from "./book-notarization-page-actions"

const { replace, dialog, params } = vi.hoisted(() => ({
	replace: vi.fn(),
	dialog: vi.fn(),
	params: new URLSearchParams(),
}))

const router = { replace }

vi.mock("next/navigation", () => ({
	useRouter: () => router,
	usePathname: () => "/book-appointments",
	useSearchParams: () => params,
}))

vi.mock("@/features/document-review/components/upload-document-dialog", () => ({
	UploadDocumentDialog: (props: { open: boolean }) => {
		dialog(props)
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
	return dialog.mock.calls.map(call => call[0]).findLast(props => props.open === true)
}

describe("ENP booking upload handoff", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		sessionStorage.clear()
		for (const key of [...params.keys()]) params.delete(key)
		params.set("enpId", "chosen-enp")
		params.set("enpName", "Atty. Maria Santos")
		params.set("scheduledAt", "2030-10-08T03:00:00.000Z")
		params.set("purpose", "notarization")
		params.set("mode", "remote")
		params.set("upload", "1")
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
		const returnUrl = new URL(replace.mock.calls[0]![0], "https://example.com")
		expect(returnUrl.searchParams.get("upload")).toBeNull()
		expect(returnUrl.searchParams.get("enpId")).toBe("chosen-enp")
		expect(returnUrl.searchParams.get("scheduledAt")).toBe("2030-10-08T03:00:00.000Z")
	})

	it("retains the existing consultation handoff", async () => {
		params.set("purpose", "consultation")
		render(<BookNotarizationPageActions />)
		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(handoffDialogCall()).toMatchObject({
			lockConsultationRen: true,
			lockNotarizationRen: false,
		})
	})

	it("is the tab's own verb, with the service already settled", async () => {
		// The dialog can ask which service this is — two cards in its Mode section — and that
		// is exactly what made the page confusing once a Consultations tab existed: the tab
		// asked, then the dialog asked again. The tab wins; the action follows it.
		for (const key of [...params.keys()]) params.delete(key)
		const user = userEvent.setup()
		render(<BookNotarizationPageActions purpose="consultation" />)

		expect(screen.queryByRole("button", { name: /upload a document/i })).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /book a consultation/i }))

		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(handoffDialogCall()).toMatchObject({ open: true, lockedPurpose: "consultation" })
	})

	it("stays an upload under the notarization tab, with no lawyer directory in sight", () => {
		for (const key of [...params.keys()]) params.delete(key)
		render(<BookNotarizationPageActions />)

		expect(screen.getByRole("button", { name: /upload a document/i })).toBeInTheDocument()
		expect(handoffDialogCall() ?? dialog.mock.calls.at(-1)?.[0]).toMatchObject({
			lockedPurpose: "notarization",
		})
		// The directory lists lawyers taking consultations; offering it here sent someone
		// looking for a notary into the wrong list.
		expect(screen.queryByRole("button", { name: /find a lawyer/i })).not.toBeInTheDocument()
	})

	it("offers the lawyer directory on the consultations tab", () => {
		for (const key of [...params.keys()]) params.delete(key)
		render(<BookNotarizationPageActions purpose="consultation" />)

		expect(screen.getByRole("button", { name: /find a lawyer/i })).toBeInTheDocument()
	})
})
