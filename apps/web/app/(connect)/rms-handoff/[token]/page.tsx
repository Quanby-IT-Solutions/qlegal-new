import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Continue RMS document upload",
	robots: { index: false, follow: false },
	referrer: "no-referrer",
}

export default async function RmsHandoffPage({ params }: { params: Promise<{ token: string }> }) {
	const { token } = await params
	if (!/^qlh_[A-Za-z0-9_-]{43}$/.test(token)) redirect("/transactions")
	const returnTo = `/rms-handoff/${encodeURIComponent(token)}`
	const auth = await resolveProtectedSession()
	if (auth.kind === "unauthenticated") redirect(`/login?redirect=${encodeURIComponent(returnTo)}`)
	const bootstrap = await loadSessionBootstrap()
	if (bootstrap?.role === "secretary")
		redirect(`/secretary/requests/create?rmsHandoff=${encodeURIComponent(token)}`)
	redirect(`/transactions?rmsHandoff=${encodeURIComponent(token)}`)
}
