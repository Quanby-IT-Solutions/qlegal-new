import type { Metadata } from "next"

import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

import "@/features/home/landing-brand.css"

import { ChatbotWidgetLoader } from "@/features/home/chatbot/components/chatbot-widget-loader"
import { LandingDeferredSections } from "@/features/home/components/landing-deferred-sections"
import { LandingStructuredData } from "@/features/home/components/landing-structured-data"
import { FAQ } from "@/features/home/faq"
import { FaqStructuredData } from "@/features/home/faq-structured-data"
import { Hero } from "@/features/home/hero"
import { Navbar } from "@/features/home/navbar"
import { LandingSmoothScroll } from "@/features/home/ui/landing-smooth-scroll"

export const metadata: Metadata = {
	title: { absolute: "NotarioPH" },
	description:
		"NotarioPH — Supreme Court-compliant electronic notarization for the Philippines. Online appointments, document signing, notarial registers, and compliance workflows.",
	alternates: { canonical: "/" },
	openGraph: {
		type: "website",
		siteName: LANDING_BRAND.name,
		locale: "en_PH",
		title: "24/7 Electronic Notarization in the Philippines | NotarioPH",
		description:
			"Notarize legal documents online anytime, anywhere in the Philippines. Supreme Court–aligned workflows, verified identity, and sealed records. Start free.",
		url: "/",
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
				<FaqStructuredData />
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
				    platform → credibility → FAQ → close → contact */}
					<Hero
						isLoggedIn={Boolean(user)}
						user={user ? { name: user.name, email: user.email, image: user.image } : null}
						homeHref={homeHref}
					/>
					<LandingDeferredSections isLoggedIn={Boolean(user)} homeHref={homeHref} faq={<FAQ />} />
				</main>
				<ChatbotWidgetLoader />
			</div>
		</LandingSmoothScroll>
	)
}
