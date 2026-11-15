import type { Metadata } from "next"

import type { VerificationTrailActivity } from "@repo/contracts"

import { QsignVerificationTrailPrint } from "@/features/document-verification/qsign/components/qsign-verification-trail-print"

export const metadata: Metadata = {
	title: "Verification Trail",
	description: "Print-friendly verification trail of a sealed document.",
	robots: { index: false, follow: false },
	referrer: "no-referrer",
}

function first(value: string | string[] | undefined): string | undefined {
	const text = Array.isArray(value) ? value[0] : value
	return text?.trim() || undefined
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const ACTIVITIES = new Set<string>([
	"scan_verified",
	"code_sent",
	"code_valid",
	"code_invalid",
	"access_denied",
	"password_valid",
	"password_invalid",
	"view_setting_changed",
	"trail_exported",
])

/** ENP-only print view of a document's verification trail (the API enforces who may see it). */
export default async function VerificationTrailPrintPage({
	params,
	searchParams,
}: {
	params: Promise<{ code: string }>
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	const [{ code }, query] = await Promise.all([params, searchParams])
	const from = first(query["from"])
	const to = first(query["to"])
	const activity = first(query["activity"])
	return (
		<div className="py-4 sm:py-6 lg:py-8 print:py-0">
			<QsignVerificationTrailPrint
				code={decodeURIComponent(code)}
				filters={{
					activity:
						activity && ACTIVITIES.has(activity)
							? (activity as VerificationTrailActivity)
							: undefined,
					from: from && DAY.test(from) ? from : undefined,
					to: to && DAY.test(to) ? to : undefined,
				}}
			/>
		</div>
	)
}
