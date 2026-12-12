import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { qsignPreSessionReadiness } from "@/features/qsign-signing/components/qsign-pre-session-fields-card"

import { EnpMobileStatusPanel } from "./enp-mobile-status-panel"

vi.mock("@/features/qsign-signing/components/qsign-pre-session-fields-card", async () => {
	const actual = await vi.importActual<Record<string, unknown>>(
		"@/features/qsign-signing/components/qsign-pre-session-fields-card"
	)
	return { qsignPreSessionReadiness: actual.qsignPreSessionReadiness }
})

const step = { action: "Start session", instruction: "Available once the scheduled window opens.", waitingOnOthers: false }

describe("EnpMobileStatusPanel", () => {
	it("shows the waiting state, the real next step and checklist chips", async () => {
		const onSelect = vi.fn()
		render(
			<EnpMobileStatusPanel
				progressIndex={1}
				nextStep={step}
				checklist={[
					{ key: "edst", label: "BIR eDST receipt details", done: true, doneLabel: "Saved", pendingLabel: "Needs details", onSelect },
					{ key: "signers", label: "Signers and fields", done: false, doneLabel: "Ready", pendingLabel: "Optional", optional: true, hint: "Set up now or during the session" },
				]}
			/>
		)
		const panel = screen.getByRole("status", { name: "Session status" })
		expect(panel).toHaveAttribute("data-progress", "waiting")
		expect(within(panel).getByTestId("enp-next-step")).toHaveTextContent(
			"Start session — Available once the scheduled window opens."
		)
		expect(screen.getByRole("button", { name: /BIR eDST receipt details/ })).toHaveTextContent("Saved")
		expect(screen.getByRole("button", { name: /Signers and fields/ })).toHaveTextContent("Optional")
		expect(screen.getByRole("button", { name: /Signers and fields/ })).toHaveTextContent(
			"Set up now or during the session"
		)
		await userEvent.click(screen.getByRole("button", { name: /BIR eDST receipt details/ }))
		expect(onSelect).toHaveBeenCalledOnce()
	})

	it("shows Completed without a next step once everything is signed", () => {
		render(<EnpMobileStatusPanel progressIndex={4} nextStep={step} checklist={[]} />)
		expect(screen.getByRole("status", { name: "Session status" })).toHaveAttribute("data-progress", "completed")
		expect(screen.queryByTestId("enp-next-step")).not.toBeInTheDocument()
	})
})

describe("qsignPreSessionReadiness", () => {
	it("is ready only when every document is ready, locked or on another provider", () => {
		expect(qsignPreSessionReadiness([])).toBeNull()
		expect(qsignPreSessionReadiness(["ready", "locked", "other_provider"])).toBe("ready")
		expect(qsignPreSessionReadiness(["ready", "needs_setup"])).toBe("needs_setup")
		expect(qsignPreSessionReadiness(["needs_fields"])).toBe("needs_setup")
	})
})
