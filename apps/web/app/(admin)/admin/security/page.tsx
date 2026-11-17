import type { Metadata } from "next"

import { can } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { EmailMfaCard } from "@/features/settings/components/security/email-mfa-card"
import { PasswordCard } from "@/features/settings/components/security/password-card"
import { SessionsCard } from "@/features/settings/components/security/sessions-card"

export const metadata: Metadata = {
	title: "Security",
}

/** T-008 design §4A: your own password, two-step verification and sessions. */
export default async function AdminSecurityPage() {
	const profile = await loadSessionBootstrap()
	// The admin layout already sent signed-out visitors to /login; a null bootstrap is a timeout.
	if (profile && !can(profile.role, "account.security")) return <AdminForbidden />

	return (
		<div className="space-y-6">
			<PageHeader
				title="Security"
				description="Your password, two-step verification and where you're signed in."
			/>
			<div className="max-w-3xl space-y-6">
				<PasswordCard />
				<EmailMfaCard email={profile?.email ?? "your email"} />
				<SessionsCard />
			</div>
		</div>
	)
}
