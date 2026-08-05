import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { EMAIL_MFA_TEMPORARILY_DISABLED } from "@repo/auth/mfa-gate"

import { getSession, resolveProtectedSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { Compliance } from "@/features/home/compliance"
import { Contact } from "@/features/home/contact"
import { CTA } from "@/features/home/cta"
import { EnsCommissionAnnouncement } from "@/features/home/ens-commission-announcement"
import { FAQ } from "@/features/home/faq"
import { Features } from "@/features/home/features"
import { Footer } from "@/features/home/footer"
import { Hero } from "@/features/home/hero"
import { Navbar } from "@/features/home/navbar"
import { TrustedBy } from "@/features/home/trusted-by"

export const metadata: Metadata = {
	title: "24/7 Notarization Platform",
	description:
		"Quanby Legal provides secure electronic notarization, document review, signing, and notarial registry workflows.",
}

export default async function Page() {
	// Better Auth cookie may exist before MFA — send known-pending sessions to `/mfa`.
	const auth = await resolveProtectedSession()
	if (!EMAIL_MFA_TEMPORARILY_DISABLED && auth.kind === "authenticated") {
		const mfa = await loadEmailMfaStatus()
		if (mfa?.mfaVerified === false) {
			redirect("/mfa")
		}
	}

	// getSession is MFA-gated: null until the 6-digit login code succeeds.
	const session = await getSession()
	const user = session?.user ?? null
	const profile = user ? await loadDashboardProfile() : null
	const homeHref = homeHrefForRole(profile?.role)
	const landingUser = user ? { name: user.name, email: user.email, image: user.image } : null

	return (
		<div className="relative">
			<Navbar user={landingUser} homeHref={homeHref} />
			<Hero isLoggedIn={Boolean(user)} user={landingUser} homeHref={homeHref} />
			<EnsCommissionAnnouncement isLoggedIn={Boolean(user)} />
			<CTA />
			<Features />
			<Compliance />
			<TrustedBy />
			<Contact />
			<FAQ />
			<Footer />
		</div>
	)
}
