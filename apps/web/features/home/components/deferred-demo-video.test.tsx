import { act, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DeferredDemoVideo } from "./deferred-demo-video"

vi.mock("@/features/home/demo-video", () => ({
	DemoVideo: () => (
		<section id="demo" data-testid="demo-video">
			Demo video loaded
		</section>
	),
}))

class MockIntersectionObserver {
	static instances: MockIntersectionObserver[] = []
	readonly callback: IntersectionObserverCallback
	readonly options: IntersectionObserverInit | undefined

	constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
		this.callback = callback
		this.options = options
		MockIntersectionObserver.instances.push(this)
	}

	observe = vi.fn()
	unobserve = vi.fn()
	disconnect = vi.fn()

	intersect() {
		this.callback(
			[{ isIntersecting: true } as IntersectionObserverEntry],
			this as unknown as IntersectionObserver
		)
	}
}

describe("DeferredDemoVideo", () => {
	beforeEach(() => {
		MockIntersectionObserver.instances = []
		vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)
	})

	it("loads DemoVideo only after the placeholder nears the viewport", async () => {
		render(<DeferredDemoVideo />)

		expect(screen.queryByTestId("demo-video")).not.toBeInTheDocument()
		expect(document.querySelectorAll("#demo")).toHaveLength(1)
		const observer = MockIntersectionObserver.instances[0]
		expect(observer?.observe).toHaveBeenCalledTimes(1)
		expect(observer?.options).toEqual({ rootMargin: "600px 0px" })
		await act(async () => observer?.intersect())

		await waitFor(() => expect(screen.getByTestId("demo-video")).toBeInTheDocument())
		expect(document.querySelectorAll("#demo")).toHaveLength(1)
		expect(observer?.disconnect).toHaveBeenCalled()
	})
})
