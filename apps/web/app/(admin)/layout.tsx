import { redirect } from "next/navigation"

import { AdminSidebar } from "@/features/navigation/components/admin-sidebar"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"

export default async function AdminLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const auth = await resolveProtectedSession()

	if (auth.kind === "unauthenticated") {
		redirect("/")
	}

	if (auth.kind === "recoverable") {
		return (
			<SessionRecoveryShell>
				<div className="flex min-h-screen items-center justify-center p-8">
					<p className="text-muted-foreground text-sm">Restoring admin session…</p>
				</div>
			</SessionRecoveryShell>
		)
	}

	const session = auth.session

	const rawRole =
		"role" in session.user ? (session.user.role as string | undefined) : undefined

	if (rawRole !== "admin") {
		return <AdminForbidden />
	}

	return (
		<div className="flex min-h-screen">
			<AdminSidebar />
			<SiteRealtimeClient />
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
