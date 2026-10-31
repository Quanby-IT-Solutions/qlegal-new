import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useClientSidebarOpen } from "./use-client-sidebar-open"

function createMatchMediaMock(changeListeners: Array<() => void> = []) {
	return vi.fn().mockImplementation((query: string) => ({
		matches: false,
		media: query,
		onchange: null,
		addEventListener: vi.fn((event: string, handler: () => void) => {
			if (event === "change") changeListeners.push(handler)
		}),
		removeEventListener: vi.fn(),
		dispatchEvent: vi.fn(),
	}))
}

function setWidth(width: number) {
	Object.defineProperty(window, "innerWidth", {
		value: width,
		writable: true,
		configurable: true,
	})
}

describe("useClientSidebarOpen", () => {
	let originalMatchMedia: typeof window.matchMedia
	let originalInnerWidth: number

	beforeEach(() => {
		originalMatchMedia = window.matchMedia
		originalInnerWidth = window.innerWidth
	})

	afterEach(() => {
		window.matchMedia = originalMatchMedia
		setWidth(originalInnerWidth)
		vi.restoreAllMocks()
	})

	it("starts collapsed at 1024px and expanded at 1280px", () => {
		setWidth(1024)
		window.matchMedia = createMatchMediaMock()
		const collapsed = renderHook(() => useClientSidebarOpen())
		expect(collapsed.result.current.open).toBe(false)
		collapsed.unmount()

		setWidth(1280)
		window.matchMedia = createMatchMediaMock()
		const expanded = renderHook(() => useClientSidebarOpen())
		expect(expanded.result.current.open).toBe(true)
	})

	it("lets a manual toggle stick until the viewport band changes", () => {
		setWidth(1024)
		const listeners: Array<() => void> = []
		window.matchMedia = createMatchMediaMock(listeners)

		const { result } = renderHook(() => useClientSidebarOpen())
		expect(result.current.open).toBe(false)

		act(() => {
			result.current.setOpen(true)
		})
		expect(result.current.open).toBe(true)

		act(() => {
			setWidth(1280)
			listeners.forEach(listener => listener())
		})
		expect(result.current.open).toBe(true)

		act(() => {
			setWidth(1024)
			listeners.forEach(listener => listener())
		})
		expect(result.current.open).toBe(false)
	})
})
