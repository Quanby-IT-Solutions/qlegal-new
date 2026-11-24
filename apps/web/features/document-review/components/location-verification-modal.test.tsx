import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { UploadLocationGateView } from "@/features/document-review/hooks/use-upload-location-gate"

import { LocationVerificationModal } from "./location-verification-modal"

vi.mock("@/features/sessions/components/browser-permission-controls", () => ({
	BrowserLocationEnable: ({ onDenied }: { onDenied: () => void }) => (
		<button type="button" onClick={onDenied}>
			Use precise location
		</button>
	),
}))

const verifying = {
	kind: "verifying",
	stage: "locating",
	slow: false,
	vpnLane: true,
	reverify: false,
} as const

const VIEWS: Array<[string, UploadLocationGateView]> = [
	["verifying", verifying],
	["success", { kind: "success" }],
	["outside_ph", { kind: "outside_ph" }],
	["vpn", { kind: "vpn" }],
	["permission enable", { kind: "permission_denied", step: "enable" }],
	["permission help", { kind: "permission_denied", step: "help" }],
	["unavailable", { kind: "unavailable", unsupported: true }],
	["timeout", { kind: "timeout" }],
	["error", { kind: "error" }],
]

function renderModal(
	view: UploadLocationGateView,
	overrides: Partial<{ onClose: () => void; onRetry: () => void }> = {}
) {
	const props = {
		open: true,
		view,
		onRetry: vi.fn(),
		onClose: vi.fn(),
		onEnableLocation: vi.fn(),
		onEnableLocationDenied: vi.fn(),
		...overrides,
	}
	render(<LocationVerificationModal {...props} />)
	return props
}

describe("LocationVerificationModal", () => {
	it("shows Verifying location… as the headline while loading, with no action button", () => {
		renderModal(verifying)
		expect(screen.getByRole("heading", { name: "Verifying location…" })).toBeInTheDocument()
		expect(screen.getByRole("status")).toHaveTextContent("Finding your location…")
		expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument()
	})

	it("uses the re-verify headline for a stale-verification re-check", () => {
		renderModal({ ...verifying, reverify: true })
		expect(
			screen.getByRole("heading", { name: "Let’s verify your location again" })
		).toBeInTheDocument()
	})

	it("announces the slow hint instead of the stage after a while", () => {
		renderModal({ ...verifying, slow: true })
		expect(screen.getByRole("status")).toHaveTextContent("Still working.")
	})

	it("shows the success state with a screen-reader complete announcement and no button", () => {
		renderModal({ kind: "success" })
		expect(screen.getByRole("heading", { name: "Location verified" })).toBeInTheDocument()
		expect(screen.getByRole("status")).toHaveTextContent("Location verified. Opening your upload…")
		expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument()
	})

	it("plays a single green ring on success that stays within the 900 ms hold", () => {
		renderModal({ kind: "success" })
		const ring = screen.getByTestId("location-success-ring")
		expect(ring).toHaveAttribute("aria-hidden", "true")
		const classes = ring.className
		// One iteration, 200 ms in, 600 ms long: it ends at 800 ms, inside the 900 ms hold.
		expect(classes).toContain("animate-ping")
		expect(classes).toContain("[animation-iteration-count:1]")
		expect(classes).toContain("[animation-delay:200ms]")
		expect(classes).toContain("[animation-duration:600ms]")
		expect(classes).toContain("[animation-fill-mode:forwards]")
		expect(classes).toContain("border-green-600/50")
	})

	it("keeps the success ring static, never hidden or moving, under reduced motion", () => {
		renderModal({ kind: "success" })
		const classes = screen.getByTestId("location-success-ring").className
		expect(classes).toContain("motion-reduce:animate-none")
		expect(classes).not.toContain("motion-reduce:hidden")
	})

	it.each(VIEWS.filter(([, view]) => view.kind !== "success"))(
		"%s: no success ring",
		(_name, view) => {
			renderModal(view)
			expect(screen.queryByTestId("location-success-ring")).not.toBeInTheDocument()
		}
	)

	it("explains an outside-Philippines result with Retry as the only action", () => {
		const props = renderModal({ kind: "outside_ph" })
		expect(
			screen.getByRole("heading", { name: "Uploads are only available in the Philippines" })
		).toBeInTheDocument()
		expect(screen.getByRole("alert")).toBeInTheDocument()
		const buttons = screen.getAllByRole("button").map(button => button.textContent?.trim())
		expect(buttons.filter(text => text && text !== "Close")).toEqual(["Retry"])
		fireEvent.click(screen.getByRole("button", { name: "Retry" }))
		expect(props.onRetry).toHaveBeenCalledTimes(1)
	})

	it("soft-continues outside PH for consultation with overseas rate copy", () => {
		const onContinueOutsidePh = vi.fn()
		render(
			<LocationVerificationModal
				open
				view={{ kind: "outside_ph", softContinue: true }}
				purpose="consultation"
				onRetry={vi.fn()}
				onClose={vi.fn()}
				onEnableLocation={vi.fn()}
				onEnableLocationDenied={vi.fn()}
				onContinueOutsidePh={onContinueOutsidePh}
			/>
		)
		expect(screen.getByRole("heading", { name: "You’re outside the Philippines" })).toBeInTheDocument()
		expect(screen.getByText(/5 Qredits per 30 minutes/i)).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Continue" }))
		expect(onContinueOutsidePh).toHaveBeenCalledTimes(1)
		expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument()
	})

	it.each(
		VIEWS.filter(
			([, view]) =>
				view.kind !== "verifying" &&
				view.kind !== "success" &&
				!(view.kind === "permission_denied" && view.step === "enable")
		)
	)("%s: Retry is the only action and it moves focus there", async (_name, view) => {
		renderModal(view)
		const retry = screen.getByRole("button", { name: "Retry" })
		await waitFor(() => {
			const active = document.activeElement
			// Help step puts focus on the heading block, every other blocked state on Retry.
			if (view.kind === "permission_denied") expect(active).not.toBeNull()
			else expect(active).toBe(retry)
		})
	})

	it("starts permission recovery with the browser's own enable control, not Retry", () => {
		const props = renderModal({ kind: "permission_denied", step: "enable" })
		expect(screen.getByRole("heading", { name: "Location access is off" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Use precise location" }))
		expect(props.onEnableLocationDenied).toHaveBeenCalledTimes(1)
	})

	it("shows browser steps and Retry once recovery failed", () => {
		renderModal({ kind: "permission_denied", step: "help" })
		expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual([
			"Chrome",
			"Safari",
			"Firefox",
			"Edge",
			"Phone",
		])
		expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument()
	})

	it("adds the in-app-browser hint only when geolocation is unsupported", () => {
		const { unmount } = render(
			<LocationVerificationModal
				open
				view={{ kind: "unavailable", unsupported: true }}
				onRetry={vi.fn()}
				onClose={vi.fn()}
				onEnableLocation={vi.fn()}
				onEnableLocationDenied={vi.fn()}
			/>
		)
		expect(screen.getByText(/inside another app/)).toBeInTheDocument()
		unmount()
		renderModal({ kind: "unavailable", unsupported: false })
		expect(screen.queryByText(/inside another app/)).not.toBeInTheDocument()
	})

	it.each(VIEWS)("%s: closes with the X and with Escape", async (_name, view) => {
		const props = renderModal(view)
		await userEvent.click(screen.getByRole("button", { name: "Close" }))
		expect(props.onClose).toHaveBeenCalledTimes(1)
		await userEvent.keyboard("{Escape}")
		expect(props.onClose).toHaveBeenCalledTimes(2)
	})

	it.each(VIEWS)("%s: a click outside the modal never closes it", async (_name, view) => {
		const props = renderModal(view)
		const overlay = document.querySelector('[data-slot="dialog-overlay"]')
		expect(overlay).not.toBeNull()
		await userEvent.click(overlay as Element)
		expect(props.onClose).not.toHaveBeenCalled()
	})

	it.each(VIEWS)("%s: has no Cancel or Close text button, and no link out", (_name, view) => {
		renderModal(view)
		expect(screen.queryByRole("button", { name: /cancel/i })).not.toBeInTheDocument()
		// The only "Close" is the corner X (icon button with an sr-only label).
		const closes = screen.getAllByRole("button", { name: "Close" })
		expect(closes).toHaveLength(1)
		expect(screen.queryByRole("link")).not.toBeInTheDocument()
	})

	it.each(VIEWS)("%s: never mentions consultation", (_name, view) => {
		renderModal(view)
		expect(document.body.textContent ?? "").not.toMatch(/consult/i)
	})

	it("renders nothing when closed", () => {
		render(
			<LocationVerificationModal
				open={false}
				view={{ kind: "error" }}
				onRetry={vi.fn()}
				onClose={vi.fn()}
				onEnableLocation={vi.fn()}
				onEnableLocationDenied={vi.fn()}
			/>
		)
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})
})
