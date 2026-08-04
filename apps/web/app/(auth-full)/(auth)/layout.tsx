import { Suspense } from "react"

import { AuthRoutesShell } from "@/features/auth/components/auth-routes-shell"
import { redirectAuthenticatedFromGuestAuth } from "@/features/auth/server/redirect-authenticated-from-guest-auth"

/** Shared shell for full-page login/register routes. Guest-only — signed-in users are redirected. */
export default async function AuthRoutesLayout({ children }: { children: React.ReactNode }) {
	await redirectAuthenticatedFromGuestAuth()

	return (
		<div className="h-dvh overflow-hidden">
			<Suspense fallback={null}>
				<AuthRoutesShell />
			</Suspense>
			{children}
		</div>
	)
}
