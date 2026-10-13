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

	it("opens a consultation from the page itself, with no lawyer chosen yet", async () => {
		// The dialog could always do this — Consultation is one of the two cards in its Mode
		// section — but the only way in was a lawyer's profile. A client who wants advice
		// rather than a notarization had no way to say so from here.
		for (const key of [...params.keys()]) params.delete(key)
		const user = userEvent.setup()
		render(<BookNotarizationPageActions />)

		await user.click(screen.getByRole("button", { name: /book a consultation/i }))

		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(handoffDialogCall()).toMatchObject({
			open: true,
			lockConsultationRen: true,
			lockedEnp: null,
		})
	})
})
