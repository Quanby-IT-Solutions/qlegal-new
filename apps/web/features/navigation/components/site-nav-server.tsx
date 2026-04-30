import { getSession } from "@/services/better-auth/auth-server"
import { SiteNav } from "@/features/navigation/components/site-nav"
import type { SiteRole } from "@/features/navigation/nav-config"

export async function SiteNavServer() {
	const session = await getSession()
	const user = session
		? { name: session.user.name, email: session.user.email, image: session.user.image }
		: null
	const rawRole =
		session?.user && "role" in session.user ? (session.user.role as string | undefined) : undefined
	const role: SiteRole | null =
		rawRole === "attorney_enp" || rawRole === "client" || rawRole === "admin" ? rawRole : null

	return <SiteNav user={user} role={role} />
}
