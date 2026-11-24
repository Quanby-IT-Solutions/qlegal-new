import { permanentRedirect } from "next/navigation"

import { legacyPortalRedirectHref } from "@/features/navigation/lib/portal-route-redirects"

/** Permanent redirect. The Transactions screen lives at `/transactions`. */
export default async function BookAppointmentsRedirect({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	permanentRedirect(legacyPortalRedirectHref("/book-appointments", await searchParams))
}
