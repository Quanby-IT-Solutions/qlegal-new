import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { MAX_HYBRID_PARTICIPANTS } from "@repo/contracts"

import { HybridParticipantsEditor } from "./hybrid-participants-editor"

describe("HybridParticipantsEditor", () => {
	it("adds a witness with the opposite mode of the client", () => {
		const onChange = vi.fn()
		render(<HybridParticipantsEditor value={[]} onChange={onChange} clientMode="in_person" />)
		fireEvent.click(screen.getByRole("button", { name: /add witness/i }))
		expect(onChange).toHaveBeenCalledWith([
			{ role: "witness", email: "", appearanceMode: "remote", modeEdited: false },
		])
	})

	it("adds a principal with the opposite mode of a remote client", () => {
		const onChange = vi.fn()
		render(<HybridParticipantsEditor value={[]} onChange={onChange} clientMode="remote" />)
		fireEvent.click(screen.getByRole("button", { name: /add principal/i }))
		expect(onChange).toHaveBeenCalledWith([
			{ role: "principal", email: "", appearanceMode: "in_person", modeEdited: false },
		])
	})

	it("marks a row edited when its mode is changed and shows Hybrid labels", () => {
		const onChange = vi.fn()
		render(
			<HybridParticipantsEditor
				value={[{ role: "witness", email: "a@x.com", appearanceMode: "remote", modeEdited: false }]}
				onChange={onChange}
				clientMode="in_person"
			/>
		)
		expect(screen.getByRole("option", { name: "Hybrid - IEN" })).toBeTruthy()
		expect(screen.getByRole("option", { name: "Hybrid - REN" })).toBeTruthy()
		fireEvent.change(screen.getByLabelText(/participant 1 mode/i), {
			target: { value: "in_person" },
		})
		expect(onChange).toHaveBeenCalledWith([
			{ role: "witness", email: "a@x.com", appearanceMode: "in_person", modeEdited: true },
		])
	})

	it("edits the email and removes a row", () => {
		const onChange = vi.fn()
		const row = {
			role: "witness" as const,
			email: "a@x.com",
			appearanceMode: "remote" as const,
			modeEdited: false,
		}
		render(<HybridParticipantsEditor value={[row]} onChange={onChange} clientMode="in_person" />)
		fireEvent.change(screen.getByLabelText(/participant 1 email/i), {
			target: { value: "b@x.com" },
		})
		expect(onChange).toHaveBeenLastCalledWith([{ ...row, email: "b@x.com" }])
		fireEvent.click(screen.getByRole("button", { name: /remove participant 1/i }))
		expect(onChange).toHaveBeenLastCalledWith([])
	})

	it("disables adding once the participant limit is reached", () => {
		const rows = Array.from({ length: MAX_HYBRID_PARTICIPANTS }, (_, i) => ({
			role: "witness" as const,
			email: `u${i}@x.com`,
			appearanceMode: "remote" as const,
			modeEdited: false,
		}))
		render(<HybridParticipantsEditor value={rows} onChange={vi.fn()} clientMode="in_person" />)
		expect(screen.getByRole("button", { name: /add witness/i })).toBeDisabled()
		expect(screen.getByRole("button", { name: /add principal/i })).toBeDisabled()
	})
})
