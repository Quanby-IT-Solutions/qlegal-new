import { permanentRedirect } from "next/navigation"

import { legacyPortalRedirectHref } from "@/features/navigation/lib/portal-route-redirects"

/** Permanent redirect. Notarized documents live at `/notarized`. */
export default async function SignedRedirect({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	permanentRedirect(legacyPortalRedirectHref("/signed", await searchParams))
}
