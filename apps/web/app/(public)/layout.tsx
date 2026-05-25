import { getSession } from "@/services/better-auth/auth-server"
import { PublicNav } from "@/features/navigation/components/public-nav"
import { SiteNavServer } from "@/features/navigation/components/site-nav-server"

export default async function PublicLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const session = await getSession()
	const user = session ? { name: session.user.name, email: session.user.email } : null

	if (session) {
		return <SiteNavServer>{children}</SiteNavServer>
	}

	return (
		<div className="flex min-h-screen flex-col">
			<PublicNav user={user} />
			<main className="flex flex-1 flex-col">{children}</main>
		</div>
	)
}
