import * as React from "react"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { CertificateEditorState, RevisionOverrides, RevisionWarning } from "@repo/contracts"

import { CERT_STATE, NO_OVERRIDES } from "../lib/certificate-fixture"
import { CertificateDetailsPanel } from "./certificate-details-panel"

function Harness({
	initial = NO_OVERRIDES,
	spy,
	warnings = [],
	state = CERT_STATE,
}: {
	initial?: RevisionOverrides
	spy?: (o: RevisionOverrides) => void
	warnings?: RevisionWarning[]
	state?: CertificateEditorState
}) {
	const [overrides, setOverrides] = React.useState(initial)
	return (
		<CertificateDetailsPanel
			state={state}
			overrides={overrides}
			affiants={[]}
			warnings={warnings}
			disabled={false}
			onChange={next => {
				spy?.(next)
				setOverrides(next)
			}}
		/>
	)
}

describe("T-015b Certificate details panel", () => {
	it("shows the ENB numbers as one locked group with no inputs, and the NRID locked", () => {
		const { container } = render(<Harness />)
		const group = container.querySelector('[data-field-key="enb"]') as HTMLElement
		expect(group).toBeTruthy()
		for (const label of ["Doc. No.", "Page No.", "Book No.", "Series"]) {
			expect(within(group).getByText(label)).toBeInTheDocument()
		}
		expect(within(group).queryAllByRole("textbox")).toHaveLength(0)
		expect(within(group).getAllByText("Notarial Book")).toHaveLength(4)
		expect(
			within(group).getByText("Must match the Notarial Book and Supreme Court record.")
		).toBeInTheDocument()
		expect(screen.getByText("Managed by the Supreme Court sync.")).toBeInTheDocument()
		expect(container.querySelector('input[id^="cert-field-enb"]')).toBeNull()
		expect(document.body.textContent?.toLowerCase()).not.toContain("maxwell")
	})

	it("an R change shows the record warning and a required confirm tick", () => {
		const spy = vi.fn()
		render(<Harness spy={spy} />)
		fireEvent.change(screen.getByLabelText("ENP name"), { target: { value: "Elena C. Santos" } })
		expect(
			screen.getByText("Differs from the ENP profile (Elena Cruz Santos).")
		).toBeInTheDocument()
		expect(screen.getByText("Also printed on 2 seal cards.")).toBeInTheDocument()
		const tick = screen.getByRole("checkbox", {
			name: /I confirm this is a correction of the same ENP's name/,
		})
		expect(tick).toHaveAttribute("aria-required", "true")
		fireEvent.click(tick)
		expect(spy.mock.lastCall?.[0].certificate.acknowledged).toEqual(["enp.fullName"])
		expect(screen.getByText("Confirmed")).toBeInTheDocument()
	})

	it("an E change shows Changed and Undo, with the original value", () => {
		render(<Harness />)
		fireEvent.change(screen.getByLabelText("PTR No."), { target: { value: "PTR-2" } })
		expect(screen.getAllByText("Changed").length).toBeGreaterThan(0)
		expect(screen.getByText("Original: PTR-1")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Undo" }))
		expect(screen.getByLabelText("PTR No.")).toHaveValue("PTR-1")
	})

	it("choosing another act opens the confirm dialog; nothing changes until Confirm", () => {
		const spy = vi.fn()
		render(<Harness spy={spy} />)
		fireEvent.change(screen.getByLabelText("Act type"), { target: { value: "JURAT" } })
		expect(screen.getByText("Change act type to Jurat?")).toBeInTheDocument()
		expect(screen.getByText("Nothing changes until you confirm.")).toBeInTheDocument()
		expect(screen.getByText(/will still say Acknowledgment/)).toBeInTheDocument()
		expect(spy).not.toHaveBeenCalled()
		fireEvent.click(screen.getByRole("button", { name: "Change to Jurat" }))
		expect(spy.mock.lastCall?.[0].certificate.fields).toEqual({ actType: "JURAT" })
	})

	it("Certified True Copy and old layouts can't switch act", () => {
		render(
			<CertificateDetailsPanel
				state={{
					...CERT_STATE,
					baseActType: "COPY_CERTIFICATION",
					actOptions: {
						allowed: [],
						disabledReason: "A Certified True Copy can't be switched to another act.",
					},
				}}
				overrides={NO_OVERRIDES}
				affiants={[]}
				warnings={[]}
				disabled={false}
				onChange={() => undefined}
			/>
		)
		expect(screen.getByLabelText("Act type")).toBeDisabled()
		expect(
			screen.getByText("A Certified True Copy can't be switched to another act.")
		).toBeInTheDocument()
	})

	it("customised wording offers token chips, a counter and the confirm tick", () => {
		render(<Harness />)
		fireEvent.click(screen.getByRole("button", { name: "Customise wording" }))
		const area = screen.getByLabelText("Notarial wording") as HTMLTextAreaElement
		expect(area.value).toContain("{{date}}")
		expect(screen.getByRole("button", { name: "{{pages}}" })).toBeInTheDocument()
		expect(screen.getByRole("checkbox", { name: /custom wording is correct/ })).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Use standard wording" }))
		expect(screen.getByRole("button", { name: "Customise wording" })).toBeInTheDocument()
	})

	it("gap (b): a blocking finding reads 'Blocks publishing'; an advisory one reads 'Advisory'", () => {
		const initial: RevisionOverrides = {
			...NO_OVERRIDES,
			certificate: {
				v: 1,
				baseActType: "ACKNOWLEDGMENT",
				fields: { "enp.fullName": "Elena Cruz Santos de la Long Name", "enp.ptrNumber": "PTR-2" },
				acknowledged: [],
			},
		}
		const { container } = render(
			<Harness
				initial={initial}
				warnings={[
					{
						code: "TEXT_OVERFLOW",
						fieldKey: "enp.ptrNumber",
						message: "PTR No. prints small.",
						blocking: false,
					},
					{
						code: "CERTIFICATE_UNRENDERABLE",
						fieldKey: "enp.fullName",
						message: "ENP name or roll number is too long to fit. Shorten it.",
						blocking: true,
					},
				]}
			/>
		)
		const blocking = container.querySelector('[data-finding="blocking"]') as HTMLElement
		const advisory = container.querySelector('[data-finding="advisory"]') as HTMLElement
		expect(blocking).toHaveAttribute("role", "alert")
		expect(blocking.textContent).toBe(
			"Blocks publishing. ENP name or roll number is too long to fit. Shorten it."
		)
		expect(advisory).toHaveAttribute("role", "status")
		expect(advisory.textContent).toBe("Advisory. PTR No. prints small.")
		expect(screen.getByLabelText("Has an error")).toBeInTheDocument()
	})

	it("L-5: an act switch with no Notarial Book entry still asks for the confirm tick", () => {
		render(
			<Harness
				state={{ ...CERT_STATE, registryActType: null }}
				initial={{
					...NO_OVERRIDES,
					certificate: {
						v: 1,
						baseActType: "ACKNOWLEDGMENT",
						fields: { actType: "JURAT" },
						acknowledged: [],
					},
				}}
			/>
		)
		expect(screen.getByText("No Notarial Book entry to compare with.")).toBeInTheDocument()
		expect(screen.getByText("This detail always needs your confirmation.")).toBeInTheDocument()
		expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0)
	})
})
