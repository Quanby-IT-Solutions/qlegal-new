import { getSession } from "@/services/better-auth/auth-server"
import { SiteNavServer } from "@/features/navigation/components/site-nav-server"
import { PublicNav } from "@/features/navigation/components/public-nav"

export default async function PublicLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const session = await getSession()
	const user = session
		? { name: session.user.name, email: session.user.email }
		: null

	return (
		<div className="flex min-h-screen flex-col">
			{session ? <SiteNavServer /> : <PublicNav user={user} />}
			<main className="flex flex-1 flex-col">{children}</main>
		</div>
	)
}
