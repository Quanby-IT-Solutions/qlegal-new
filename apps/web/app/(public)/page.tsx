import type { Metadata } from "next"

import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

import "@/features/home/landing-brand.css"

import { brand, isNotarioPh } from "@/core/brand/brand"
// import { ChatbotWidgetLoader } from "@/features/home/chatbot/components/chatbot-widget-loader"
import { NotieSupportWidget } from "@/features/home/chatbot/components/notie-support-widget"
import { LandingDeferredSections } from "@/features/home/components/landing-deferred-sections"
import { LandingStructuredData } from "@/features/home/components/landing-structured-data"
import { EnsCommissionAnnouncement } from "@/features/home/ens-commission-announcement"
import { FAQ } from "@/features/home/faq"
import { LiveFacilityAnalytics } from "@/features/home/components/live-facility-analytics"
import { Hero } from "@/features/home/hero"
import { Navbar } from "@/features/home/navbar"
import { LandingSmoothScroll } from "@/features/home/ui/landing-smooth-scroll"

const TITLE = `Online Electronic Notarization in the Philippines | ${brand.name}`
const DESCRIPTION =
	"Notarize legal documents online anytime, anywhere in the Philippines. Supreme Court-aligned workflows, verified ENPs, secure identity checks, and sealed digital records."

export const metadata: Metadata = {
	title: { absolute: TITLE },
	description: DESCRIPTION,
	alternates: { canonical: "/" },
	keywords: [
		"electronic notarization Philippines",
		"online notarization",
		"ENP",
		"Electronic Notary Public",
		"e-notarization",
		brand.name,
		"remote notarization",
		"in-person electronic notarization",
	],
	openGraph: {
		type: "website",
		siteName: LANDING_BRAND.name,
		locale: "en_PH",
		title: TITLE,
		description: DESCRIPTION,
		url: "/",
	},
	twitter: {
		card: "summary_large_image",
		title: TITLE,
		description: DESCRIPTION,
	},
	robots: {
		index: true,
		follow: true,
	},
}

export default async function Page() {
	const session = await getSession()
	const user = session?.user ?? null
	const profile = user ? await loadSessionBootstrap() : null
	const homeHref = homeHrefForRole(profile?.role)

	return (
		<LandingSmoothScroll>
			<div className="landing-brand relative min-h-dvh">
				<LandingStructuredData />
				<a
					href="#main"
					className="bg-background focus:ring-ring sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-100 focus:rounded-md focus:border focus:px-4 focus:py-2 focus:ring-2 focus:outline-none"
				>
					Skip to main content
				</a>
				<Navbar
					user={user ? { name: user.name, email: user.email, image: user.image } : null}
					homeHref={homeHref}
					role={profile?.role}
				/>
				<main id="main">
					{/* Wireframe order: hero → ENS announcement → help paths → … */}
					<Hero
						isLoggedIn={Boolean(user)}
						user={user ? { name: user.name, email: user.email, image: user.image } : null}
						homeHref={homeHref}
					/>
					{isNotarioPh ? <LiveFacilityAnalytics /> : null}
					<EnsCommissionAnnouncement isLoggedIn={Boolean(user)} />
					<LandingDeferredSections isLoggedIn={Boolean(user)} homeHref={homeHref} faq={<FAQ />} />
				</main>
				{/* <ChatbotWidgetLoader /> */}
				<NotieSupportWidget />
			</div>
		</LandingSmoothScroll>
	)
}
