import { Suspense } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { brand } from "@/core/brand/brand"
import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { landingNavItemsForSubpage } from "@/features/home/lib/landing-nav-items"
import { Navbar } from "@/features/home/navbar"
import { PublicProfileAbout } from "@/features/public-profile/components/public-profile-about"
import { PublicProfileBooking } from "@/features/public-profile/components/public-profile-booking"
import { PublicProfileFreshness } from "@/features/public-profile/components/public-profile-freshness"
import { PublicProfileHeader } from "@/features/public-profile/components/public-profile-header"
import { PublicProfileIntentProvider } from "@/features/public-profile/components/public-profile-intent-provider"
import { PublicProfileRateLimited } from "@/features/public-profile/components/public-profile-rate-limited"
import {
	publicProfilePath,
	resolvePublicProfilePurpose,
} from "@/features/public-profile/lib/public-profile-links"
import { loadPublicProfile } from "@/features/public-profile/server/load-public-profile"

type PageProps = {
	params: Promise<{ userId: string }>
	searchParams: Promise<{ purpose?: string | string[] }>
}

/** Same page, no reason, for every case with no page: the metadata is as blank as the body. */
const NOT_AVAILABLE_METADATA: Metadata = {
	title: "Page not available",
	robots: { index: false, follow: false },
}

const RATE_LIMITED_METADATA: Metadata = {
	title: "Too many requests",
	robots: { index: false, follow: false },
}

export async function generateMetadata({ params }: Pick<PageProps, "params">): Promise<Metadata> {
	const { userId } = await params
	const loaded = await loadPublicProfile(userId)
	if (loaded.status === "rate-limited") return RATE_LIMITED_METADATA
	if (loaded.status !== "ok") return NOT_AVAILABLE_METADATA
	const { profile } = loaded
	const role = profile.kind === "enp" ? "Electronic Notary Public" : "Lawyer"
	const title = `${profile.displayName} | ${role} in the Philippines`
	const description = `Book ${profile.kind === "enp" ? "online notarization and consultation" : "an online consultation"} with ${profile.displayName} through ${brand.shortName}.`
	const path = publicProfilePath(profile.id)
	return {
		title,
		description,
		alternates: { canonical: path },
		openGraph: { title, description, url: path, type: "profile" },
		twitter: { card: "summary_large_image", title, description },
	}
}

export default async function PublicProfilePage({ params, searchParams }: PageProps) {
	const { userId } = await params
	const loaded = await loadPublicProfile(userId)
	if (loaded.status === "not-found") notFound()

	const session = await getSession()
	const user = session?.user ?? null
	const sessionProfile = user ? await loadSessionBootstrap() : null
	const navbar = (
		<Navbar
			user={user ? { name: user.name, email: user.email, image: user.image } : null}
			homeHref={homeHrefForRole(sessionProfile?.role)}
			role={sessionProfile?.role}
			items={landingNavItemsForSubpage()}
		/>
	)

	// The backend refused this address. A page can not set a 429 status from a render, so this is
	// a friendly noindex state (see `generateMetadata`), never a 500.
	if (loaded.status === "rate-limited") {
		return (
			<div className="bg-muted/30 min-h-dvh">
				{navbar}
				<PublicProfileRateLimited retryHref={publicProfilePath(userId)} />
			</div>
		)
	}
	const { profile } = loaded

	const requested = (await searchParams).purpose
	const initialPurpose = resolvePublicProfilePurpose(
		profile.offers,
		Array.isArray(requested) ? requested[0] : requested
	)

	const isOwner = Boolean(user) && user?.id === profile.id

	return (
		<div className="bg-muted/30 min-h-dvh">
			{navbar}
			<main className="mx-auto w-full max-w-[1080px] space-y-5 px-4 pt-28 pb-16 sm:px-6">
				<PublicProfileFreshness />
				{isOwner ? (
					<p
						role="status"
						className="bg-card text-foreground ring-foreground/10 rounded-xl px-4 py-3 text-sm ring-1"
					>
						This is your public page. This is what everyone sees.
					</p>
				) : null}
				<Suspense fallback={null}>
					<PublicProfileIntentProvider
						offers={profile.offers}
						isLoggedIn={Boolean(user)}
						isOwner={isOwner}
					>
						<PublicProfileHeader profile={profile} isLoggedIn={Boolean(user)} isOwner={isOwner} />
						<div className="grid gap-5 md:grid-cols-[340px_minmax(0,1fr)]">
							<PublicProfileAbout bionote={profile.bionote} />
							<PublicProfileBooking
								profile={{
									id: profile.id,
									displayName: profile.displayName,
									offers: profile.offers,
								}}
								initialPurpose={initialPurpose}
								isLoggedIn={Boolean(user)}
								isOwner={isOwner}
							/>
						</div>
					</PublicProfileIntentProvider>
				</Suspense>
			</main>
		</div>
	)
}
