import type { Metadata } from "next"

import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { Compliance } from "@/features/home/compliance"
import { CTA } from "@/features/home/cta"
import { FAQ } from "@/features/home/faq"
import { Features } from "@/features/home/features"
import { Footer } from "@/features/home/footer"
import { Hero } from "@/features/home/hero"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { Navbar } from "@/features/home/navbar"
import { TrustedBy } from "@/features/home/trusted-by"

export const metadata: Metadata = {
	title: `${LANDING_BRAND.name} | Electronic Notarization`,
	description: `${LANDING_BRAND.fullName} provides secure electronic notarization, document review, signing, and notarial registry workflows.`,
}

export default async function Page() {
	const session = await getSession()
	const user = session?.user ?? null
	const profile = user ? await loadDashboardProfile() : null
	const homeHref = homeHrefForRole(profile?.role)

	return (
		<div className="landing-gorriceta font-poppins relative bg-background text-foreground">
			<Navbar
				user={user ? { name: user.name, email: user.email, image: user.image } : null}
				homeHref={homeHref}
			/>
			<Hero
				isLoggedIn={Boolean(user)}
				user={user ? { name: user.name, email: user.email, image: user.image } : null}
				homeHref={homeHref}
			/>
			<TrustedBy />
			<Features />
			<Compliance />
			<CTA />
			<FAQ />
			<Footer />
		</div>
	)
}
