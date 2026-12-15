/// <reference types="@testing-library/jest-dom" />

import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { QuoteSignerDraft } from "../lib/quote-signer-drafts"
import { QuoteSignersEditor } from "./quote-signers-editor"

const client: QuoteSignerDraft = {
	key: "p0",
	sourcePartyIndex: 0,
	isUploader: true,
	requesterOnly: false,
	name: "chanosfdsa montesor",
	email: "chanomontesor@gmail.com",
	role: "client",
	signingStatus: "to_sign",
	signedAt: null,
	signedLocation: null,
}

function renderEditor(uploadedOnBehalf?: boolean) {
	render(
		<QuoteSignersEditor
			fileObjectId="file_1"
			signers={[client]}
			onChange={() => {}}
			clientSignerCount={1}
			editable
			maxSigners={10}
			{...(uploadedOnBehalf === undefined ? {} : { uploadedOnBehalf })}
		/>
	)
}

describe("QuoteSignersEditor uploader badge", () => {
	it("labels the client 'Client' and says it was uploaded for them when uploaded on their behalf", () => {
		renderEditor(true)
		expect(screen.getByText("Client")).toBeInTheDocument()
		expect(screen.queryByText("Uploader")).not.toBeInTheDocument()
		expect(screen.getByText(/^Uploaded for the client\./)).toBeInTheDocument()
		expect(screen.queryByText(/From the client's upload/)).not.toBeInTheDocument()
	})

	it("keeps 'Uploader' and 'From the client's upload' for a normal client upload", () => {
		renderEditor()
		expect(screen.getByText("Uploader")).toBeInTheDocument()
		expect(screen.queryByText("Client")).not.toBeInTheDocument()
		expect(screen.getByText(/^From the client's upload\./)).toBeInTheDocument()
	})
})
