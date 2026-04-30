import { redirect } from "next/navigation"

import { getSession } from "@/services/better-auth/auth-server"
import { SiteNavServer } from "@/features/navigation/components/site-nav-server"

export default async function SiteLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const session = await getSession()

	if (!session) {
		redirect("/")
	}

	return (
		<div className="flex min-h-screen flex-col">
			<SiteNavServer />
			<main className="flex flex-1 flex-col">
				<div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
			</main>
		</div>
	)
}
