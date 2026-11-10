import { permanentRedirect } from "next/navigation"

import { legacyPortalRedirectHref } from "@/features/navigation/lib/portal-route-redirects"

/** Permanent redirect. Templates live at `/templates`. */
export default async function LegalTemplatesRedirect({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	permanentRedirect(legacyPortalRedirectHref("/legal-templates", await searchParams))
}
