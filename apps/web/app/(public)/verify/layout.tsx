import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { Footer } from "@/features/home/footer"
import type { NavbarItem } from "@/features/home/lib/landing-nav-items"
import { Navbar } from "@/features/home/navbar"

import "@/features/home/landing-brand.css"

const verifyNavItems: NavbarItem[] = [
	{ label: "Home", href: "/" },
	{ label: "Verify document", href: "/verify/document" },
	{ label: "Verify certificate", href: "/verify" },
	{ label: "ENP commission", href: "/verify/enp-commission" },
]

export default async function VerifyLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const session = await getSession()
	const user = session?.user ?? null
	const profile = user ? await loadSessionBootstrap() : null
	const homeHref = homeHrefForRole(profile?.role)

	return (
		<div className="landing-brand relative min-h-screen">
			<Navbar
				user={user ? { name: user.name, email: user.email, image: user.image } : null}
				homeHref={homeHref}
				items={verifyNavItems}
			/>
			<main className="pt-20 pb-12 sm:pb-14 lg:pb-16">
				<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">{children}</div>
			</main>
			<Footer />
		</div>
	)
}
