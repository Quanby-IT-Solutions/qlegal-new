import { redirect } from "next/navigation"

import { getSession } from "@/services/better-auth/auth-server"
import { AdminSidebar } from "@/features/navigation/components/admin-sidebar"

export default async function AdminLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const session = await getSession()

	if (!session) {
		redirect("/")
	}

	return (
		<div className="flex min-h-screen">
			<AdminSidebar />
			<div className="flex flex-1 flex-col">
				<header className="bg-background flex h-12 items-center border-b px-6">
					<span className="text-muted-foreground text-sm">
						{session.user.name} &mdash; Admin
					</span>
				</header>
				<main className="flex-1 p-6">{children}</main>
			</div>
		</div>
	)
}
