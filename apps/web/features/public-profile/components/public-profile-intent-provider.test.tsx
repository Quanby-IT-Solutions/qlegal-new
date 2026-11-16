import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	PublicProfileIntentProvider,
	usePublicProfileIntent,
} from "./public-profile-intent-provider"

const replace = vi.fn()
let historySpy: ReturnType<typeof vi.spyOn>
const nav = vi.hoisted(() => ({ search: "" }))
const consume = vi.hoisted(() => vi.fn())

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace }),
	usePathname: () => "/u/enp_1",
	useSearchParams: () => new URLSearchParams(nav.search),
}))
vi.mock("@/features/auth/lib/post-login-redirect", () => ({
	consumePostLoginRedirect: consume,
}))

const both = { notarization: true, consultation: true }
const lawyer = { notarization: false, consultation: true }

function Probe() {
	const { intent } = usePublicProfileIntent()
	return <p data-testid="intent">{intent ? JSON.stringify(intent) : "none"}</p>
}

function renderProvider(
	props: Partial<{ offers: typeof both; isLoggedIn: boolean; isOwner: boolean }> = {}
) {
	return render(
		<PublicProfileIntentProvider
			offers={props.offers ?? both}
			isLoggedIn={props.isLoggedIn ?? true}
			isOwner={props.isOwner ?? false}
		>
			<Probe />
		</PublicProfileIntentProvider>
	)
}

describe("PublicProfileIntentProvider", () => {
	beforeEach(() => {
		replace.mockReset()
		historySpy = vi.spyOn(window.history, "replaceState").mockImplementation(() => undefined)
		consume.mockReset()
		nav.search = ""
	})

	it("does nothing without an action, and leaves a plain ?purpose= alone", () => {
		nav.search = "purpose=consultation"
		renderProvider()
		expect(screen.getByTestId("intent")).toHaveTextContent("none")
		expect(historySpy).not.toHaveBeenCalled()
		expect(consume).not.toHaveBeenCalled()
	})

	it("hands a signed-in viewer the book action once and strips the params", async () => {
		nav.search = "action=book&purpose=consultation&slot=2026-11-17T02:00:00.000Z"
		renderProvider()
		await waitFor(() =>
			expect(screen.getByTestId("intent")).toHaveTextContent(
				'{"action":"book","purpose":"consultation","slot":"2026-11-17T02:00:00.000Z"}'
			)
		)
		expect(historySpy).toHaveBeenCalledTimes(1)
		expect(replace).not.toHaveBeenCalled()
		expect(historySpy).toHaveBeenCalledWith(null, "", "/u/enp_1")
		// The sign-in that brought them here has landed, so the stored return path is dropped.
		expect(consume).toHaveBeenCalledTimes(1)
	})

	it("keeps location.hash when it strips the params, with or without other query params", async () => {
		window.location.hash = "#booking"
		nav.search = "action=message&purpose=consultation"
		renderProvider()
		await waitFor(() => expect(historySpy).toHaveBeenCalled())
		expect(historySpy).toHaveBeenLastCalledWith(null, "", "/u/enp_1#booking")
		window.location.hash = ""
	})

	it("leaves no stray # when there is no hash", async () => {
		window.location.hash = ""
		nav.search = "action=message"
		renderProvider()
		await waitFor(() => expect(historySpy).toHaveBeenCalled())
		expect(historySpy).toHaveBeenLastCalledWith(null, "", "/u/enp_1")
	})

	it("hands over the message action", async () => {
		nav.search = "action=message"
		renderProvider()
		await waitFor(() =>
			expect(screen.getByTestId("intent")).toHaveTextContent('"action":"message"')
		)
		expect(historySpy).toHaveBeenCalledWith(null, "", "/u/enp_1")
	})

	it("never runs on your own page: nothing opens, params are stripped", () => {
		nav.search = "action=message"
		renderProvider({ isOwner: true })
		expect(screen.getByTestId("intent")).toHaveTextContent("none")
		expect(historySpy).toHaveBeenCalledWith(null, "", "/u/enp_1")
		expect(consume).not.toHaveBeenCalled()
	})

	it("never runs for a guest (sign-in cancelled): nothing opens, params stripped, no redirect loop", () => {
		nav.search = "action=book&purpose=consultation&slot=2026-11-17T02:00:00.000Z"
		renderProvider({ isLoggedIn: false })
		expect(screen.getByTestId("intent")).toHaveTextContent("none")
		expect(historySpy).toHaveBeenCalledWith(null, "", "/u/enp_1")
		expect(consume).not.toHaveBeenCalled()
	})

	it("ignores unknown or malformed values and strips them", () => {
		nav.search = "action=drop-tables&slot=whatever"
		renderProvider()
		expect(screen.getByTestId("intent")).toHaveTextContent("none")
		expect(historySpy).toHaveBeenCalledWith(null, "", "/u/enp_1")
	})

	it("keeps unrelated params when it strips", async () => {
		nav.search = "action=message&utm_source=fb"
		renderProvider()
		await waitFor(() => expect(historySpy).toHaveBeenCalled())
		expect(historySpy).toHaveBeenCalledWith(null, "", "/u/enp_1?utm_source=fb")
	})

	it("does not hand a lawyer's page a notarization purpose", async () => {
		nav.search = "action=book&purpose=notarization&slot=2026-11-17T02:00:00.000Z"
		renderProvider({ offers: lawyer })
		await waitFor(() => expect(screen.getByTestId("intent")).toHaveTextContent('"purpose":null'))
	})
})
