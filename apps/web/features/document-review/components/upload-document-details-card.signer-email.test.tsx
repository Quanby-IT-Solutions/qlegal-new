/// <reference types="@testing-library/jest-dom" />

import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { createInitialNotarizationDocumentDetails } from "../lib/notarization-request-details"
import {
	changePartyType,
	createUploadDocumentDraft,
	type UploadDocumentDraft,
	type UploaderIdentity,
} from "../lib/upload-document-draft"
import { UploadDocumentDetailsCard } from "./upload-document-details-card"

const mocks = vi.hoisted(() => ({
	useSearchSignerAccountsQuery: vi.fn(),
}))

vi.mock("../api/signer-account-search.hooks", () => ({
	useSearchSignerAccountsQuery: mocks.useSearchSignerAccountsQuery,
}))

const ACCOUNTS: Record<string, unknown[]> = {
	ben: [
		{
			email: "ben@example.com",
			firstName: "Ben",
			middleName: "Santos",
			lastName: "Reyes",
			suffix: "Jr.",
		},
	],
	car: [{ email: "carla@example.com", firstName: "Carla", lastName: "Diaz" }],
}

const uploader: UploaderIdentity = {
	name: "Ana Cruz",
	firstName: "Ana",
	lastName: "Cruz",
	email: "ana@example.com",
}

let latestDraft: UploadDocumentDraft | null = null

function Harness({ entry }: { entry: "client" | "enp" }) {
	const [draft, setDraft] = React.useState<UploadDocumentDraft>(() => ({
		...changePartyType(createUploadDocumentDraft(uploader, null), "multiple"),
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
			errors={{}}
			showErrors={false}
			{...(entry === "client" ? { uploaderNameEditable: true } : { accountEmailSearch: true })}
		/>
	)
}

const field = (container: HTMLElement, signer: number, name: string) =>
	container.querySelector<HTMLInputElement>(`#upload-doc-0-signer-${signer}-${name}`)!

function precedes(a: Element, b: Element) {
	return Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
}

describe.each(["client", "enp"] as const)(
	"UploadDocumentDetailsCard signer email (%s upload)",
	entry => {
		beforeEach(() => {
			latestDraft = null
			mocks.useSearchSignerAccountsQuery.mockReset()
			mocks.useSearchSignerAccountsQuery.mockImplementation((query: string) => ({
				data: { accounts: ACCOUNTS[query.slice(0, 3).toLowerCase()] ?? [] },
				isFetching: false,
				isError: false,
			}))
		})

		it("puts Email above the name fields on every signer card", async () => {
			const user = userEvent.setup()
			const { container } = render(<Harness entry={entry} />)
			await user.click(screen.getByRole("button", { name: /Add another signer/i }))

			for (const signer of [1, 2]) {
				expect(
					precedes(field(container, signer, "email"), field(container, signer, "first-name"))
				).toBe(true)
			}
			const uploaderEmail = field(container, 0, "email")
			expect(uploaderEmail).toHaveValue("ana@example.com")
			expect(uploaderEmail).toHaveAttribute("readonly")
			const uploaderName =
				entry === "client" ? field(container, 0, "first-name") : field(container, 0, "name")
			expect(precedes(uploaderEmail, uploaderName)).toBe(true)
		})

		it("fills and locks all name parts from a picked account, and Change signer clears them", async () => {
			const user = userEvent.setup()
			const { container } = render(<Harness entry={entry} />)

			await user.type(field(container, 1, "email"), "ben")
			await user.click(await screen.findByRole("option", { name: /Ben Santos Reyes Jr\./i }))

			expect(field(container, 1, "email")).toHaveValue("ben@example.com")
			expect(field(container, 1, "email")).toHaveAttribute("readonly")
			expect(field(container, 1, "first-name")).toHaveValue("Ben")
			expect(field(container, 1, "middle-name")).toHaveValue("Santos")
			expect(field(container, 1, "last-name")).toHaveValue("Reyes")
			expect(field(container, 1, "suffix")).toHaveValue("Jr.")
			for (const name of ["first-name", "middle-name", "last-name", "suffix"]) {
				expect(field(container, 1, name)).toHaveAttribute("readonly")
			}

			await user.click(screen.getByRole("button", { name: "Change signer" }))

			expect(field(container, 1, "email")).toHaveValue("")
			for (const name of ["first-name", "middle-name", "last-name", "suffix"]) {
				expect(field(container, 1, name)).toHaveValue("")
				expect(field(container, 1, name)).not.toHaveAttribute("readonly")
			}
			expect(latestDraft?.signers[1]?.accountStatus).toBeNull()
		})

		it("leaves middle name and suffix empty when the account has none", async () => {
			const user = userEvent.setup()
			const { container } = render(<Harness entry={entry} />)

			await user.type(field(container, 1, "email"), "car")
			await user.click(await screen.findByRole("option", { name: /Carla Diaz/i }))

			expect(field(container, 1, "first-name")).toHaveValue("Carla")
			expect(field(container, 1, "middle-name")).toHaveValue("")
			expect(field(container, 1, "last-name")).toHaveValue("Diaz")
			expect(field(container, 1, "suffix")).toHaveValue("")
		})

		it("adds a new signer with manual names and a pending-invite badge when no account matches", async () => {
			const user = userEvent.setup()
			const { container } = render(<Harness entry={entry} />)

			await user.type(field(container, 1, "email"), "new@person.co")
			await user.click(
				await screen.findByRole("button", { name: "No account found, add as new signer" })
			)

			expect(screen.getByText("New — will be invited")).toBeInTheDocument()
			expect(field(container, 1, "first-name")).not.toHaveAttribute("readonly")
			await user.type(field(container, 1, "first-name"), "New")
			await user.type(field(container, 1, "last-name"), "Person")
			await waitFor(() => {
				expect(latestDraft?.signers[1]).toMatchObject({
					email: "new@person.co",
					firstName: "New",
					lastName: "Person",
					accountStatus: "pending_invite",
				})
			})
		})

		it("does not let the same account be picked for two signers", async () => {
			const user = userEvent.setup()
			const { container } = render(<Harness entry={entry} />)
			await user.click(screen.getByRole("button", { name: /Add another signer/i }))

			await user.type(field(container, 1, "email"), "ben")
			await user.click(await screen.findByRole("option", { name: /Ben Santos Reyes/i }))

			await user.type(field(container, 2, "email"), "ben")
			const option = await screen.findByRole("option", { name: /Ben Santos Reyes/i })
			expect(option).toBeDisabled()
		})
	}
)
