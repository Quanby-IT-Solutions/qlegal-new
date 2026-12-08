import Link from "next/link"
import { UserSearch01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { Card } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { getSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { landingNavItemsForSubpage } from "@/features/home/lib/landing-nav-items"
import { Navbar } from "@/features/home/navbar"

/**
 * The one page for every "no page" outcome: unknown or malformed id, deleted account, firm ENP,
 * course incomplete, offers nothing. It never says which.
 */
export default async function PublicProfileNotFound() {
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
			<main className="mx-auto w-full max-w-xl px-4 pt-32 pb-16 sm:px-6">
				<Card className="items-center gap-4 px-6 py-10 text-center">
					<div className="bg-muted text-muted-foreground flex size-14 items-center justify-center rounded-2xl">
						<HugeiconsIcon icon={UserSearch01Icon} size={28} aria-hidden="true" />
					</div>
					<h1 className="text-xl font-bold">This page isn&apos;t available</h1>
					<p className="text-muted-foreground max-w-sm text-sm">
						The link may be wrong, or this professional doesn&apos;t have a public page. You can
						still find a lawyer or notary and book online.
					</p>
					<div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
						<Link href="/consultation" className={cn(buttonVariants(), "h-11 px-5")}>
							Find a professional
						</Link>
						<Link href="/" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}>
							Go to home
						</Link>
					</div>
				</Card>
			</main>
		</div>
	)
}
