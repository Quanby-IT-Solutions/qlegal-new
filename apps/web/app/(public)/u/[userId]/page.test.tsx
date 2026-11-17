import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import PublicProfilePage, { generateMetadata } from "./page"

const state = vi.hoisted(() => ({
	load: { status: "not-found" } as unknown,
	session: null as null | { user: { id: string; name: string; email: string; image: null } },
}))

class NotFoundError extends Error {}
vi.mock("next/navigation", () => ({
	notFound: () => {
		throw new NotFoundError("NEXT_NOT_FOUND")
	},
	useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
	usePathname: () => "/u/enp_1",
	useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/features/public-profile/server/load-public-profile", () => ({
	loadPublicProfile: async () => state.load,
}))
vi.mock("@/services/better-auth/auth-server", () => ({ getSession: async () => state.session }))
vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: async () => ({ role: "client" }),
}))
vi.mock("@/features/home/navbar", () => ({ Navbar: () => <nav data-testid="navbar" /> }))
vi.mock("@/features/public-profile/components/public-profile-header", () => ({
	PublicProfileHeader: ({
		profile,
		isOwner,
	}: {
		profile: { displayName: string }
		isOwner: boolean
	}) => <header data-owner={String(isOwner)}>{profile.displayName}</header>,
}))
vi.mock("@/features/public-profile/components/public-profile-about", () => ({
	PublicProfileAbout: ({ bionote }: { bionote: string | null }) => <section>{bionote}</section>,
}))
vi.mock("@/features/public-profile/components/public-profile-booking", () => ({
	PublicProfileBooking: ({
		initialPurpose,
		isOwner,
	}: {
		initialPurpose: string
		isOwner: boolean
	}) => <section data-purpose={initialPurpose} data-owner={String(isOwner)} />,
}))
vi.mock("@/features/public-profile/components/public-profile-intent-provider", () => ({
	PublicProfileIntentProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

const profile = {
	id: "enp_1",
	displayName: "Atty. Ana Cruz",
	kind: "enp",
	photoUrl: null,
	city: "Makati",
	bionote: "About me",
	offers: { notarization: true, consultation: true },
	commission: { validUntil: "2027-03-31T00:00:00.000Z" },
	isOnline: false,
}

const props = (userId = "enp_1", purpose?: string) => ({
	params: Promise.resolve({ userId }),
	searchParams: Promise.resolve({ purpose }),
})

describe("/u/[userId] page", () => {
	beforeEach(() => {
		state.load = { status: "ok", profile }
		state.session = null
	})

	it("is a 404 for every case with no page, and the metadata gives nothing away", async () => {
		state.load = { status: "not-found" }
		await expect(PublicProfilePage(props("nobody"))).rejects.toBeInstanceOf(NotFoundError)
		const meta = await generateMetadata(props("nobody"))
		expect(meta.title).toBe("Page not available")
		expect(meta.robots).toEqual({ index: false, follow: false })
		expect(JSON.stringify(meta)).not.toMatch(/Cruz|enp_1/)
	})

	it("shows a friendly noindex state when the backend rate limits this visitor, not a 404 or 500", async () => {
		state.load = { status: "rate-limited" }
		const html = renderToStaticMarkup(await PublicProfilePage(props("enp_1")))
		expect(html).toContain("Too many requests, try again shortly.")
		expect(html).toContain('href="/u/enp_1"')
		expect(html).not.toContain("This page isn&#x27;t available")
		const meta = await generateMetadata(props("enp_1"))
		expect(meta.title).toBe("Too many requests")
		expect(meta.robots).toEqual({ index: false, follow: false })
	})

	it("renders an ENP with Notarization as the default purpose", async () => {
		const html = renderToStaticMarkup(await PublicProfilePage(props()))
		expect(html).toContain("Atty. Ana Cruz")
		expect(html).toContain('data-purpose="notarization"')
		expect(html).not.toContain("This is your public page")
	})

	it("follows ?purpose=consultation, and ignores one that is not offered", async () => {
		expect(renderToStaticMarkup(await PublicProfilePage(props("enp_1", "consultation")))).toContain(
			'data-purpose="consultation"'
		)
		state.load = {
			status: "ok",
			profile: {
				...profile,
				kind: "lawyer",
				commission: null,
				offers: { notarization: false, consultation: true },
			},
		}
		expect(renderToStaticMarkup(await PublicProfilePage(props("enp_1", "notarization")))).toContain(
			'data-purpose="consultation"'
		)
	})

	it("serves a firm-member ENP's page to a guest and to a signed-in client alike", async () => {
		// The profile endpoint answers 200 for an ENP on a personal org even when firmSubOrgId is
		// set. The page adds no firm branch; firm-context clients are refused inside the booking
		// card (see public-profile-booking.test.tsx), not here.
		state.load = { status: "ok", profile: { ...profile, id: "firm_member_enp" } }
		const guest = renderToStaticMarkup(await PublicProfilePage(props("firm_member_enp")))
		state.session = { user: { id: "client_9", name: "Cy", email: "cy@x.test", image: null } }
		const client = renderToStaticMarkup(await PublicProfilePage(props("firm_member_enp")))
		for (const html of [guest, client]) {
			expect(html).toContain("Atty. Ana Cruz")
			expect(html).toContain('data-owner="false"')
			expect(html).not.toContain("This is your public page")
		}
	})

	it("shows the owner banner on your own page", async () => {
		state.session = { user: { id: "enp_1", name: "Ana", email: "ana@x.test", image: null } }
		const html = renderToStaticMarkup(await PublicProfilePage(props()))
		expect(html).toContain("This is your public page")
		expect(html).toContain('data-owner="true"')
	})

	it("does not treat another signed-in user as the owner", async () => {
		state.session = { user: { id: "client_9", name: "Cy", email: "cy@x.test", image: null } }
		const html = renderToStaticMarkup(await PublicProfilePage(props()))
		expect(html).not.toContain("This is your public page")
		expect(html).toContain('data-owner="false"')
	})

	it("gives the page real metadata: canonical without a query, OG and Twitter, no fee or email", async () => {
		const meta = await generateMetadata(props())
		expect(meta.title).toContain("Atty. Ana Cruz")
		expect(meta.alternates?.canonical).toBe("/u/enp_1")
		expect(meta.openGraph).toMatchObject({ url: "/u/enp_1" })
		expect(meta.twitter).toMatchObject({ card: "summary_large_image" })
		expect(JSON.stringify(meta)).not.toMatch(/@|₱|fee/i)
	})
})
