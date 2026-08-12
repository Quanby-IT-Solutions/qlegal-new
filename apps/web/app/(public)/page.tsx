import type { Metadata } from "next"

import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

import "@/features/home/landing-brand.css"

import { Availability } from "@/features/home/availability"
import { ChatbotWidget } from "@/features/home/chatbot/components/chatbot-widget"
// import { Contact } from "@/features/home/contact"
import { CTA } from "@/features/home/cta"
import { DemoVideo } from "@/features/home/demo-video"
import { EnsCommissionAnnouncement } from "@/features/home/ens-commission-announcement"
import { FAQ } from "@/features/home/faq"
import { Features } from "@/features/home/features"
import { FinalCTA } from "@/features/home/final-cta"
import { Footer } from "@/features/home/footer"
import { Hero } from "@/features/home/hero"
import { HowItWorks } from "@/features/home/how-it-works"
import { Navbar } from "@/features/home/navbar"
import { Problem } from "@/features/home/problem"
import { TrustedBy } from "@/features/home/trusted-by"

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
	const profile = user ? await loadDashboardProfile() : null
	const homeHref = homeHrefForRole(profile?.role)

	return (
		<div className="landing-brand relative min-h-dvh">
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
				{/* Time-sensitive ENS commission notice stays near the top while applications
				    are about to open — Quanby-specific; Proof has no equivalent. */}
				<EnsCommissionAnnouncement isLoggedIn={Boolean(user)} />
				<TrustedBy />
				<Problem />
				<HowItWorks />
				<DemoVideo />
				<Features />
				<Availability />
				<CTA />
				<FAQ />
				<FinalCTA isLoggedIn={Boolean(user)} homeHref={homeHref} />
			</main>
			<Footer />
			<ChatbotWidget />
		</div>
	)
}
