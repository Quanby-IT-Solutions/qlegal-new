import type { Metadata } from "next"

import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { Compliance } from "@/features/home/compliance"
import { ContactUs } from "@/features/home/contact-us"
import { CTA } from "@/features/home/cta"
import { FAQ } from "@/features/home/faq"
import { Features } from "@/features/home/features"
import { Footer } from "@/features/home/footer"
import { Hero } from "@/features/home/hero"

import "@/features/home/landing-brand.css"

import { Navbar } from "@/features/home/navbar"
import { TrustedBy } from "@/features/home/trusted-by"

export const metadata: Metadata = {
	// Use absolute so the root `title.template` ("%s | NotarioPH") does not duplicate the brand.
	title: { absolute: "NotarioPH" },
	description:
		"NotarioPH — Supreme Court-compliant electronic notarization for the Philippines. Online appointments, document signing, notarial registers, and compliance workflows.",
}

export default async function Page() {
	const session = await getSession()
	const user = session?.user ?? null
	const profile = user ? await loadDashboardProfile() : null
	const homeHref = homeHrefForRole(profile?.role)

	return (
		<div className="landing-brand relative min-h-dvh">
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
			<ContactUs />
			<Footer />
		</div>
	)
}
