import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { brand } from "@/core/brand/brand"
import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { TalkToSalesContent } from "@/features/home/talk-to-sales-content"

export const metadata: Metadata = {
	title: "Talk to Sales",
	description: `Talk to ${brand.shortName} sales about enterprise notarization, demos, pricing, and integrations.`,
	alternates: { canonical: "/talk-to-sales" },
}

export default async function TalkToSalesPage() {
	const auth = await resolveProtectedSession()

	if (auth.kind === "recoverable") {
		return (
			<SessionRecoveryShell>
				<div className="flex min-h-screen items-center justify-center p-8">
					<p className="text-muted-foreground text-sm">Restoring your session…</p>
				</div>
			</SessionRecoveryShell>
		)
	}

	if (auth.kind === "authenticated") {
		redirect("/qchat?support=sales")
	}

	return <TalkToSalesContent />
}
