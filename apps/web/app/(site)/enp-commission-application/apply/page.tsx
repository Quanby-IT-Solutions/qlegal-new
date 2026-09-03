import type { Metadata, Route } from "next"
import Link from "next/link"

import { PageHeader } from "@/core/components/page-header"
import { buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { resolveModuleAvailability } from "@/features/dashboard/server/module-availability"
import { EnpCommissionApplicationContent } from "@/features/enp-commission-application/components/enp-commission-application-content"

export const metadata: Metadata = {
	title: "Electronic Notarial Commission Application",
	description:
		"Submit your application for an electronic notarial commission to the Electronic Notary Administrator (ENA).",
}

export default async function EnpCommissionApplicationPage() {
	const initialProfile = await loadDashboardProfile()
	const availability = resolveModuleAvailability(initialProfile, "commissionApplicationsModuleEnabled")
	const moduleEnabled = availability === "enabled"
	const availabilityUnknown = availability === "unknown"

	return (
		<div className="w-full space-y-6">
			<PageHeader
				title="Electronic Notarial Commission"
				description={
					moduleEnabled
						? "File your commission application and supporting documents for review by the Electronic Notary Administrator (ENA)."
						: "Commission applications are not open on this platform yet."
				}
				actions={
					<Link
						href={"/dashboard" as Route}
						className={buttonVariants({ variant: "outline", size: "sm" })}
					>
						Back to dashboard
					</Link>
				}
			/>
			{moduleEnabled ? (
				<EnpCommissionApplicationContent initialProfile={initialProfile} />
			) : (
				<Card>
					<CardHeader>
						<CardTitle>{availabilityUnknown ? "We could not load this page" : "Applications not open"}</CardTitle>
						<CardDescription>
							{availabilityUnknown
								? "We could not reach your account just now, so we cannot tell whether applications are open. This is usually temporary — please try again."
								: "The Electronic Notarial Commission application module is currently disabled. You can continue using other notarial features when your commission status allows."}
						</CardDescription>
					</CardHeader>
					<CardContent>
						<Link href={"/dashboard" as Route} className={buttonVariants({ variant: "default" })}>
							Return to dashboard
						</Link>
					</CardContent>
				</Card>
			)}
		</div>
	)
}
