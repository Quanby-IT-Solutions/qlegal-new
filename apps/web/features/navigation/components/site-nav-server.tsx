import { cookies } from "next/headers"

import type { SessionBootstrap } from "@repo/contracts"

import { getSession } from "@/services/better-auth/auth-server"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { SiteNav } from "@/features/navigation/components/site-nav"
import {
	IDENTITY_BANNER_COOKIE,
	isIdentityBannerHidden,
} from "@/features/navigation/lib/identity-banner-preference"
import { siteRoleFromUserProfile } from "@/features/navigation/lib/site-role-from-profile"
import type { SiteRole } from "@/features/navigation/nav-config"

export async function SiteNavServer({ children }: { children?: React.ReactNode }) {
	const session = await getSession()
	const user = session
		? { name: session.user.name, email: session.user.email, image: session.user.image }
		: null

	let profile: SessionBootstrap | null = null
	let role: SiteRole | null = null
	if (session) {
		profile = await loadSessionBootstrap()
		if (profile) {
			role = siteRoleFromUserProfile(profile.role)
		}
	}

	const identityBannerHidden = isIdentityBannerHidden(
		(await cookies()).get(IDENTITY_BANNER_COOKIE)?.value
	)

	return (
		<SiteNav
			user={user}
			role={role}
			profile={profile}
			identityBannerHidden={identityBannerHidden}
		>
			{children}
		</SiteNav>
	)
}
