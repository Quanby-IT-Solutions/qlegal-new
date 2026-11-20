/// <reference types="@testing-library/jest-dom" />

import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SignerAccountEmailField } from "./signer-account-email-field"

const mocks = vi.hoisted(() => ({
	useSearchDmPeersQuery: vi.fn(),
}))

vi.mock("@/features/messages/api/messages.hooks", () => ({
	useSearchDmPeersQuery: mocks.useSearchDmPeersQuery,
}))

describe("SignerAccountEmailField", () => {
	beforeEach(() => {
		mocks.useSearchDmPeersQuery.mockReset()
		mocks.useSearchDmPeersQuery.mockReturnValue({
			data: [],
			isFetching: false,
			isError: false,
		})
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

	it("lists matching accounts and fills email plus name on pick", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		const onPickAccount = vi.fn()
		mocks.useSearchDmPeersQuery.mockReturnValue({
			data: [{ id: "u-1", name: "Ana Reyes", email: "ana@example.com", isVerified: true }],
			isFetching: false,
			isError: false,
		})

		const { rerender } = render(
			<SignerAccountEmailField
				id="signer-email"
				value=""
				onChange={onChange}
				onPickAccount={onPickAccount}
			/>
		)

		const input = screen.getByLabelText("Email")
		await user.click(input)
		rerender(
			<SignerAccountEmailField
				id="signer-email"
				value="ana"
				onChange={onChange}
				onPickAccount={onPickAccount}
			/>
		)
		await user.click(input)

		await waitFor(() => {
			expect(screen.getByRole("option", { name: /Ana Reyes/i })).toBeInTheDocument()
		})

		await user.click(screen.getByRole("option", { name: /Ana Reyes/i }))

		expect(onChange).toHaveBeenCalledWith("ana@example.com")
		expect(onPickAccount).toHaveBeenCalledWith({
			email: "ana@example.com",
			name: "Ana Reyes",
		})
	})

	it("polls peer search while suggestions are open so new accounts appear without a reload", async () => {
		const user = userEvent.setup()
		render(<SignerAccountEmailField id="signer-email" value="ana" onChange={vi.fn()} />)

		await user.click(screen.getByLabelText("Email"))

		await waitFor(() => {
			expect(mocks.useSearchDmPeersQuery).toHaveBeenCalledWith(
				"ana",
				expect.objectContaining({
					enabled: true,
					staleTime: 0,
					refetchInterval: 8_000,
				})
			)
		})
	})
})
