"use client"

import { Suspense } from "react"
import { usePathname } from "next/navigation"

import { AuthPageClient } from "@/features/auth/components/auth-page-client"

function AuthShell() {
	const pathname = usePathname()
	const mode = pathname?.includes("/register") ? "register" : "login"

	return <AuthPageClient mode={mode} />
}

/** Keeps login/register UI mounted when toggling between /login and /register. */
export default function AuthRoutesLayout({ children }: { children: React.ReactNode }) {
	return (
		<Suspense
			fallback={
				<p className="text-muted-foreground p-8 text-center text-sm">Loading…</p>
			}
		>
			<div className="min-h-dvh">
				<AuthShell />
			</div>
			{/* Page slot required by Next.js; UI lives in the layout shell above. */}
			<div className="hidden" aria-hidden>
				{children}
			</div>
		</Suspense>
	)
}
