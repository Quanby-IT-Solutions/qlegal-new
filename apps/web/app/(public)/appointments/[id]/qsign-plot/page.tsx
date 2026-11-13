import { Suspense } from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { Spinner } from "@/core/components/ui/spinner"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { QsignMeetingPlotPage } from "@/features/qsign-signing/components/qsign-meeting-plot-page"
import { resolveProtectedSession } from "@/services/better-auth/auth-server"

export const metadata: Metadata = {
	title: "Place signature fields",
	robots: { index: false, follow: false },
}

export default async function AppointmentQsignPlotPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	const { id } = await params
	const query = await searchParams
	const qs = new URLSearchParams()
	for (const [key, value] of Object.entries(query)) {
		if (typeof value === "string" && value.trim()) qs.set(key, value)
		else if (Array.isArray(value) && value[0]) qs.set(key, value[0])
	}
	const nextPath = `/appointments/${encodeURIComponent(id)}/qsign-plot${
		qs.size > 0 ? `?${qs.toString()}` : ""
	}`

	const auth = await resolveProtectedSession()
	if (auth.kind === "unauthenticated") {
		redirect(`/login?next=${encodeURIComponent(nextPath)}`)
	}

	const content = (
		<Suspense
			fallback={
				<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
					<Spinner />
					Loading…
				</div>
			}
		>
			<QsignMeetingPlotPage meetingId={id} />
		</Suspense>
	)

	return auth.kind === "recoverable" ? (
		<SessionRecoveryShell>{content}</SessionRecoveryShell>
	) : (
		content
	)
}
