/// <reference types="@testing-library/jest-dom" />

import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SignerAccountEmailField } from "./signer-account-email-field"

const mocks = vi.hoisted(() => ({
	useSearchSignerAccountsQuery: vi.fn(),
}))

vi.mock("../api/signer-account-search.hooks", () => ({
	useSearchSignerAccountsQuery: mocks.useSearchSignerAccountsQuery,
}))

function results(accounts: unknown[]) {
	return { data: { accounts }, isFetching: false, isError: false }
}

describe("SignerAccountEmailField (QUA-762)", () => {
	beforeEach(() => {
		mocks.useSearchSignerAccountsQuery.mockReset()
		mocks.useSearchSignerAccountsQuery.mockReturnValue(results([]))
	})

	it("keeps free-typed emails for accounts that are not registered yet", async () => {
		const user = userEvent.setup()
		function Harness() {
			const [value, setValue] = React.useState("")
			return <SignerAccountEmailField id="signer-email" value={value} onChange={setValue} />
		}
		render(<Harness />)

		await user.type(screen.getByLabelText("Email"), "new.party@example.com")

		expect(screen.getByLabelText("Email")).toHaveValue("new.party@example.com")
	})

	it("does not search until 3 characters, then searches the debounced query", async () => {
		const user = userEvent.setup()
		function Harness() {
			const [value, setValue] = React.useState("")
			return <SignerAccountEmailField id="signer-email" value={value} onChange={setValue} />
		}
		render(<Harness />)

		await user.type(screen.getByLabelText("Email"), "an")
		expect(screen.getByText("Type at least 3 characters to search accounts.")).toBeInTheDocument()
		expect(mocks.useSearchSignerAccountsQuery).not.toHaveBeenCalledWith(
			"an",
			expect.objectContaining({ enabled: true })
		)

		await user.type(screen.getByLabelText("Email"), "a")
		await waitFor(() => {
			expect(mocks.useSearchSignerAccountsQuery).toHaveBeenCalledWith(
				"ana",
				expect.objectContaining({ enabled: true, staleTime: 0, refetchInterval: 8_000 })
			)
		})
	})

	it("lists matching accounts with their legal name and returns the structured parts on pick", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		const onPickAccount = vi.fn()
		mocks.useSearchSignerAccountsQuery.mockReturnValue(
			results([
				{
					email: "ana@example.com",
					firstName: "Ana",
					middleName: "Cruz",
					lastName: "Reyes",
					suffix: "Jr.",
				},
			])
		)
		render(
			<SignerAccountEmailField
				id="signer-email"
				value="ana"
				onChange={onChange}
				onPickAccount={onPickAccount}
			/>
		)

		await user.click(screen.getByLabelText("Email"))
		const option = await screen.findByRole("option", { name: /Ana Cruz Reyes Jr\./i })
		await user.click(option)

		expect(onChange).toHaveBeenCalledWith("ana@example.com")
		expect(onPickAccount).toHaveBeenCalledWith({
			email: "ana@example.com",
			firstName: "Ana",
			middleName: "Cruz",
			lastName: "Reyes",
			suffix: "Jr.",
		})
	})

	it("shows accounts already on the document as not pickable", async () => {
		const user = userEvent.setup()
		mocks.useSearchSignerAccountsQuery.mockReturnValue(
			results([{ email: "ben@example.com", firstName: "Ben", lastName: "Reyes" }])
		)
		render(
			<SignerAccountEmailField
				id="signer-email"
				value="ben"
				onChange={vi.fn()}
				excludeEmails={["BEN@example.com"]}
			/>
		)

		await user.click(screen.getByLabelText("Email"))
		const option = await screen.findByRole("option", { name: /Ben Reyes/i })
		expect(option).toBeDisabled()
		expect(screen.getByText("Already added")).toBeInTheDocument()
	})

	it("offers 'No account found, add as new signer' for a well-formed email with no match", async () => {
		const user = userEvent.setup()
		const onAddAsNewSigner = vi.fn()
		render(
			<SignerAccountEmailField
				id="signer-email"
				value="new@person.co"
				onChange={vi.fn()}
				onAddAsNewSigner={onAddAsNewSigner}
			/>
		)

		await user.click(screen.getByLabelText("Email"))
		await user.click(
			await screen.findByRole("button", { name: "No account found, add as new signer" })
		)

		expect(onAddAsNewSigner).toHaveBeenCalledWith("new@person.co")
	})

	it("does not offer the new-signer action while the text is not a full email", async () => {
		const user = userEvent.setup()
		render(
			<SignerAccountEmailField
				id="signer-email"
				value="new@per"
				onChange={vi.fn()}
				onAddAsNewSigner={vi.fn()}
			/>
		)
		await user.click(screen.getByLabelText("Email"))
		await screen.findByText(/Type their full email to add them as a new signer/)
		expect(
			screen.queryByRole("button", { name: "No account found, add as new signer" })
		).not.toBeInTheDocument()
	})

	it("shows a linked email read-only with a Change signer action", async () => {
		const user = userEvent.setup()
		const onClearAccount = vi.fn()
		render(
			<SignerAccountEmailField
				id="signer-email"
				value="ana@example.com"
				onChange={vi.fn()}
				onClearAccount={onClearAccount}
				linked
			/>
		)
		expect(screen.getByLabelText("Email")).toHaveAttribute("readonly")
		await user.click(screen.getByRole("button", { name: "Change signer" }))
		expect(onClearAccount).toHaveBeenCalled()
	})

	it("shows the pending-invite badge", () => {
		render(
			<SignerAccountEmailField
				id="signer-email"
				value="new@person.co"
				onChange={vi.fn()}
				pendingInvite
			/>
		)
		expect(screen.getByText("New — will be invited")).toBeInTheDocument()
	})
})
