import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ClientUploadPhoneGate } from "./client-upload-phone-gate"

const mutateAsync = vi.fn()

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useUpdateAuthProfileMutation: () => ({ mutateAsync, isPending: false }),
}))

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}))

beforeEach(() => {
	mutateAsync.mockReset()
	mutateAsync.mockResolvedValue({})
})

describe("ClientUploadPhoneGate", () => {
	it("shows the file step when the profile already has a mobile number", () => {
		render(
			<ClientUploadPhoneGate phone="+639171234567">
				<div>Attach documents</div>
			</ClientUploadPhoneGate>
		)

		expect(screen.getByText("Attach documents")).toBeInTheDocument()
		expect(screen.queryByLabelText("Mobile number")).not.toBeInTheDocument()
	})

	it("keeps the file step visible until a valid mobile number is saved", async () => {
		const user = userEvent.setup()
		const onSaved = vi.fn()
		render(
			<ClientUploadPhoneGate phone={null} onSaved={onSaved}>
				<div>Attach documents</div>
			</ClientUploadPhoneGate>
		)

		expect(screen.getByText("Attach documents")).toBeInTheDocument()
		expect(screen.getByLabelText("Mobile number")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Save mobile number" }))
		expect(screen.getByText("Contact number is required")).toBeInTheDocument()
		expect(mutateAsync).not.toHaveBeenCalled()

		await user.type(screen.getByLabelText("Mobile number"), "12345")
		await user.click(screen.getByRole("button", { name: "Save mobile number" }))
		expect(
			screen.getByText(
				"Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)"
			)
		).toBeInTheDocument()
		expect(mutateAsync).not.toHaveBeenCalled()

		await user.clear(screen.getByLabelText("Mobile number"))
		await user.type(screen.getByLabelText("Mobile number"), "09171234567")
		await user.click(screen.getByRole("button", { name: "Save mobile number" }))

		expect(mutateAsync).toHaveBeenCalledWith({ phone: "+639171234567" })
		expect(onSaved).toHaveBeenCalledOnce()
		expect(screen.getByText("Attach documents")).toBeInTheDocument()
		expect(screen.queryByLabelText("Mobile number")).not.toBeInTheDocument()
	})
})
