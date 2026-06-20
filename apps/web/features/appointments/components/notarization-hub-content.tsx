"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type { UserProfile } from "@repo/contracts"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import { AppointmentsContent } from "./appointments-content"

type HubTab = "sessions" | "uploads"

function hubTabFromParam(value: string | null): HubTab {
	return value === "uploads" ? "uploads" : "sessions"
}

export function NotarizationHubContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp"

	const activeTab = hubTabFromParam(searchParams.get("tab"))

	function setActiveTab(tab: HubTab) {
		const params = new URLSearchParams(searchParams.toString())
		if (tab === "sessions") {
			params.delete("tab")
		} else {
			params.set("tab", "uploads")
		}
		const qs = params.toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	const uploadsLabel = isEnp ? "Document reviews" : "Uploads"

	return (
		<Tabs
			value={activeTab}
			onValueChange={value => setActiveTab(value as HubTab)}
			className="w-full space-y-4"
		>
			<TabsList>
				<TabsTrigger value="sessions">Sessions</TabsTrigger>
				<TabsTrigger value="uploads">{uploadsLabel}</TabsTrigger>
			</TabsList>

			<TabsContent value="sessions" className="mt-0">
				<AppointmentsContent />
			</TabsContent>

			<TabsContent value="uploads" className="mt-0">
				<DocumentReviewsContent />
			</TabsContent>
		</Tabs>
	)
}
