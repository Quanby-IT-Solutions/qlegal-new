"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"

import type { UserProfile } from "@repo/contracts"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

export function AppointmentsUploadsRedirect() {
	const router = useRouter()
	const searchParams = useSearchParams()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined

	React.useEffect(() => {
		if (searchParams.get("tab") !== "uploads") return
		if (profileQ.isLoading) return

		const isEnp = profile?.role === "enp" || profile?.role === "attorney_enp"
		const destination = isEnp ? "/appointments?tab=reviews" : "/find-notary"
		router.replace(destination)
	}, [profile?.role, profileQ.isLoading, router, searchParams])

	return null
}
