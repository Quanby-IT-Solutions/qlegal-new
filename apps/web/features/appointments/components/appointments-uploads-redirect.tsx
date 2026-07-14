"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter, useSearchParams } from "next/navigation"

import type { UserProfile } from "@repo/contracts"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	bookAppointmentHref,
	bookAppointmentTabFromParam,
} from "@/features/notary-directory/lib/book-appointment-tabs"

/**
 * Principals no longer have a standalone Appointments sidebar entry — the hub
 * lives under Book Appointment (`/find-notary`). Redirect list-page visits.
 */
export function AppointmentsUploadsRedirect() {
	const router = useRouter()
	const searchParams = useSearchParams()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined

	React.useEffect(() => {
		if (profileQ.isLoading) return

		const isEnp = profile?.role === "enp"
		const isWitness = profile?.role === "witness"
		if (isEnp || isWitness) {
			if (searchParams.get("tab") === "uploads") {
				router.replace("/appointments" as Route)
			}
			return
		}

		const tabParam = searchParams.get("tab")
		if (tabParam === "uploads") {
			router.replace(bookAppointmentHref("uploads") as Route)
			return
		}

		const tab = bookAppointmentTabFromParam(
			tabParam === "sessions" || tabParam === "reviews" || tabParam === "quicksign"
				? "appointments"
				: tabParam
		)
		router.replace(
			bookAppointmentHref(tab === "uploads" ? "appointments" : tab) as Route
		)
	}, [profile?.role, profileQ.isLoading, router, searchParams])

	return null
}
