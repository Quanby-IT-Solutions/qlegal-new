import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { DocumentsUploadStep } from "./documents-upload-step"

vi.mock("@/features/appointments/lib/upload-appointment-file", () => ({
	uploadDocumentReviewFile: vi.fn(),
	uploadOpenDocumentFile: vi.fn(),
}))

vi.mock("./upload-limit-upgrade-dialog", () => ({
	UploadLimitUpgradeDialog: () => null,
}))

describe("DocumentsUploadStep", () => {
	it("shows the current aggregate limit (15MB free tier)", () => {
		render(
			<DocumentsUploadStep
				uploaded={[]}
				onChange={() => {}}
				uploadLimitMb={15}
				allowUploadLimitUpgrade
			/>
		)

		expect(screen.getByText(/15MB total per request/i)).toBeInTheDocument()
		expect(screen.getByText(/0 B \/ 15(\.0)? MB|0 B \/ 15 MB/i)).toBeTruthy()
	})

	it("offers upgrade when limit is below 50MB", () => {
		render(
			<DocumentsUploadStep
				uploaded={[]}
				onChange={() => {}}
				uploadLimitMb={15}
				allowUploadLimitUpgrade
			/>
		)

		expect(screen.getByRole("button", { name: /increase limit/i })).toBeInTheDocument()
	})

	it("blocks at 15MB without entitlement (at-limit copy + upgrade CTA)", () => {
		render(
			<DocumentsUploadStep
				uploaded={[
					{
						fileObjectId: "f1",
						displayName: "big.pdf",
						sizeBytes: 15 * 1024 * 1024,
						mimeType: "application/pdf",
					},
				]}
				onChange={() => {}}
				uploadLimitMb={15}
				allowUploadLimitUpgrade
			/>
		)

		expect(screen.getByText(/Upload limit reached \(15MB\)/i)).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /upgrade limit/i })).toBeInTheDocument()
	})

	it("after paid 25MB entitlement, shows room up to 25MB (not at limit for 15MB used)", () => {
		render(
			<DocumentsUploadStep
				uploaded={[
					{
						fileObjectId: "f1",
						displayName: "big.pdf",
						sizeBytes: 15 * 1024 * 1024,
						mimeType: "application/pdf",
					},
				]}
				onChange={() => {}}
				uploadLimitMb={25}
				allowUploadLimitUpgrade
			/>
		)

		expect(screen.getByText(/25MB total per request/i)).toBeInTheDocument()
		expect(screen.getByText(/15\.0 MB \/ 25\.0 MB/i)).toBeInTheDocument()
		expect(screen.queryByText(/Upload limit reached \(15MB\)/i)).not.toBeInTheDocument()
		expect(screen.queryByText(/Upload limit reached \(25MB\)/i)).not.toBeInTheDocument()
	})

	it("guests stay on 15MB with sign-up CTA and no pay upgrade button", () => {
		render(
			<DocumentsUploadStep
				uploaded={[]}
				localUploaded={[
					{
						localId: "local-1",
						displayName: "full.pdf",
						sizeBytes: 15 * 1024 * 1024,
						mimeType: "application/pdf",
						file: new File([""], "full.pdf", { type: "application/pdf" }),
					},
				]}
				onChange={() => {}}
				onLocalChange={() => {}}
				guestMode
				uploadLimitMb={15}
			/>
		)

		expect(screen.getByText(/Upload limit reached \(15MB\)/i)).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /sign up to upgrade/i })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /increase limit/i })).not.toBeInTheDocument()
	})
})
