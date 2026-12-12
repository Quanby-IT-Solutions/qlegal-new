/// <reference types="@testing-library/jest-dom" />

import * as React from "react"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { createInitialNotarizationDocumentDetails } from "../lib/notarization-request-details"
import {
	createUploadDocumentDraft,
	uploadDraftToSigningDetails,
	validateUploadDocumentDraft,
	withClientUploadDefaults,
	type UploadDocumentDraft,
	type UploaderIdentity,
} from "../lib/upload-document-draft"
import { UploadDocumentDetailsCard } from "./upload-document-details-card"

vi.mock("../api/signer-account-search.hooks", () => ({
	useSearchSignerAccountsQuery: () => ({ data: [], isFetching: false }),
}))

const uploader: UploaderIdentity = {
	name: "Ana Cruz",
	firstName: "Ana",
	lastName: "Cruz",
	email: "ana@example.com",
}

let latestDraft: UploadDocumentDraft | null = null

function Harness() {
	// Same as the client upload form: every draft gets the client defaults.
	const [raw, setDraft] = React.useState<UploadDocumentDraft>(() =>
		createUploadDocumentDraft(uploader, null)
	)
	const draft = withClientUploadDefaults(raw)
	const [info, setInfo] = React.useState(createInitialNotarizationDocumentDetails())
	React.useEffect(() => {
		latestDraft = draft
	}, [draft])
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
			errors={validateUploadDocumentDraft(draft, {
				uploaderEmail: uploader.email,
				signerCountWording: true,
				signersByNotary: true,
			})}
			showErrors
			uploaderNameEditable
			clientMinimal
		/>
	)
}

const stepper = () => within(screen.getByRole("group", { name: "Number of signers" }))
const count = () => stepper().getByRole("status")
const notSigner = () => screen.getByRole("checkbox", { name: "I am not a signer" })
const more = () => fireEvent.click(stepper().getByRole("button", { name: "More signers" }))
const fewer = () => fireEvent.click(stepper().getByRole("button", { name: "Fewer signers" }))

describe("UploadDocumentDetailsCard (client upload, the notary collects the signers)", () => {
	it("starts with 'I am not a signer' unchecked and the number of signers at 1", () => {
		render(<Harness />)
		expect(notSigner()).not.toBeChecked()
		expect(count()).toHaveTextContent("1")
		expect(
			stepper().getByRole("button", { name: "Fewer signers" }) as HTMLButtonElement
		).toBeDisabled()
		expect(
			screen.getByText("Count yourself and everyone else who signs this document.")
		).toBeInTheDocument()
		expect(latestDraft!.uploaderNotSigner).toBeFalsy()
	})

	it("adds and removes signers with + and - without asking for their details", () => {
		render(<Harness />)
		more()
		more()
		expect(count()).toHaveTextContent("3")
		fewer()
		expect(count()).toHaveTextContent("2")
		expect(screen.queryByLabelText("Email")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("First name")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Last name")).not.toBeInTheDocument()
		expect(screen.queryByRole("group", { name: "Your details" })).not.toBeInTheDocument()
		expect(screen.queryByRole("group", { name: /^Signer \d/ })).not.toBeInTheDocument()
	})

	it("keeps the count at least 1 when 'I am not a signer' is checked", () => {
		render(<Harness />)
		fireEvent.click(notSigner())
		expect(notSigner()).toBeChecked()
		expect(count()).toHaveTextContent("1")
		expect(
			screen.getByText("Count everyone who signs this document. You are not counted.")
		).toBeInTheDocument()
		expect(latestDraft!.uploaderNotSigner).toBe(true)
		fireEvent.click(notSigner())
		expect(count()).toHaveTextContent("1")
		expect(latestDraft!.uploaderNotSigner).toBe(false)
	})

	it("asks nothing else: no role, 'signing for', 'already signed?' or Hybrid, and no errors", () => {
		render(<Harness />)
		more()
		const card = within(screen.getByLabelText("Document 1", { selector: "div" }))
		expect(card.queryByText(/Role:/)).not.toBeInTheDocument()
		expect(card.queryByText("Who are you signing for?")).not.toBeInTheDocument()
		expect(
			card.queryByRole("radiogroup", { name: "Have you already signed this document?" })
		).not.toBeInTheDocument()
		expect(card.queryByRole("radio", { name: /Hybrid/ })).not.toBeInTheDocument()
		expect(card.getByRole("radio", { name: /Online \(REN\)/ })).toBeChecked()
		expect(card.queryByRole("alert")).not.toBeInTheDocument()
		expect(
			validateUploadDocumentDraft(latestDraft!, {
				signerCountWording: true,
				signersByNotary: true,
			})
		).toEqual({})
	})

	it("submits only the uploader and the number of signers", () => {
		render(<Harness />)
		more()
		more()
		const asSigner = uploadDraftToSigningDetails(latestDraft!, uploader, {
			clientMinimal: true,
			signersByNotary: true,
		})
		expect(asSigner.parties).toHaveLength(1)
		expect(asSigner).toMatchObject({ clientPartyCount: 3, signersPendingNotary: true })
		expect(asSigner.parties[0]!.requesterOnly).toBeUndefined()

		fireEvent.click(notSigner())
		const requesterOnly = uploadDraftToSigningDetails(latestDraft!, uploader, {
			clientMinimal: true,
			signersByNotary: true,
		})
		expect(requesterOnly.parties).toHaveLength(1)
		expect(requesterOnly.parties[0]).toMatchObject({ requesterOnly: true, signingStatus: null })
		expect(requesterOnly.clientPartyCount).toBe(3)
	})
})
