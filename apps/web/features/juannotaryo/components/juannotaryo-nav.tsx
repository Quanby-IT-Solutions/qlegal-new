"use client"

import type { Route } from "next"
import Link from "next/link"

import { useChannelBrand } from "./channel-brand-context"
import { JnImage } from "./juannotaryo-brand"

export type JuanNotaryoScreen = "landing" | "enp" | "lawyers" | "auth"

/** A booking the visitor started before signing in: who, and where to land afterwards. */
export type PendingBooking = { label: string; path: string }

export const HELP_HREF = "/#faqs" as Route
export const FOR_ENPS_HREF = "/enp-partner-network" as Route

export function SignInButton({ onClick }: { onClick: () => void }) {
	const brand = useChannelBrand()
	return (
		<button
			type="button"
			className="jn-signin"
			onClick={onClick}
			aria-label={`Sign in or sign up to ${brand.name}`}
		>
			<JnImage asset="mark" alt="" />
			<span>
				<b>{brand.nameLead}</b>
				{brand.nameAccent ? <em>{brand.nameAccent}</em> : null} · Sign in / Sign up
			</span>
		</button>
	)
}

export function SiteNav({ go }: { go: (screen: JuanNotaryoScreen, section?: string) => void }) {
	const brand = useChannelBrand()
	return (
		<header className="site-nav d-only">
			<div className="site-nav-in">
				<a
					className="brand"
					href="#/landing"
					onClick={event => {
						event.preventDefault()
						go("landing")
					}}
				>
					<JnImage asset="logo" alt={brand.logoAlt} priority />
				</a>
				<nav className="nav-links" aria-label="Primary">
					<a
						href="#/landing?section=how"
						onClick={event => {
							event.preventDefault()
							go("landing", "how")
						}}
					>
						How it works
					</a>
					<Link href={FOR_ENPS_HREF}>For ENPs</Link>
					<Link href={HELP_HREF}>Help</Link>
				</nav>
				<SignInButton onClick={() => go("auth")} />
			</div>
		</header>
	)
}
