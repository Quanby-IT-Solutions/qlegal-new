import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminVerifyNpnCommissionResult } from "@repo/contracts"

import { NpnVerifyTool } from "./npn-verify-tool"

type Call = {
	vars: { input: { npn: string; rollNo?: string }; signal?: AbortSignal }
	options: {
		onSuccess?: (result: AdminVerifyNpnCommissionResult) => void
		onError?: (error: unknown) => void
	}
}

const state = vi.hoisted(() => ({ calls: [] as Call[] }))

vi.mock("@/features/enp-commission-certificate/api/enp-commission-certificate.hooks", () => ({
	useVerifyNpnCommissionMutation: () => ({
		mutate: (vars: Call["vars"], options: Call["options"]) => state.calls.push({ vars, options }),
	}),
}))

const npnField = () => screen.getByLabelText("Verify NPN with Supreme Court", { selector: "input" })
const verify = () => fireEvent.click(screen.getByRole("button", { name: /^Verify/ }))
const last = () => state.calls[state.calls.length - 1]!

const CHECKED = "2026-11-17T01:52:00.000Z"

describe("NpnVerifyTool", () => {
	beforeEach(() => {
		state.calls.length = 0
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it("validates the NPN format before sending anything", () => {
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: "hello" } })
		verify()
		expect(screen.getByText("Enter an NPN like NPN-2025-012345 or 2019-12.")).toBeInTheDocument()
		expect(state.calls).toHaveLength(0)
	})

	it("normalises the NPN, shows the loading state, then an Active pill with the PHT check time", () => {
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: " npn-2025-012345 " } })
		verify()
		expect(last().vars.input).toEqual({ npn: "NPN-2025-012345" })
		expect(screen.getByText("Checking with the Supreme Court…")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Checking…/ })).toBeDisabled()
		act(() =>
			last().options.onSuccess?.({
				kind: "verified_status",
				scStatus: "active",
				checkedAt: CHECKED,
			})
		)
		expect(screen.getByText("Active")).toHaveAttribute("data-tone", "ready")
		expect(
			screen.getByText(
				"Checked 17 Nov 2026, 9:52 AM (PHT). This check doesn't change platform approval."
			)
		).toBeInTheDocument()
	})

	it("shows a blocked status as a title-cased red pill", () => {
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: "NPN-2025-012345" } })
		verify()
		act(() =>
			last().options.onSuccess?.({
				kind: "verified_status",
				scStatus: "suspended",
				checkedAt: CHECKED,
			})
		)
		expect(screen.getByText("Suspended")).toHaveAttribute("data-tone", "blocked")
	})

	it("shows an unknown SC word as-is in a neutral pill (Ken answer 3)", () => {
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: "NPN-2025-012345" } })
		verify()
		act(() =>
			last().options.onSuccess?.({
				kind: "verified_status",
				scStatus: "under review",
				checkedAt: CHECKED,
			})
		)
		expect(screen.getByText("under review")).toHaveAttribute("data-tone", "neutral")
	})

	it("asks for the Roll Number on needs_roll, focuses it, and sends both", () => {
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: "2019-12" } })
		verify()
		act(() => last().options.onSuccess?.({ kind: "needs_roll" }))
		expect(screen.getByText("Roll Number needed")).toBeInTheDocument()
		const roll = screen.getByLabelText("Roll Number (required)")
		expect(roll).toHaveFocus()
		fireEvent.change(roll, { target: { value: "12a" } })
		verify()
		expect(screen.getByText("Use 1 to 6 digits.")).toBeInTheDocument()
		expect(state.calls).toHaveLength(1)
		fireEvent.change(roll, { target: { value: "65432" } })
		verify()
		expect(last().vars.input).toEqual({ npn: "2019-12", rollNo: "65432" })
	})

	it("offers another Roll Number after a not-found pair", () => {
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: "NPN-2025-012345" } })
		verify()
		act(() => last().options.onSuccess?.({ kind: "invalid_pair", checkedAt: CHECKED }))
		expect(
			screen.getByText("No match for this NPN and Roll Number combination")
		).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Try another Roll Number" }))
		expect(screen.getByLabelText("Roll Number (required)")).toBeInTheDocument()
	})

	it("says the status is unclear for an unknown reply", () => {
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: "NPN-2025-012345" } })
		verify()
		act(() => last().options.onSuccess?.({ kind: "unknown", checkedAt: CHECKED }))
		expect(screen.getByText("Status unclear")).toBeInTheDocument()
	})

	it.each([
		[{ code: "TIMEOUT" }, "The Supreme Court didn't respond in time"],
		[{ code: "SERVICE_UNAVAILABLE" }, "Supreme Court check is unavailable"],
		[new TypeError("Failed to fetch"), "Supreme Court check is unavailable"],
		[{ code: "CONFLICT", data: { reason: "in_flight" } }, "A check is already running"],
	])("maps %o to its panel", (error, title) => {
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: "NPN-2025-012345" } })
		verify()
		act(() => last().options.onError?.(error))
		expect(screen.getByText(title)).toBeInTheDocument()
	})

	it("counts down after a rate limit and blocks Verify until then", () => {
		vi.useFakeTimers()
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: "NPN-2025-012345" } })
		verify()
		act(() =>
			last().options.onError?.({ code: "TOO_MANY_REQUESTS", data: { retryAfterSeconds: 3 } })
		)
		expect(screen.getByText("Too many checks")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Verify (3 s)" })).toBeDisabled()
		act(() => {
			vi.advanceTimersByTime(3_100)
		})
		expect(screen.getByRole("button", { name: "Verify" })).toBeEnabled()
	})

	it("aborts and ignores a late answer once the NPN is edited", () => {
		render(<NpnVerifyTool />)
		fireEvent.change(npnField(), { target: { value: "NPN-2025-012345" } })
		verify()
		const first = last()
		fireEvent.change(npnField(), { target: { value: "NPN-2025-099999" } })
		expect(first.vars.signal?.aborted).toBe(true)
		act(() =>
			first.options.onSuccess?.({ kind: "verified_status", scStatus: "active", checkedAt: CHECKED })
		)
		expect(screen.queryByText("Active")).not.toBeInTheDocument()
	})
})
