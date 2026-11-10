import { permanentRedirect } from "next/navigation"

import { legacyPortalRedirectHref } from "@/features/navigation/lib/portal-route-redirects"

/**
 * Permanent redirect. QChat lives at `/qchat`.
 * Staff inboxes (`/admin/messages` and the other role routes) are unchanged;
 * `/qchat` still forwards those roles onward.
 */
export default async function MessagesRedirect({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	permanentRedirect(legacyPortalRedirectHref("/messages", await searchParams))
}
