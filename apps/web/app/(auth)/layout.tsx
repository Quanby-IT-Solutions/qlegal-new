import Link from "next/link"

import { Logo } from "@/core/components/logo"
import { getSession } from "@/services/better-auth/auth-server"
import { SiteNavServer } from "@/features/navigation/components/site-nav-server"

export default async function AuthLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const session = await getSession()

	return (
		<div className="bg-background relative flex min-h-screen flex-col">
			{session && <SiteNavServer />}
			<div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-10">
				<header className="flex flex-col gap-4 text-center">
					<Logo href="/" className="self-center" />
					<p className="text-muted-foreground">
						Sign in with Google to access qLegal.
					</p>
					<div className="flex flex-wrap items-center justify-center gap-2 text-sm">
						<Link
							className="text-muted-foreground underline-offset-4 hover:underline"
							href="/session"
						>
							Session Debugger
						</Link>
					</div>
				</header>
				<main className="flex flex-1 flex-col">{children}</main>
			</div>
		</div>
	)
}
