/// <reference types="@testing-library/jest-dom" />

import * as React from "react"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { createInitialNotarizationDocumentDetails } from "../lib/notarization-request-details"
import {
	createUploadDocumentDraft,
	uploadDraftToSigningDetails,
	validateUploadDocumentDraft,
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
	const [draft, setDraft] = React.useState<UploadDocumentDraft>(() => ({
		...createUploadDocumentDraft(uploader, null),
		mode: "in_person",
	}))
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
			})}
			showErrors={false}
			uploaderNameEditable
			clientMinimal
		/>
	)
}

const stepper = () => within(screen.getByRole("group", { name: "Number of signers" }))
const notSigner = () => screen.getByRole("checkbox", { name: "I am not a signer" })

function setCount(target: number) {
	for (let guard = 0; guard < 25; guard++) {
		const current = Number.parseInt(stepper().getByRole("status").textContent ?? "", 10) || 0
		if (current === target) return
		fireEvent.click(
			stepper().getByRole("button", { name: current < target ? "More signers" : "Fewer signers" })
		)
	}
	throw new Error("could not set the count")
}

describe("UploadDocumentDetailsCard (client upload, slim signers)", () => {
	it("starts with 'I am not a signer' unchecked and the uploader as Signer 1", () => {
		render(<Harness />)
		expect(notSigner()).not.toBeChecked()
		expect(
			screen.getByText("Count yourself and everyone else who signs this document.")
		).toBeInTheDocument()
		setCount(2)
		expect(screen.getByRole("group", { name: "Your details" })).toHaveTextContent("Signer 1 (you)")
		expect(screen.getByRole("group", { name: "Signer 2" })).toBeInTheDocument()
		expect(latestDraft!.uploaderNotSigner).toBeFalsy()
		expect(latestDraft!.signers[0]!.isUploader).toBe(true)
	})

	it("drops the uploader when checked and numbers the first remaining signer 'Signer 1'", () => {
		render(<Harness />)
		setCount(3)
		fireEvent.click(notSigner())
		expect(notSigner()).toBeChecked()
		expect(
			screen.getByText("Count everyone who signs this document. You are not counted.")
		).toBeInTheDocument()
		expect(screen.queryByRole("group", { name: "Your details" })).not.toBeInTheDocument()
		expect(screen.getByRole("group", { name: "Signer 1" })).toBeInTheDocument()
		expect(screen.getByRole("group", { name: "Signer 2" })).toBeInTheDocument()
		expect(screen.queryByRole("group", { name: "Signer 3" })).not.toBeInTheDocument()
		expect(stepper().getByRole("status")).toHaveTextContent("2")
		expect(latestDraft!.uploaderNotSigner).toBe(true)

		setCount(1)
		expect(screen.getByRole("group", { name: "Signer 1" })).toBeInTheDocument()
		expect(screen.queryByRole("group", { name: "Signer 2" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Remove signer 1" })).not.toBeInTheDocument()
	})

	it("saves the uploader as requester-only when checked and as a signer otherwise", () => {
		render(<Harness />)
		setCount(2)
		const signer = within(screen.getByRole("group", { name: "Signer 2" }))
		fireEvent.change(signer.getByLabelText("First name"), { target: { value: "Ben" } })
		fireEvent.change(signer.getByLabelText("Last name"), { target: { value: "Reyes" } })
		fireEvent.change(signer.getByLabelText("Email"), { target: { value: "ben@example.com" } })
		fireEvent.click(
			within(
				screen.getByRole("radiogroup", { name: "Have you already signed this document?" })
			).getByRole("radio", { name: "No, not yet (for signature)" })
		)
		const asSigner = uploadDraftToSigningDetails(latestDraft!, uploader, { clientMinimal: true })
		expect(asSigner.parties).toHaveLength(2)
		expect(asSigner.parties[0]).toMatchObject({ signingStatus: "to_sign" })
		expect(asSigner.parties[0]!.requesterOnly).toBeUndefined()

		fireEvent.click(notSigner())
		const requesterOnly = uploadDraftToSigningDetails(latestDraft!, uploader, {
			clientMinimal: true,
		})
		expect(requesterOnly.parties[0]).toMatchObject({ requesterOnly: true, signingStatus: null })
		expect(requesterOnly.parties[1]).toMatchObject({
			firstName: "Ben",
			role: "client",
			principalCapacity: "individual",
			signingStatus: "to_sign",
		})
	})

	it("shows only name and email per signer, with one document-level 'already signed?' choice", () => {
		render(<Harness />)
		setCount(3)
		const card = within(screen.getByLabelText("Document 1", { selector: "div" }))
		expect(card.queryByText(/Role:/)).not.toBeInTheDocument()
		expect(card.queryByText(/Principal \(locked\)/)).not.toBeInTheDocument()
		expect(card.queryByText("Who are you signing for?")).not.toBeInTheDocument()
		expect(card.queryByText("Who is this person signing for?")).not.toBeInTheDocument()
		expect(card.queryByText("What is this person's role?")).not.toBeInTheDocument()
		expect(card.queryByLabelText("Middle name (optional)")).not.toBeInTheDocument()
		expect(card.queryByLabelText("Suffix (optional)")).not.toBeInTheDocument()
		expect(card.queryByText("Has this person already signed the document?")).not.toBeInTheDocument()
		expect(
			card.getAllByRole("radiogroup", { name: "Have you already signed this document?" })
		).toHaveLength(1)
		for (const name of ["Your details", "Signer 2", "Signer 3"]) {
			const signer = within(card.getByRole("group", { name }))
			expect(signer.getByLabelText("Email")).toBeInTheDocument()
			expect(signer.getAllByLabelText(/name$/i).length).toBeGreaterThan(0)
		}
	})

	it("applies pre-signed, with its date and place, to every signer once", () => {
		render(<Harness />)
		setCount(2)
		fireEvent.click(
			within(
				screen.getByRole("radiogroup", { name: "Have you already signed this document?" })
			).getByRole("radio", { name: "Yes, already signed (pre-signed)" })
		)
		fireEvent.change(screen.getByLabelText("Date signed"), { target: { value: "2026-10-30" } })
		fireEvent.change(screen.getByLabelText("Place signed"), { target: { value: "Quezon City" } })
		expect(screen.getAllByLabelText("Date signed")).toHaveLength(1)
		expect(latestDraft!.signers.map(signer => signer.signingType)).toEqual([
			"pre_signed",
			"pre_signed",
		])
		expect(latestDraft!.signers.map(signer => signer.signedLocation)).toEqual([
			"Quezon City",
			"Quezon City",
		])
		// A signer added afterwards shares the same answer.
		setCount(3)
		expect(latestDraft!.signers[2]).toMatchObject({
			signingType: "pre_signed",
			signedAt: "2026-10-30",
			signedLocation: "Quezon City",
		})
		const errors = validateUploadDocumentDraft(latestDraft!, { signerCountWording: true })
		expect(
			Object.keys(errors).filter(key => /signingType|signedAt|signedLocation/.test(key))
		).toEqual([])
	})
})
