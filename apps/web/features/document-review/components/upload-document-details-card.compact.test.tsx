/// <reference types="@testing-library/jest-dom" />

import * as React from "react"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createInitialNotarizationDocumentDetails } from "../lib/notarization-request-details"
import {
	changePartyType,
	createUploadDocumentDraft,
	type UploadDocumentDraft,
	type UploaderIdentity,
} from "../lib/upload-document-draft"
import { UploadDocumentDetailsCard } from "./upload-document-details-card"

vi.mock("../api/signer-account-search.hooks", () => ({
	useSearchSignerAccountsQuery: () => ({ data: [], isFetching: false }),
}))

const uploader: UploaderIdentity = {
	name: "clients Testing",
	firstName: "clients",
	lastName: "Testing",
	email: "clienttestaccount@yopmail.com",
}

function Harness({ mobileFlat = true }: { mobileFlat?: boolean }) {
	const [draft, setDraft] = React.useState<UploadDocumentDraft>(() => ({
		...changePartyType(createUploadDocumentDraft(uploader, null), "multiple"),
		mode: "remote",
	}))
	const [info, setInfo] = React.useState(createInitialNotarizationDocumentDetails())
	return (
		<UploadDocumentDetailsCard
			index={0}
			documentName="Document 1"
			info={info}
			onInfoChange={setInfo}
			draft={draft}
			onDraftChange={setDraft}
			uploader={uploader}
			notarizationType="acknowledgment"
			errors={{}}
			showErrors={false}
			uploaderNameEditable
			mobileFlat={mobileFlat}
		/>
	)
}

describe("UploadDocumentDetailsCard compact signers (mobile create transaction)", () => {
	const width = window.innerWidth
	beforeEach(() => {
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
	})
	afterEach(() => {
		Object.defineProperty(window, "innerWidth", { configurable: true, value: width })
	})

	it("puts the meeting mode on one row with the Hybrid note behind an info button", () => {
		render(<Harness />)
		const group = screen.getByRole("radiogroup", { name: "How will you meet the notary?" })
		expect(group).toHaveClass("grid-cols-3")
		expect(within(group).getByRole("radio", { name: "Online (REN)" })).toHaveAttribute(
			"aria-checked",
			"true"
		)
		expect(within(group).getByRole("radio", { name: "Hybrid" })).toBeInTheDocument()
		expect(
			screen.queryByText("Choose Hybrid if some signers join online and others in person.")
		).not.toBeInTheDocument()
		expect(
			screen.getByRole("button", { name: "About: How will you meet the notary?" })
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /^About Online/ })).not.toBeInTheDocument()
	})

	it("opens one signer at a time with summary lines and chips", () => {
		render(<Harness />)
		const you = screen.getByRole("button", { name: /You \(signer 1\)/ })
		const other = screen.getByRole("button", { name: /Signer 2/ })
		expect(you).toHaveAttribute("aria-expanded", "true")
		expect(you).toHaveTextContent("clients Testing · clienttestaccount@yopmail.com")
		expect(you).toHaveTextContent("Principal")
		expect(other).toHaveAttribute("aria-expanded", "false")
		expect(other).toHaveTextContent("Add email and name")
		expect(other).toHaveTextContent("Needs details")

		const yours = screen.getByRole("group", { name: "Your details" })
		expect(within(yours).getByText("Legal name")).toBeInTheDocument()
		expect(
			within(yours).queryByText(/Use your full legal name as it appears/)
		).not.toBeInTheDocument()
		expect(within(yours).getByPlaceholderText("Middle (optional)")).toBeInTheDocument()
		expect(within(yours).getByPlaceholderText("Suffix (optional)")).toBeInTheDocument()
		expect(yours).toHaveTextContent("Role: Principal (locked) · Signing for: Myself")
		expect(
			within(
				within(yours).getByRole("radiogroup", { name: "Have you already signed this document?" })
			).getByRole("radio", { name: "Yes, already signed (pre-signed)" })
		).toBeInTheDocument()

		fireEvent.click(other)
		expect(screen.getByRole("button", { name: /You \(signer 1\)/ })).toHaveAttribute(
			"aria-expanded",
			"false"
		)
		expect(screen.getByRole("button", { name: /You \(signer 1\)/ })).toHaveTextContent(
			"clients Testing · Principal"
		)
		expect(screen.getByRole("button", { name: /You \(signer 1\)/ })).not.toHaveTextContent(
			"Needs details"
		)
		const signer2 = screen.getByRole("button", { name: /Signer 2/ })
		expect(signer2).toHaveAttribute("aria-expanded", "true")
		expect(signer2).not.toHaveTextContent("Needs details")
		const theirs = screen.getByRole("group", { name: "Signer 2" })
		expect(within(theirs).getByLabelText("Middle (optional)")).toBeInTheDocument()
		expect(within(theirs).getByLabelText("Suffix (optional)")).toBeInTheDocument()
		expect(within(theirs).getByPlaceholderText("Search name or email…")).toBeInTheDocument()
		expect(within(theirs).queryByText(/signing invitation/)).not.toBeInTheDocument()
		expect(
			within(theirs).getByRole("button", { name: "About: What is this person's role?" })
		).toBeInTheDocument()
		expect(
			within(theirs).getByRole("radiogroup", { name: "What is this person's role?" })
		).toHaveClass("grid-cols-2")
	})

	it("keeps the desktop card layout when not compact", () => {
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 })
		render(<Harness />)
		expect(screen.queryByRole("button", { name: /You \(signer 1\)/ })).not.toBeInTheDocument()
		expect(screen.getByText("Full legal name")).toBeInTheDocument()
		expect(
			screen.getByText("Choose Hybrid if some signers join online and others in person.")
		).toBeInTheDocument()
	})
})
