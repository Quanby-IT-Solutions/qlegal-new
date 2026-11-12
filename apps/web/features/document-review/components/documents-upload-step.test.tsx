import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { DocumentsUploadStep } from "./documents-upload-step"

vi.mock("@/features/appointments/lib/upload-appointment-file", () => ({
	uploadDocumentReviewFile: vi.fn(),
	uploadOpenDocumentFile: vi.fn(),
}))

const MB = 1024 * 1024

describe("DocumentsUploadStep", () => {
	it("defaults to the 25MB included limit", () => {
		render(<DocumentsUploadStep uploaded={[]} onChange={() => {}} />)

		expect(screen.getByText(/25 MB total per request/i)).toBeInTheDocument()
	})

	it("shows the jurat upload notice when enabled", () => {
		render(<DocumentsUploadStep uploaded={[]} onChange={() => {}} showJuratUploadNotice />)

		expect(screen.getByRole("alert")).toHaveTextContent("Jurat Documents Must Be Unsigned")
		expect(screen.getByRole("alert")).toHaveTextContent(
			"A jurat requires you to sign the document in the presence of the Notary Public whether In Person (IEN) or Remote (REN) during the notarization session."
		)
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Previously signed documents apply to acknowledgement and affirmation or oath."
		)
	})

	it("offers 25MB and 50MB choices with the quote fee copy", () => {
		const onUploadLimitChange = vi.fn()
		render(
			<DocumentsUploadStep
				uploaded={[]}
				onChange={() => {}}
				uploadLimitMb={25}
				onUploadLimitChange={onUploadLimitChange}
				allowUploadLimitChoice
			/>
		)

		expect(screen.getByRole("radio", { name: /25 MB/i })).toHaveAttribute("aria-checked", "true")
		expect(screen.getByText(/Upgrade to 50 MB to add more files./i)).toBeInTheDocument()

		fireEvent.click(screen.getByRole("radio", { name: /50 MB/i }))
		expect(onUploadLimitChange).toHaveBeenCalledWith(50)
	})

	it("blocks switching back to 25MB when files exceed it", () => {
		const onUploadLimitChange = vi.fn()
		render(
			<DocumentsUploadStep
				uploaded={[
					{
						fileObjectId: "f1",
						displayName: "big.pdf",
						sizeBytes: 30 * MB,
						mimeType: "application/pdf",
					},
				]}
				onChange={() => {}}
				uploadLimitMb={50}
				onUploadLimitChange={onUploadLimitChange}
				allowUploadLimitChoice
			/>
		)

		fireEvent.click(screen.getByRole("radio", { name: /25 MB/i }))
		expect(onUploadLimitChange).not.toHaveBeenCalled()
	})

	it("at 25MB with the choice available, points to the 50MB option", () => {
		render(
			<DocumentsUploadStep
				uploaded={[
					{
						fileObjectId: "f1",
						displayName: "big.pdf",
						sizeBytes: 25 * MB,
						mimeType: "application/pdf",
					},
				]}
				onChange={() => {}}
				uploadLimitMb={25}
				onUploadLimitChange={() => {}}
				allowUploadLimitChoice
			/>
		)

		expect(screen.getByText(/Upload limit reached \(25 MB\)\. Choose 50 MB/i)).toBeInTheDocument()
	})

	it("guests stay on 25MB with a sign-up CTA and no limit choice", () => {
		render(
			<DocumentsUploadStep
				uploaded={[]}
				localUploaded={[
					{
						localId: "local-1",
						displayName: "full.pdf",
						sizeBytes: 25 * MB,
						mimeType: "application/pdf",
						file: new File([""], "full.pdf", { type: "application/pdf" }),
					},
				]}
				onChange={() => {}}
				onLocalChange={() => {}}
				onUploadLimitChange={() => {}}
				allowUploadLimitChoice
				guestMode
			/>
		)

		expect(screen.getByText(/Upload limit reached \(25 MB\)/i)).toBeInTheDocument()
		expect(
			screen.getByRole("link", { name: /sign up to choose a higher limit/i })
		).toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: /50 MB/i })).not.toBeInTheDocument()
	})
})
