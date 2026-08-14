import type { Metadata } from "next"

import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { ChatbotWidgetLoader } from "@/features/home/chatbot/components/chatbot-widget-loader"
import { LandingDeferredSections } from "@/features/home/components/landing-deferred-sections"
import { FAQ } from "@/features/home/faq"
import { Hero } from "@/features/home/hero"
import { Navbar } from "@/features/home/navbar"

export const metadata: Metadata = {
	// 57 chars with the "| Quanby Legal" template applied.
	title: "24/7 Electronic Notarization Philippines",
	// 154 chars — benefit + CTA, per the landing-page SEO target.
	description:
		"Notarize legal documents online anytime, anywhere in the Philippines. Supreme Court–aligned workflows, verified identity, and sealed records. Start free.",
	alternates: { canonical: "/" },
	// Next shallow-merges `openGraph`, so the layout's type/siteName/locale are restated here.
	openGraph: {
		type: "website",
		siteName: "Quanby Legal",
		locale: "en_PH",
		title: "24/7 Electronic Notarization in the Philippines | Quanby Legal",
		description:
			"Notarize legal documents online anytime, anywhere in the Philippines. Supreme Court–aligned workflows, verified identity, and sealed records. Start free.",
		url: "/",
	},
}

export default async function Page() {
	const session = await getSession()
	const user = session?.user ?? null
	const profile = user ? await loadDashboardProfile() : null
	const homeHref = homeHrefForRole(profile?.role)

	return (
		<div className="relative">
			<a
				href="#main"
				className="bg-background focus:ring-ring sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-100 focus:rounded-md focus:border focus:px-4 focus:py-2 focus:ring-2 focus:outline-none"
			>
				Skip to main content
			</a>
			<Navbar
				user={user ? { name: user.name, email: user.email, image: user.image } : null}
				homeHref={homeHref}
			/>
			<main id="main">
				{/* Proof-style information order: hero → trust → outcomes → product →
				    platform → credibility → pricing → FAQ → close → contact */}
				<Hero
					isLoggedIn={Boolean(user)}
					user={user ? { name: user.name, email: user.email, image: user.image } : null}
					homeHref={homeHref}
				/>
				<LandingDeferredSections isLoggedIn={Boolean(user)} homeHref={homeHref} faq={<FAQ />} />
			</main>
			<ChatbotWidgetLoader />
		</div>
	)
}
