import { act, render } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "./sonner"

const viewport = vi.hoisted(() => ({ mobile: false }))

vi.mock("@/core/hooks/use-mobile", () => ({
	useIsMobile: () => viewport.mobile,
}))

async function showToast() {
	await act(async () => {
		toast.success("Proof of payment submitted")
		await new Promise(resolve => setTimeout(resolve, 0))
	})
}

describe("Toaster position", () => {
	afterEach(() => {
		toast.dismiss()
	})

	it("puts toasts at the top on mobile", async () => {
		viewport.mobile = true
		const { container } = render(<Toaster richColors closeButton />)
		await showToast()

		const list = container.ownerDocument.querySelector("[data-sonner-toaster]")
		expect(list).toHaveAttribute("data-y-position", "top")
		expect(list).toHaveAttribute("data-x-position", "center")
	})

	it("keeps the default bottom position on desktop", async () => {
		viewport.mobile = false
		const { container } = render(<Toaster richColors closeButton />)
		await showToast()

		const list = container.ownerDocument.querySelector("[data-sonner-toaster]")
		expect(list).toHaveAttribute("data-y-position", "bottom")
	})
})
