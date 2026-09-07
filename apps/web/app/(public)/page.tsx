import type { Metadata } from "next"

import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { ChatbotWidgetLoader } from "@/features/home/chatbot/components/chatbot-widget-loader"
import { LandingDeferredSections } from "@/features/home/components/landing-deferred-sections"
import { LandingStructuredData } from "@/features/home/components/landing-structured-data"
import { FAQ } from "@/features/home/faq"
import { FaqStructuredData } from "@/features/home/faq-structured-data"
import { Hero } from "@/features/home/hero"
import { Navbar } from "@/features/home/navbar"

export const metadata: Metadata = {
	title: "Online Notarization Philippines | Electronic Notarial Facility",
	description:
		"Notarize documents online in the Philippines with QLegal. Supreme Court-accredited ENF workflows, verified identity, electronic signing, and sealed records.",
	alternates: { canonical: "/" },
	openGraph: {
		type: "website",
		siteName: "Quanby Legal",
		locale: "en_PH",
		title: "Online Notarization Philippines | Electronic Notarial Facility",
		description:
			"Notarize documents online in the Philippines with QLegal. Supreme Court-accredited ENF workflows, verified identity, electronic signing, and sealed records.",
		url: "/",
	},
}
export default async function Page() {
	const session = await getSession()
	const user = session?.user ?? null
	const profile = user ? await loadSessionBootstrap() : null
	const homeHref = homeHrefForRole(profile?.role)

	return (
		<div className="relative">
			<LandingStructuredData />{" "}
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
	)
}
