import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { DmsDocumentConsent } from "@/features/partner-connect/components/dms-document-consent"

export const metadata = {
	title: "RMS document upload permission",
	robots: { index: false, follow: false },
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params
	const auth = await resolveProtectedSession()
	if (auth.kind === "unauthenticated")
		redirect(`/login?redirect=${encodeURIComponent(`/connect/dms-documents/${id}`)}`)
	const content = <DmsDocumentConsent id={id} />
	return auth.kind === "recoverable" ? (
		<SessionRecoveryShell>{content}</SessionRecoveryShell>
	) : (
		content
	)
}
