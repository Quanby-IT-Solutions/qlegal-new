import { redirect } from "next/navigation"

import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { SiteNavServer } from "@/features/navigation/components/site-nav-server"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"
import { resolveProtectedSession } from "@/services/better-auth/auth-server"

export default async function SiteLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const auth = await resolveProtectedSession()

	if (auth.kind === "unauthenticated") {
		redirect("/")
	}

	const shell = (
		<>
			<SiteNavServer />
			<SiteRealtimeClient />
			<main className="flex flex-1 flex-col">
				<div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
			</main>
		</>
	)

	if (auth.kind === "recoverable") {
		return (
			<div className="flex min-h-screen flex-col">
				<SessionRecoveryShell>{shell}</SessionRecoveryShell>
			</div>
		)
	}

	return <div className="flex min-h-screen flex-col">{shell}</div>
}
