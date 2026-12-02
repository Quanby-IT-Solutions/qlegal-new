import * as React from "react"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type {
	CertificateEditorState,
	RevisionAffiant,
	RevisionOverrides,
	RevisionWarning,
} from "@repo/contracts"

import { lockedFieldCount } from "../lib/certificate"
import { CERT_STATE, NO_OVERRIDES } from "../lib/certificate-fixture"
import { CertificateDetailsPanel } from "./certificate-details-panel"

const SIGNERS: RevisionAffiant[] = [
	{
		index: 0,
		fullName: "Juan P. Dela Cruz",
		idType: "Philippine Passport",
		idNumber: "P8X1234A",
		issuedOn: "14 Mar 2022",
		issuedPlace: "DFA NCR East",
	},
]

function Harness({
	initial = NO_OVERRIDES,
	spy,
	warnings = [],
	state = CERT_STATE,
	affiants = [],
	originalAffiants,
	focusKey = null,
}: {
	initial?: RevisionOverrides
	spy?: (o: RevisionOverrides) => void
	warnings?: RevisionWarning[]
	state?: CertificateEditorState
	affiants?: RevisionAffiant[]
	originalAffiants?: RevisionAffiant[]
	focusKey?: { key: string; at: number } | null
}) {
	const [overrides, setOverrides] = React.useState(initial)
	return (
		<CertificateDetailsPanel
			state={state}
			overrides={overrides}
			affiants={affiants}
			originalAffiants={originalAffiants}
			warnings={warnings}
			disabled={false}
			focusKey={focusKey}
			onChange={next => {
				spy?.(next)
				setOverrides(next)
			}}
		/>
	)
}

const certificate = (
	fields: Record<string, string>,
	acknowledged: string[] = []
): RevisionOverrides => ({
	...NO_OVERRIDES,
	certificate: { v: 1, baseActType: "ACKNOWLEDGMENT", fields, acknowledged },
})

const SECTION_KEYS: Record<string, string> = {
	"Act & wording": "act",
	"Signers": "signers",
	"Notary": "notary",
	"eDST": "edst",
}
const sectionOrNull = (title: string) =>
	document.getElementById(`cert-section-${SECTION_KEYS[title]}`) as HTMLElement | null
const section = (title: string) => {
	const header = sectionOrNull(title)
	if (!header) throw new Error(`No section ${title}`)
	return header
}

/** Open a section (if closed), then a compact row, and return its input. */
function openField(sectionTitle: string, label: string) {
	const header = section(sectionTitle)
	if (header.getAttribute("aria-expanded") === "false") fireEvent.click(header)
	fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${label}, .*edit$`) }))
	return screen.getByLabelText(label)
}

const FINDINGS: RevisionWarning[] = [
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
]

describe("T-015b Certificate details panel", () => {
	it("starts with every section collapsed to a one-line summary and nothing to fix", () => {
		render(<Harness />)
		for (const title of ["Act & wording", "Notary", "eDST"]) {
			expect(section(title)).toHaveAttribute("aria-expanded", "false")
		}
		expect(section("Act & wording")).toHaveTextContent("Acknowledgment · standard wording")
		expect(section("eDST")).toHaveTextContent("PAID")
		// Locked-only sections live in the disclosure, not as sections.
		expect(document.getElementById("cert-section-enb")).toBeNull()
		expect(document.getElementById("cert-section-verification")).toBeNull()
		expect(screen.getByText("Nothing to fix or confirm.")).toBeInTheDocument()
		expect(screen.queryAllByRole("textbox")).toHaveLength(0)
		expect(screen.getByRole("region", { name: "Certificate details fields" })).toHaveAttribute(
			"tabindex",
			"0"
		)
	})

	it("keeps the L fields behind one derived 'N locked fields' disclosure with their reasons", () => {
		const { container } = render(<Harness />)
		const count = lockedFieldCount(CERT_STATE)
		expect(count).toBe(5) // fixture: date + 4 ENB numbers; the NRID row is not an L field
		const disclosure = screen.getByRole("button", {
			name: `${count} locked fields Can't be edited here`,
		})
		expect(disclosure).toHaveAttribute("aria-expanded", "false")
		expect(screen.queryByText("Managed by the Supreme Court sync.")).toBeNull()
		fireEvent.click(disclosure)
		expect(disclosure).toHaveAttribute("aria-expanded", "true")
		const group = container.querySelector('[data-field-key="enb"]') as HTMLElement
		for (const label of ["Doc. No.", "Page No.", "Book No.", "Series"]) {
			expect(within(group).getByText(label)).toBeInTheDocument()
		}
		expect(within(group).queryAllByRole("textbox")).toHaveLength(0)
		expect(within(group).getAllByText("Notarial Book")).toHaveLength(4)
		expect(
			within(group).getByText("Must match the Notarial Book and Supreme Court record.")
		).toBeInTheDocument()
		expect(screen.getByText("Managed by the Supreme Court sync.")).toBeInTheDocument()
		expect(screen.getByText("Notarization date can't change.")).toBeInTheDocument()
		expect(container.querySelector('input[id^="cert-field-enb"]')).toBeNull()
		expect(document.body.textContent?.toLowerCase()).not.toContain("maxwell")
	})

	it("a compact row expands to the real input and focuses it; Escape returns to the row", async () => {
		render(<Harness />)
		fireEvent.click(section("Notary"))
		const row = screen.getByRole("button", { name: "PTR No., PTR-1, edit" })
		expect(row).toHaveAttribute("aria-expanded", "false")
		fireEvent.click(row)
		const input = screen.getByLabelText("PTR No.")
		expect(input).toHaveFocus()
		fireEvent.keyDown(input, { key: "Escape" })
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "PTR No., PTR-1, edit" })).toHaveFocus()
		)
		expect(screen.queryByLabelText("PTR No.")).toBeNull()
	})

	it("a section with a change opens by itself and hides its unchanged rows behind a link", () => {
		render(<Harness initial={certificate({ "enp.ptrNumber": "PTR-2" })} />)
		expect(section("Notary")).toHaveAttribute("aria-expanded", "true")
		expect(section("Notary")).toHaveTextContent("1 changed")
		expect(section("Act & wording")).toHaveAttribute("aria-expanded", "false")
		expect(screen.getByLabelText("PTR No.")).toHaveValue("PTR-2")
		expect(screen.queryByRole("button", { name: /^ENP name,/ })).toBeNull()
		fireEvent.click(screen.getByRole("button", { name: "Show 1 unchanged field" }))
		expect(
			screen.getByRole("button", { name: /^ENP name, Elena Cruz Santos, edit$/ })
		).toBeInTheDocument()
	})

	it("an R change shows the record warning and a required confirm tick inside its row", () => {
		const spy = vi.fn()
		const { container } = render(<Harness spy={spy} />)
		fireEvent.change(openField("Notary", "ENP name"), { target: { value: "Elena C. Santos" } })
		expect(
			screen.getByText("Differs from the ENP profile (Elena Cruz Santos).")
		).toBeInTheDocument()
		expect(screen.getByText("Also printed on 2 seal cards.")).toBeInTheDocument()
		const tick = screen.getByRole("checkbox", {
			name: /I confirm this is a correction of the same ENP's name/,
		})
		expect(tick).toHaveAttribute("aria-required", "true")
		expect(container.querySelector('[data-field-key="enp.fullName"]')).toContainElement(tick)
		expect(screen.getByRole("button", { name: "Confirm: ENP name" })).toBeInTheDocument()
		fireEvent.click(tick)
		expect(spy.mock.lastCall?.[0].certificate.acknowledged).toEqual(["enp.fullName"])
		expect(screen.getByText("Confirmed")).toBeInTheDocument()
		expect(screen.getByText("Nothing to fix or confirm.")).toBeInTheDocument()
	})

	it("an E change shows Changed and Undo, with the original value", () => {
		render(<Harness />)
		fireEvent.change(openField("Notary", "PTR No."), { target: { value: "PTR-2" } })
		expect(screen.getAllByText("Changed").length).toBeGreaterThan(0)
		expect(screen.getByText("Original: PTR-1")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Undo" }))
		expect(screen.getByLabelText("PTR No.")).toHaveValue("PTR-1")
	})

	it("choosing another act opens the confirm dialog; nothing changes until Confirm", () => {
		const spy = vi.fn()
		render(<Harness spy={spy} />)
		fireEvent.change(openField("Act & wording", "Act type"), { target: { value: "JURAT" } })
		expect(screen.getByText("Change act type to Jurat?")).toBeInTheDocument()
		expect(screen.getByText("Nothing changes until you confirm.")).toBeInTheDocument()
		expect(screen.getByText(/will still say Acknowledgment/)).toBeInTheDocument()
		expect(spy).not.toHaveBeenCalled()
		fireEvent.click(screen.getByRole("button", { name: "Change to Jurat" }))
		expect(spy.mock.lastCall?.[0].certificate.fields).toEqual({ actType: "JURAT" })
	})

	it("Certified True Copy and old layouts can't switch act", () => {
		render(
			<Harness
				state={{
					...CERT_STATE,
					baseActType: "COPY_CERTIFICATION",
					actOptions: {
						allowed: [],
						disabledReason: "A Certified True Copy can't be switched to another act.",
					},
				}}
			/>
		)
		expect(openField("Act & wording", "Act type")).toBeDisabled()
		expect(
			screen.getByText("A Certified True Copy can't be switched to another act.")
		).toBeInTheDocument()
	})

	it("customised wording offers token chips, a counter and the confirm tick", () => {
		render(<Harness />)
		fireEvent.click(section("Act & wording"))
		fireEvent.click(screen.getByRole("button", { name: /^Notarial wording, Standard wording/ }))
		fireEvent.click(screen.getByRole("button", { name: "Customise wording" }))
		const area = screen.getByLabelText("Notarial wording") as HTMLTextAreaElement
		expect(area.value).toContain("{{date}}")
		expect(screen.getByRole("button", { name: "{{pages}}" })).toBeInTheDocument()
		expect(screen.getByRole("checkbox", { name: /custom wording is correct/ })).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Use standard wording" }))
		expect(screen.getByRole("button", { name: "Customise wording" })).toBeInTheDocument()
	})

	it("gap (b): a blocking finding reads 'Blocks publishing'; an advisory one reads 'Advisory'", () => {
		const { container } = render(
			<Harness
				initial={certificate({
					"enp.fullName": "Elena Cruz Santos de la Long Name",
					"enp.ptrNumber": "PTR-2",
				})}
				warnings={FINDINGS}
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
		// Status in the section header is text, not a colour dot alone.
		expect(section("Notary")).toHaveTextContent("1 blocking · 1 to confirm · 1 advisory")
	})

	it("Needs attention lists blocking, advisory and to-confirm items; each goes to its field", () => {
		const { container } = render(
			<Harness
				initial={certificate({
					"enp.fullName": "Elena Cruz Santos de la Long Name",
					"enp.ptrNumber": "PTR-2",
				})}
				warnings={FINDINGS}
			/>
		)
		const items = Array.from(container.querySelectorAll("[data-attention]"))
		expect(items.map(item => item.getAttribute("data-attention"))).toEqual([
			"blocking",
			"advisory",
			"confirm",
		])
		expect(items[0]?.textContent).toContain("Blocks publishing.")
		expect(items[2]?.textContent).toContain("Confirm the ENP name change.")
		fireEvent.click(screen.getByRole("button", { name: "Go to field: PTR No." }))
		expect(screen.getByLabelText("PTR No.")).toHaveFocus()
		fireEvent.click(screen.getByRole("button", { name: "Confirm: ENP name" }))
		expect(
			screen.getByRole("checkbox", {
				name: /I confirm this is a correction of the same ENP's name/,
			})
		).toHaveFocus()
	})

	it("search and 'Show changed only' open the matching sections", () => {
		render(<Harness initial={certificate({ "enp.ptrNumber": "PTR-2" })} />)
		fireEvent.change(screen.getByLabelText("Find a field"), { target: { value: "eDST" } })
		expect(section("eDST")).toHaveAttribute("aria-expanded", "true")
		expect(sectionOrNull("Notary")).toBeNull()
		fireEvent.change(screen.getByLabelText("Find a field"), { target: { value: "" } })
		fireEvent.click(screen.getByLabelText("Show changed only"))
		expect(sectionOrNull("eDST")).toBeNull()
		expect(screen.queryByRole("button", { name: /locked field/ })).toBeNull()
		expect(screen.getByLabelText("PTR No.")).toHaveValue("PTR-2")
	})

	it("a page region (focusKey) opens and focuses its row; a locked one opens the disclosure", () => {
		const { rerender } = render(<Harness focusKey={{ key: "enp.ptrNumber", at: 1 }} />)
		expect(section("Notary")).toHaveAttribute("aria-expanded", "true")
		expect(screen.getByLabelText("PTR No.")).toHaveFocus()
		rerender(<Harness focusKey={{ key: "enb.book", at: 2 }} />)
		const group = document.querySelector('[data-field-key="enb"]') as HTMLElement
		expect(group).toHaveFocus()
		expect(screen.getByRole("button", { name: /locked fields/ })).toHaveAttribute(
			"aria-expanded",
			"true"
		)
	})

	it("signer edits show Changed, Undo and Restore original, and count in the section", async () => {
		const original = [{ ...SIGNERS[0]!, fullName: "Juan Dela Cruz" }]
		render(<Harness affiants={SIGNERS} originalAffiants={original} />)
		expect(section("Signers")).toHaveTextContent("1 signer · Juan P. Dela Cruz")
		fireEvent.click(section("Signers"))
		fireEvent.click(screen.getByRole("button", { name: "Full name, Juan P. Dela Cruz, edit" }))
		const name = screen.getByLabelText("Full name")
		await waitFor(() => expect(name).toHaveFocus())
		fireEvent.change(name, { target: { value: "Juan Pedro Dela Cruz" } })
		expect(screen.getByText("Changed")).toBeInTheDocument()
		expect(section("Signers")).toHaveTextContent("1 changed")
		expect(screen.getByText("Original: Juan Dela Cruz")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Undo full name, signer 1" }))
		expect(screen.getByLabelText("Full name")).toHaveValue("Juan P. Dela Cruz")
		fireEvent.click(screen.getByRole("button", { name: "Restore original full name, signer 1" }))
		expect(screen.getByLabelText("Full name")).toHaveValue("Juan Dela Cruz")
	})

	it("L-5: an act switch with no Notarial Book entry still asks for the confirm tick", () => {
		render(
			<Harness
				state={{ ...CERT_STATE, registryActType: null }}
				initial={certificate({ actType: "JURAT" })}
			/>
		)
		expect(screen.getByText("No Notarial Book entry to compare with.")).toBeInTheDocument()
		expect(screen.getByText("This detail always needs your confirmation.")).toBeInTheDocument()
		expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(1)
	})
})
