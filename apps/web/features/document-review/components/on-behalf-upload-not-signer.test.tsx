/// <reference types="@testing-library/jest-dom" />

import * as React from "react"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { UploadedDocument } from "./documents-upload-step"
import {
	OnBehalfUploadDocumentDetailsStep,
	type OnBehalfUploadDocumentDetailsStepHandle,
} from "./on-behalf-upload-document-details-step"
import { UploadDocumentDetailsCard } from "./upload-document-details-card"
import { createInitialNotarizationDocumentDetails } from "../lib/notarization-request-details"
import {
	createUploadDocumentDraft,
	setUploaderNotSigner,
	type UploaderIdentity,
} from "../lib/upload-document-draft"

vi.mock("../api/signer-account-search.hooks", () => ({
	useSearchSignerAccountsQuery: () => ({ data: [], isFetching: false }),
}))

const uploader: UploaderIdentity = {
	name: "Ana Cruz",
	firstName: "Ana",
	lastName: "Cruz",
	email: "ana@example.com",
}

const documents: UploadedDocument[] = [
	{ fileObjectId: "file_1", displayName: "SPA.pdf", sizeBytes: 1024, mimeType: "application/pdf" },
]

const NOT_SIGNER_TEXT = "I'm not a signer of this document"
// bac28b891: the card label uses a typographic apostrophe, and on-behalf uploads say "This client".
const CLIENT_NOT_SIGNER_TEXT = "I\u2019m not a signer of this document"
const ON_BEHALF_NOT_SIGNER_TEXT = "This client is not a signer of this document"

describe("\"I'm not a signer\" on uploads for a client", () => {
	it("is not shown when a secretary uploads for a client, and is never saved as set", () => {
		const ref = React.createRef<OnBehalfUploadDocumentDetailsStepHandle>()
		render(
			<OnBehalfUploadDocumentDetailsStep
				ref={ref}
				documents={documents}
				uploader={uploader}
				lockedMode="remote"
				hideUploaderNotSigner
			/>
		)
		expect(screen.queryByText(NOT_SIGNER_TEXT)).not.toBeInTheDocument()
		expect(
			screen.queryByRole("checkbox", { name: /not a signer of this document/ })
		).not.toBeInTheDocument()
		const [doc] = ref.current!.buildDocuments()
		expect(doc!.signingDetails.parties.some(party => party.requesterOnly)).toBe(false)
	})

	it("is still shown when an ENP uploads for a client (default)", () => {
		render(
			<OnBehalfUploadDocumentDetailsStep
				documents={documents}
				uploader={uploader}
				lockedMode="remote"
			/>
		)
		expect(screen.getByText(ON_BEHALF_NOT_SIGNER_TEXT)).toBeInTheDocument()
		expect(
			screen.getByRole("checkbox")
		).not.toBeChecked()
	})

	it("is still shown on the client's own upload", () => {
		const draft = createUploadDocumentDraft(uploader, null)
		render(
			<UploadDocumentDetailsCard
				index={0}
				documentName="Document 1"
				info={createInitialNotarizationDocumentDetails()}
				onInfoChange={() => {}}
				draft={draft}
				onDraftChange={() => {}}
				uploader={uploader}
				notarizationType="acknowledgment"
				errors={{}}
				showErrors={false}
				uploaderNameEditable
			/>
		)
		expect(screen.getByText(CLIENT_NOT_SIGNER_TEXT)).toBeInTheDocument()
		expect(
			screen.getByRole("checkbox")
		).not.toBeChecked()
	})

	it("hides the checkbox on the card when hideUploaderNotSigner is set", () => {
		const draft = setUploaderNotSigner(createUploadDocumentDraft(uploader, null), false)
		render(
			<UploadDocumentDetailsCard
				index={0}
				documentName="Document 1"
				info={createInitialNotarizationDocumentDetails()}
				onInfoChange={() => {}}
				draft={draft}
				onDraftChange={() => {}}
				uploader={uploader}
				notarizationType="acknowledgment"
				errors={{}}
				showErrors={false}
				hideUploaderNotSigner
			/>
		)
		expect(screen.queryByText(NOT_SIGNER_TEXT)).not.toBeInTheDocument()
	})
})
