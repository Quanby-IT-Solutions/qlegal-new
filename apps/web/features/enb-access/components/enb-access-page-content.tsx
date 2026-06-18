"use client"

import * as React from "react"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import { EnbAccessEnpContent } from "./enb-access-enp-content"
import { EnbAccessRequestContent } from "./enb-access-request-content"

export function EnbAccessPageContent() {
	const profileQ = useAuthProfileMeQuery()
	const role = profileQ.data?.role

	if (profileQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading…</p>
	}

	if (role === "enp") {
		return <EnbAccessEnpContent />
	}

	return <EnbAccessRequestContent />
}
