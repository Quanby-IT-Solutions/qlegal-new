import { render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { HowItWorksLottie } from "./how-it-works-lottie"

const play = vi.fn()
const stop = vi.fn()
const lottieProps = vi.hoisted(() => vi.fn())

vi.mock("lottie-react", () => ({
	Lottie: ({
		lottieRef,
		src,
	}: {
		lottieRef: React.MutableRefObject<{ play: typeof play; stop: typeof stop } | null>
		src: unknown
	}) => {
		lottieRef.current = { play, stop }
		lottieProps(src)
		return <div data-testid="lottie" />
	},
}))

describe("HowItWorksLottie", () => {
	beforeEach(() => {
		play.mockClear()
		stop.mockClear()
		lottieProps.mockClear()
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("fetches animation JSON before rendering Lottie", async () => {
		const animationData = { v: "5.13.0", layers: [] }
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: () => Promise.resolve(animationData),
		})
		vi.stubGlobal("fetch", fetchMock)

		render(<HowItWorksLottie src="/home/lottie/review_and_pay.json" playing={false} />)

		expect(screen.queryByTestId("lottie")).not.toBeInTheDocument()

		await waitFor(() => {
			expect(screen.getByTestId("lottie")).toBeInTheDocument()
		})

		expect(fetchMock).toHaveBeenCalledWith(
			"/home/lottie/review_and_pay.json",
			expect.objectContaining({ signal: expect.any(AbortSignal) })
		)
		expect(lottieProps).toHaveBeenCalledWith(animationData)
		expect(stop).toHaveBeenCalled()
	})

	it("plays loaded animations when requested", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({
				ok: true,
				json: () => Promise.resolve({ v: "5.13.0", layers: [] }),
			})
		)

		render(<HowItWorksLottie src="/home/lottie/review_and_sign.json" playing />)

		await waitFor(() => {
			expect(screen.getByTestId("lottie")).toBeInTheDocument()
		})

		await waitFor(() => {
			expect(play).toHaveBeenCalled()
		})
	})
})
