import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/features/home/demo-video", () => ({
	DemoVideo: () => <section data-testid="demo-video">Demo video loaded</section>,
}))

import { DeferredDemoVideo } from "./deferred-demo-video"

class MockIntersectionObserver {
	static instances: MockIntersectionObserver[] = []
	readonly callback: IntersectionObserverCallback

	constructor(callback: IntersectionObserverCallback) {
		this.callback = callback
		MockIntersectionObserver.instances.push(this)
	}

	observe = vi.fn()
	unobserve = vi.fn()
	disconnect = vi.fn()

	intersect() {
		this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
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
		MockIntersectionObserver.instances[0]?.intersect()

		await waitFor(() => expect(screen.getByTestId("demo-video")).toBeInTheDocument())
	})
})
