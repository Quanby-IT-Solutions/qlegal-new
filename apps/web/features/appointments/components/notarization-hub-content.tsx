"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type { UserProfile } from "@repo/contracts"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"

import { AppointmentsContent } from "./appointments-content"

type EnpAppointmentsTab = "sessions" | "reviews"

function enpTabFromParam(value: string | null): EnpAppointmentsTab {
	return value === "reviews" || value === "uploads" ? "reviews" : "sessions"
}

export function NotarizationHubContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp" || profile?.role === "attorney_enp"

	const activeTab = enpTabFromParam(searchParams.get("tab"))

	function setActiveTab(tab: EnpAppointmentsTab) {
		const params = new URLSearchParams(searchParams.toString())
		if (tab === "sessions") {
			params.delete("tab")
		} else {
			params.set("tab", "reviews")
		}
		const qs = params.toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading…</p>
	}

	if (!isEnp) {
		return <AppointmentsContent />
	}

	return (
		<Tabs
			value={activeTab}
			onValueChange={value => setActiveTab(value as EnpAppointmentsTab)}
			className="w-full space-y-4"
		>
			<TabsList>
				<TabsTrigger value="sessions">Sessions</TabsTrigger>
				<TabsTrigger value="reviews">Document reviews</TabsTrigger>
			</TabsList>

			<TabsContent value="sessions" className="mt-0">
				<AppointmentsContent />
			</TabsContent>

			<TabsContent value="reviews" className="mt-0">
				<DocumentReviewsContent />
			</TabsContent>
		</Tabs>
	)
}
