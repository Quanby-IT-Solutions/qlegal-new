"use client"

import type { JSX } from "react"
import dynamic from "next/dynamic"

import type { LandingAccountUser } from "@/features/home/landing-account-menu"

type LandingHomeHref = "/admin" | "/dashboard" | "/secretary"

const LandingAccountMenu = dynamic(
	() => import("@/features/home/landing-account-menu").then(mod => mod.LandingAccountMenu),
	{ ssr: false, loading: () => <div className="size-9" aria-hidden /> }
)

export function LandingAccountMenuLoader({
	user,
	homeHref,
}: {
	user: LandingAccountUser
	homeHref: LandingHomeHref
}): JSX.Element {
	return <LandingAccountMenu user={user} homeHref={homeHref} />
}
