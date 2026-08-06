import type { Route } from "next"
import Link from "next/link"

import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { Footer } from "@/features/home/footer"
import { Navbar, type NavbarItem } from "@/features/home/navbar"
import { getSession } from "@/services/better-auth/auth-server"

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
	const profile = user ? await loadDashboardProfile() : null
	const homeHref = homeHrefForRole(profile?.role)

	return (
		<div className="relative min-h-screen">
			<Navbar
				user={user ? { name: user.name, email: user.email, image: user.image } : null}
				homeHref={homeHref}
				items={verifyNavItems}
			/>
			<main className="pt-20 pb-12 sm:pb-14 lg:pb-16">
				<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
					<Link
						href={"/" as Route}
						className="text-muted-foreground hover:text-foreground inline-flex text-sm font-medium underline-offset-4 hover:underline"
					>
						Back to home
					</Link>
					{children}
				</div>
			</main>
			<Footer />
		</div>
	)
}
