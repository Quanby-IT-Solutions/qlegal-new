import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { RmsUploadHandoff } from "./rms-upload-handoff"

const dialog = vi.hoisted(() => vi.fn())

vi.mock("@/features/document-review/components/upload-document-dialog", () => ({
	UploadDocumentDialog: (props: {
		open: boolean
		onOpenChange: (open: boolean) => void
		rmsHandoffToken?: string
		lockedPurpose?: string
	}) => {
		dialog(props)
		return props.open ? (
			<button type="button" onClick={() => props.onOpenChange(false)}>
				close dialog
			</button>
		) : null
	},
}))

describe("RmsUploadHandoff", () => {
	it("opens the upload dialog for notarization with the handoff token", () => {
		render(<RmsUploadHandoff token="qlh_abc" />)
		expect(dialog).toHaveBeenLastCalledWith(
			expect.objectContaining({
				open: true,
				rmsHandoffToken: "qlh_abc",
				lockedPurpose: "notarization",
			})
		)
		expect(screen.queryByText("Continue RMS document upload")).toBeNull()
	})

	it("offers a way back in after the dialog is closed, and reopens it", () => {
		render(<RmsUploadHandoff token="qlh_abc" />)
		fireEvent.click(screen.getByText("close dialog"))
		expect(dialog).toHaveBeenLastCalledWith(expect.objectContaining({ open: false }))
		fireEvent.click(screen.getByText("Continue RMS document upload"))
		expect(dialog).toHaveBeenLastCalledWith(
			expect.objectContaining({ open: true, rmsHandoffToken: "qlh_abc" })
		)
		expect(screen.queryByText("Continue RMS document upload")).toBeNull()
	})
})
