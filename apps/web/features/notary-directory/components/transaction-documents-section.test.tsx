import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { AppointmentAttachment } from "@repo/contracts"

import { NOTARIZED_DOCUMENT_UNAVAILABLE_COPY } from "../lib/notarized-document-link"
import { TransactionDocumentsSection } from "./transaction-documents-section"

function attachment(name: string): AppointmentAttachment {
	return {
		id: name,
		fileObjectId: `obj-${name}`,
		mimeType: "application/pdf",
		linkedAt: "2026-11-10T00:44:00.000Z",
		documentName: name,
		documentType: "Lease Agreements",
		sizeBytes: 64_307,
	}
}

const originals = [
	attachment("AFFIDAVIT OF LOSS - JAELA.pdf"),
	attachment("SPECIAL POWER OF ATTORNEY.pdf"),
]

describe("TransactionDocumentsSection", () => {
	it("keeps the original upload rows when the booking is not a completed notarization", () => {
		render(
			<TransactionDocumentsSection
				attachments={originals}
				attachmentsLoading={false}
				attachmentsError={false}
				notarizedLink={{ kind: "originals" }}
			/>
		)

		expect(screen.getByText("AFFIDAVIT OF LOSS - JAELA.pdf")).toBeInTheDocument()
		expect(screen.getByText("SPECIAL POWER OF ATTORNEY.pdf")).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "View" })).toHaveLength(2)
		expect(
			screen.getByRole("button", { name: "Download AFFIDAVIT OF LOSS - JAELA.pdf" })
		).toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "View notarized document" })).not.toBeInTheDocument()
		expect(screen.getByRole("heading", { name: /Documents/ })).toHaveTextContent("· 2")
	})

	it("replaces every original row with one View notarized document link", () => {
		render(
			<TransactionDocumentsSection
				attachments={originals}
				attachmentsLoading={false}
				attachmentsError={false}
				notarizedLink={{ kind: "ready", href: "/notarized?appointmentId=apt-1" }}
			/>
		)

		const link = screen.getByRole("link", { name: "View notarized document" })
		expect(link).toHaveAttribute("href", "/notarized?appointmentId=apt-1")
		expect(screen.queryByText("AFFIDAVIT OF LOSS - JAELA.pdf")).not.toBeInTheDocument()
		expect(screen.queryByText("SPECIAL POWER OF ATTORNEY.pdf")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "View" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /Download/ })).not.toBeInTheDocument()
		expect(screen.getAllByRole("link", { name: "View notarized document" })).toHaveLength(1)
	})

	it("shows a neutral row with no link when the notarized document is not available", () => {
		render(
			<TransactionDocumentsSection
				attachments={originals}
				attachmentsLoading={false}
				attachmentsError={false}
				notarizedLink={{ kind: "unavailable" }}
			/>
		)

		expect(screen.getByText(NOTARIZED_DOCUMENT_UNAVAILABLE_COPY)).toBeInTheDocument()
		expect(screen.queryByRole("link")).not.toBeInTheDocument()
		expect(screen.queryByRole("button")).not.toBeInTheDocument()
		expect(screen.queryByText("AFFIDAVIT OF LOSS - JAELA.pdf")).not.toBeInTheDocument()
		expect(screen.queryByText(/document is ready/i)).not.toBeInTheDocument()
	})
})
