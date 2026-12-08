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
			{/* Chrome is left off printouts ("Print verification details"). */}
			<div className="print:hidden">
				<Navbar
					user={user ? { name: user.name, email: user.email, image: user.image } : null}
					homeHref={homeHref}
					role={profile?.role}
					items={verifyNavItems}
				/>
			</div>
			<main className="pt-20 pb-12 sm:pb-14 lg:pb-16 print:pt-0 print:pb-0">
				{/* Width + padding ladder must track `Navbar`'s <nav> (and the landing Hero),
				    or the header sits wider than the content under it from `xl` up. */}
				<div className="mx-auto w-full max-w-7xl px-4 min-[1920px]:max-w-[112rem] min-[2560px]:max-w-[min(160rem,92vw)] sm:px-6 lg:px-8 xl:max-w-[88rem] xl:px-10 2xl:max-w-[100rem] 2xl:px-12">
					{children}
				</div>
			</main>
			<div className="print:hidden">
				<Footer />
			</div>
		</div>
	)
}
