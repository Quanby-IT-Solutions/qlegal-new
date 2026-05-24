import { getSession } from "@/services/better-auth/auth-server"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { LandingHero } from "@/features/landing/components/landing-hero"

export default async function Home() {
	const session = await getSession()
	const isLoggedIn = !!session
	const profile = session ? await loadDashboardProfile() : null

	return (
		<LandingHero
			isLoggedIn={isLoggedIn}
			userName={session?.user.name}
			isAdmin={profile?.role === "admin"}
		/>
	)
}
