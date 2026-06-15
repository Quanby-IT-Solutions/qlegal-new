import type { Metadata } from "next"
import { WrenchIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { env } from "@/env"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"

export const metadata: Metadata = {
	title: "Under Maintenance",
	description: "The platform is temporarily unavailable for scheduled maintenance.",
}

// Always render fresh so the page reflects the live kill-switch message.
export const dynamic = "force-dynamic"

const DEFAULT_MESSAGE =
	"We're performing scheduled maintenance and the platform is temporarily unavailable. Please check back shortly — we'll be right back."

function nestApiBase(): string {
	const internal = env.INTERNAL_API_BASE_URL?.replace(/\/$/, "")
	if (internal) return internal
	if (env.NODE_ENV === "development") {
		const proxyOrigin = env.BACKEND_PROXY_ORIGIN?.replace(/\/$/, "") ?? "http://127.0.0.1:3000"
		return `${proxyOrigin}/api`
	}
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

async function loadMaintenanceMessage(): Promise<string> {
	const base = nestApiBase()
	const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
	try {
		const res = await fetch(`${base}/${version}/maintenance/status`, {
			headers: { accept: "application/json" },
			cache: "no-store",
		})
		if (!res.ok) return DEFAULT_MESSAGE
		const data = (await res.json()) as { message?: string | null } | null
		return data?.message?.trim() ? data.message.trim() : DEFAULT_MESSAGE
	} catch {
		return DEFAULT_MESSAGE
	}
}

export default async function MaintenancePage() {
	const message = await loadMaintenanceMessage()

	return (
		<main className="bg-background flex min-h-screen items-center justify-center p-6">
			<Card className="w-full max-w-md text-center">
				<CardHeader className="items-center gap-4">
					<div className="bg-muted text-muted-foreground flex size-16 items-center justify-center rounded-full">
						<HugeiconsIcon icon={WrenchIcon} className="size-8" strokeWidth={2} />
					</div>
					<CardTitle className="text-2xl">Under Maintenance</CardTitle>
					<CardDescription className="text-base">{message}</CardDescription>
				</CardHeader>
				<CardContent>
					<p className="text-muted-foreground text-sm">
						Thank you for your patience. This page will refresh access automatically once
						maintenance is complete.
					</p>
				</CardContent>
			</Card>
		</main>
	)
}
