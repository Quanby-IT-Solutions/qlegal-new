import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { CarouselApi } from "@/core/components/ui/carousel"

import { usePosterCarouselRotation } from "./use-poster-carousel-rotation"

describe("poster carousel rotation", () => {
	afterEach(() => vi.useRealTimers())

	it("advances at five-second intervals and stops when its tab becomes inactive or unmounts", () => {
		vi.useFakeTimers()
		const scrollNext = vi.fn()
		const api = { scrollNext } as unknown as CarouselApi
		const { rerender, unmount } = renderHook(
			({ enabled }) => usePosterCarouselRotation(api, enabled),
			{ initialProps: { enabled: true } }
		)
		act(() => vi.advanceTimersByTime(4_999))
		expect(scrollNext).not.toHaveBeenCalled()
		act(() => vi.advanceTimersByTime(1))
		expect(scrollNext).toHaveBeenCalledTimes(1)
		act(() => vi.advanceTimersByTime(5_000))
		expect(scrollNext).toHaveBeenCalledTimes(2)
		rerender({ enabled: false })
		act(() => vi.advanceTimersByTime(10_000))
		expect(scrollNext).toHaveBeenCalledTimes(2)
		rerender({ enabled: true })
		act(() => vi.advanceTimersByTime(5_000))
		expect(scrollNext).toHaveBeenCalledTimes(3)
		unmount()
		expect(vi.getTimerCount()).toBe(0)
	})

	it("supports pausing and resuming without taking over manual carousel navigation", () => {
		vi.useFakeTimers()
		const scrollNext = vi.fn()
		const scrollPrev = vi.fn()
		const api = { scrollNext, scrollPrev } as unknown as CarouselApi
		const { result } = renderHook(() => usePosterCarouselRotation(api, true))
		act(() => result.current.setPaused(true))
		act(() => vi.advanceTimersByTime(10_000))
		expect(scrollNext).not.toHaveBeenCalled()
		api?.scrollPrev()
		expect(scrollPrev).toHaveBeenCalledTimes(1)
		act(() => result.current.setPaused(false))
		act(() => vi.advanceTimersByTime(5_000))
		expect(scrollNext).toHaveBeenCalledTimes(1)
	})

	it("does not schedule a timer without an initialized carousel", () => {
		vi.useFakeTimers()
		renderHook(() => usePosterCarouselRotation(undefined, true))
		expect(vi.getTimerCount()).toBe(0)
	})
})
