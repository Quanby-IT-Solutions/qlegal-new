import { render, screen, waitFor } from "@testing-library/react"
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
		expect(dialog).toHaveBeenLastCalledWith(
			expect.objectContaining({
				open: true,
				lockedEnp: { id: "chosen-enp", displayName: "Atty. Maria Santos" },
				initialScheduledAtIso: "2030-10-08T03:00:00.000Z",
				lockNotarizationRen: true,
				lockConsultationRen: false,
			})
		)
		const returnUrl = new URL(replace.mock.calls[0]![0], "https://example.com")
		expect(returnUrl.searchParams.get("upload")).toBeNull()
		expect(returnUrl.searchParams.get("enpId")).toBe("chosen-enp")
		expect(returnUrl.searchParams.get("scheduledAt")).toBe("2030-10-08T03:00:00.000Z")
	})

	it("retains the existing consultation handoff", async () => {
		params.set("purpose", "consultation")
		render(<BookNotarizationPageActions />)
		await waitFor(() => expect(screen.getByText("Upload form open")).toBeInTheDocument())
		expect(dialog).toHaveBeenLastCalledWith(
			expect.objectContaining({ lockConsultationRen: true, lockNotarizationRen: false })
		)
	})
})
