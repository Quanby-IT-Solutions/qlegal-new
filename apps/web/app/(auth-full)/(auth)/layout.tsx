import { Suspense } from "react"

import { AuthRoutesShell } from "@/features/auth/components/auth-routes-shell"

/** Shared shell for full-page login/register routes. */
export default function AuthRoutesLayout({ children }: { children: React.ReactNode }) {
	return (
		<div className="h-dvh overflow-hidden">
			<Suspense fallback={null}>
				<AuthRoutesShell />
			</Suspense>
			{children}
		</div>
	)
}
