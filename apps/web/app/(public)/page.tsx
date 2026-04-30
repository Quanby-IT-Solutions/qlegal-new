import { getSession } from "@/services/better-auth/auth-server"
import { LandingHero } from "@/features/landing/components/landing-hero"

export default async function Home() {
	const session = await getSession()
	const isLoggedIn = !!session

	return <LandingHero isLoggedIn={isLoggedIn} userName={session?.user.name} />
}
