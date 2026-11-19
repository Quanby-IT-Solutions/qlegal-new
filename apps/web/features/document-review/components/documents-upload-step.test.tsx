import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ensureMeetingDocumentPdf } from "@/features/appointments/lib/convert-file-to-pdf"
import { uploadDocumentReviewFile } from "@/features/appointments/lib/upload-appointment-file"
import {
	ENP_CANNOT_NOTARIZE_SERVER_MESSAGE,
	NOTARIZATION_WITHDRAWN_MESSAGE,
} from "@/features/consultation/lib/notarization-availability"

import { DocumentsUploadStep } from "./documents-upload-step"

vi.mock("sonner", () => ({
	toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() },
}))

vi.mock("@/features/appointments/lib/upload-appointment-file", () => ({
	uploadDocumentReviewFile: vi.fn(),
	uploadOpenDocumentFile: vi.fn(),
}))

vi.mock("@/features/appointments/lib/convert-file-to-pdf", async importOriginal => ({
	...(await importOriginal<typeof import("@/features/appointments/lib/convert-file-to-pdf")>()),
	ensureMeetingDocumentPdf: vi.fn(),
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

describe("DocumentsUploadStep notary upload (T-007 §9)", () => {
	const pdf = new File(["%PDF-1.4"], "deed.pdf", { type: "application/pdf" })

	beforeEach(() => {
		vi.mocked(toast.error).mockReset()
		vi.mocked(toast.success).mockReset()
		vi.mocked(uploadDocumentReviewFile).mockReset()
		vi.mocked(ensureMeetingDocumentPdf).mockReset()
		vi.mocked(ensureMeetingDocumentPdf).mockResolvedValue(pdf)
	})

	function chooseFile(container: HTMLElement) {
		const input = container.querySelector<HTMLInputElement>('input[type="file"]')
		if (!input) throw new Error("file input not found")
		fireEvent.change(input, { target: { files: [pdf] } })
	}

	it("sends the request purpose with the notary upload", async () => {
		vi.mocked(uploadDocumentReviewFile).mockResolvedValue({ fileObjectId: "fo-1" } as never)
		const onChange = vi.fn()
		const { container } = render(
			<DocumentsUploadStep
				uploaded={[]}
				onChange={onChange}
				notaryId="enp-1"
				notaryUploadPurpose="notarization"
			/>
		)

		chooseFile(container)

		await waitFor(() => expect(onChange).toHaveBeenCalled())
		expect(uploadDocumentReviewFile).toHaveBeenCalledWith({
			file: pdf,
			notaryId: "enp-1",
			purpose: "notarization",
		})
		expect(toast.error).not.toHaveBeenCalled()
	})

	it("shows the §9 message when the server refuses a non-approved ENP", async () => {
		vi.mocked(uploadDocumentReviewFile).mockRejectedValue(
			new Error(ENP_CANNOT_NOTARIZE_SERVER_MESSAGE)
		)
		const onChange = vi.fn()
		const { container } = render(
			<DocumentsUploadStep
				uploaded={[]}
				onChange={onChange}
				notaryId="enp-1"
				notaryUploadPurpose="notarization"
			/>
		)

		chooseFile(container)

		await waitFor(() => expect(toast.error).toHaveBeenCalledWith(NOTARIZATION_WITHDRAWN_MESSAGE))
		expect(onChange).not.toHaveBeenCalled()
	})

	it("passes other upload errors through unchanged", async () => {
		vi.mocked(uploadDocumentReviewFile).mockRejectedValue(new Error("Network down"))
		const { container } = render(
			<DocumentsUploadStep
				uploaded={[]}
				onChange={() => {}}
				notaryId="enp-1"
				notaryUploadPurpose="consultation"
			/>
		)

		chooseFile(container)

		await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Network down"))
		expect(uploadDocumentReviewFile).toHaveBeenCalledWith(
			expect.objectContaining({ purpose: "consultation" })
		)
	})
})
