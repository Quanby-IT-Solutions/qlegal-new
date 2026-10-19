import "@testing-library/jest-dom"

import { afterEach, vi } from "vitest"

// Pin the test runner's local timezone so date tests (e.g. secretary overview,
// appointment lifecycle) produce the same results on every machine and in CI,
// regardless of the host OS's configured timezone.
// eslint-disable-next-line no-restricted-properties
process.env.TZ = "Asia/Manila"

// jsdom does not implement matchMedia, while Embla (used by the carousel
// component) reads it during initialization. Keep the browser API available
// for all component tests instead of requiring each test to mock it.
Object.defineProperty(window, "matchMedia", {
	configurable: true,
	writable: true,
	value: vi.fn().mockImplementation((query: string) => ({
		matches: false,
		media: query,
		onchange: null,
		addListener: vi.fn(),
		removeListener: vi.fn(),
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		dispatchEvent: vi.fn(),
	})),
})

class MockIntersectionObserver {
	readonly root = null
	readonly rootMargin = ""
	readonly thresholds: number[] = []

	disconnect() {}

	observe(_target: Element) {}

	unobserve(_target: Element) {}

	takeRecords(): IntersectionObserverEntry[] {
		return []
	}
}

vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)

class MockResizeObserver {
	disconnect() {}

	observe(_target: Element) {}

	unobserve(_target: Element) {}
}

vi.stubGlobal("ResizeObserver", MockResizeObserver)

afterEach(() => {
	// Base UI Select locks body scroll while open; reset between tests.
	document.body.style.overflow = ""
})

// Provide stub env vars so @t3-oss/env-nextjs validation passes during tests
// eslint-disable-next-line no-restricted-properties
process.env.NEXT_PUBLIC_APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3001"
// eslint-disable-next-line no-restricted-properties
process.env.NEXT_PUBLIC_API_BASE_URL =
	// eslint-disable-next-line no-restricted-properties
	process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001/api"
// eslint-disable-next-line no-restricted-properties
process.env.NEXT_PUBLIC_API_VERSION = process.env.NEXT_PUBLIC_API_VERSION ?? "v1"
