import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { ConsultationDirectoryContent } from "@/features/consultation/components/consultation-directory-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { landingNavItemsForSubpage } from "@/features/home/lib/landing-nav-items"
import { Navbar } from "@/features/home/navbar"

export async function generateMetadata({
	searchParams,
}: {
	searchParams: Promise<{ purpose?: string }>
}): Promise<Metadata> {
	const purpose = (await searchParams).purpose === "notarization" ? "notarization" : "consultation"
	if (purpose === "notarization") {
		return {
			title: "Book a Notary Online | Philippines",
			description: `Find an ENP in the Philippines and book online or in-person electronic notarization through ${brand.shortName}.`,
			alternates: { canonical: "/consultation?purpose=notarization" },
		}
	}
	return {
		title: "Book a Lawyer Consultation Online | Philippines",
		description: `Find lawyers in the Philippines, see their open schedules, and book a remote consultation through ${brand.shortName}.`,
		alternates: { canonical: "/consultation" },
	}
}

export default async function ConsultationPage({
	searchParams,
}: {
	searchParams: Promise<{ purpose?: string }>
}) {
	const purpose = (await searchParams).purpose === "notarization" ? "notarization" : "consultation"
	const session = await getSession()
	const user = session?.user ?? null
	const profile = user ? await loadSessionBootstrap() : null

	return (
		<div className="bg-muted/30 min-h-dvh">
			<Navbar
				user={user ? { name: user.name, email: user.email, image: user.image } : null}
				homeHref={homeHrefForRole(profile?.role)}
				role={profile?.role}
				items={landingNavItemsForSubpage()}
			/>
			<ConsultationDirectoryContent key={purpose} isLoggedIn={Boolean(user)} purpose={purpose} />
		</div>
	)
}
