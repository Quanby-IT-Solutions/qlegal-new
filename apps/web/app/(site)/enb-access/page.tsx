"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

/**
 * Legacy `/enb-access` route: party requester UI removed.
 * Redirect ENA to admin ENB Access; ENP decide deep-links to Notarial Book; others to dashboard.
 */
export default function EnbAccessRedirectPage() {
	const router = useRouter()
	const searchParams = useSearchParams()
	const profileQ = useAuthProfileMeQuery()
	const role = profileQ.data?.role

	React.useEffect(() => {
		if (profileQ.isPending) return

		const decide = searchParams.get("decide")?.trim()
		const qs = new URLSearchParams()
		if (decide) qs.set("decide", decide)
		const suffix = qs.toString() ? `?${qs.toString()}` : ""

		if (role === "admin" || role === "super_admin") {
			router.replace(`/admin/enb-access${suffix}`)
			return
		}
		if (role === "enp") {
			router.replace(`/registry${suffix}`)
			return
		}
		router.replace("/dashboard")
	}, [profileQ.isPending, role, router, searchParams])

	return <p className="text-muted-foreground p-6 text-sm">Redirecting…</p>
}
