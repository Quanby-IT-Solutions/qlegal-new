"use client"

import * as React from "react"

import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"

import {
	directoryPurposeFor,
	juanNotaryoCards,
	type JuanNotaryoCard,
	type JuanNotaryoFilter,
	type JuanNotaryoListMode,
} from "../lib/juannotaryo-directory"
import { useChannelBrand } from "./channel-brand-context"
import { JnImage, NOTARIOPH_ALT } from "./juannotaryo-brand"
import { BackIcon, SearchIcon } from "./juannotaryo-icons"
import { SiteNav, type JuanNotaryoScreen, type PendingBooking } from "./juannotaryo-nav"

const MODES = {
	enp: {
		title: "Notarization",
		sub: "Choose an Electronic Notary Public (ENP) for your documents.",
		cta: "Book Notarization",
		booking: "Notarization",
		avatar: "",
		count: "Electronic Notaries",
		other: {
			to: "lawyers" as const,
			lead: "Need legal advice first?",
			link: "Book a Consultation",
		},
	},
	lawyers: {
		title: "Consultation",
		sub: "Choose a lawyer to talk to about your legal concern.",
		cta: "Book Consultation",
		booking: "Consultation",
		avatar: "g",
		count: "Lawyers",
		other: { to: "enp" as const, lead: "Ready to notarize?", link: "Book a Notarization" },
	},
} as const

const FILTERS: { id: JuanNotaryoFilter; label: string }[] = [
	{ id: "all", label: "All" },
	{ id: "online", label: "Online now" },
	{ id: "remote", label: "Remote sessions" },
]

function ProfessionalCard({
	card,
	index,
	cta,
	avatarClass,
	onBook,
}: {
	card: JuanNotaryoCard
	index: number
	cta: string
	avatarClass: string
	onBook: () => void
}) {
	return (
		<article className="pcard" style={{ "--i": Math.min(index, 12) } as React.CSSProperties}>
			<div className="p-top">
				<div className={`avatar ${avatarClass}`.trim()} aria-hidden="true">
					{card.avatarUrl ? (
						// Directory avatars are user uploads on storage hosts; a plain img avoids the
						// next/image remote-host allow-list.
						// eslint-disable-next-line @next/next/no-img-element
						<img src={card.avatarUrl} alt="" loading="lazy" />
					) : (
						card.initials
					)}
				</div>
				<div>
					<div className="p-name">{card.name}</div>
					<div className="p-sub">
						{card.kind === "enp" ? "Electronic Notary Public" : "Lawyer"}
						{card.location ? ` · ${card.location}` : ""}
					</div>
				</div>
			</div>
			{card.online || card.tags.length > 0 ? (
				<div className="p-tags">
					{card.online ? <span className="tag on">Online now</span> : null}
					{card.tags.map(tag => (
						<span key={tag} className="tag">
							{tag}
						</span>
					))}
				</div>
			) : null}
			<div className="p-meta">
				<div>
					<small>Sessions</small>
					<strong>{card.sessions}</strong>
				</div>
				<div>
					<small>Rating</small>
					{card.rating ? <span className="stars">★ {card.rating}</span> : <strong>New</strong>}
				</div>
			</div>
			<button type="button" className="btn btn-jn" onClick={onBook}>
				{cta}
			</button>
		</article>
	)
}

/** Book a Notarization (ENPs) / Book a Consultation (lawyers), from the live public directory. */
export function JuanNotaryoList({
	mode,
	go,
	onBook,
}: {
	mode: JuanNotaryoListMode
	go: (screen: JuanNotaryoScreen, section?: string) => void
	onBook: (booking: PendingBooking) => void
}) {
	const brand = useChannelBrand()
	const m = MODES[mode]
	const [query, setQuery] = React.useState("")
	const [filter, setFilter] = React.useState<JuanNotaryoFilter>("all")
	const directory = useNotaryDirectoryQuery({ purpose: directoryPurposeFor(mode) })
	const cards = React.useMemo(
		() => juanNotaryoCards(directory.data ?? [], mode, query, filter),
		[directory.data, mode, query, filter]
	)

	return (
		<section className="screen active" id="s-list" aria-label="Choose a professional">
			<SiteNav go={go} />
			<div className="list-chrome">
				<header className="bar m-only">
					<div className="bar-in">
						<button
							type="button"
							className="back"
							aria-label="Back to welcome"
							onClick={() => go("landing")}
						>
							<BackIcon />
						</button>
						<JnImage asset="logo" alt={brand.logoAlt} className="bar-logo" />
						<button type="button" className="link-signin" onClick={() => go("auth")}>
							Sign in
						</button>
					</div>
				</header>
				<div className="lockup">
					<div className="lockup-in">
						{brand.notariophOnly ? (
							<>
								<span className="lk-txt">Powered by</span>
								<span className="pill">
									<JnImage asset="notarioph" alt={NOTARIOPH_ALT} className="np" />
								</span>
							</>
						) : (
							<>
								<span className="lk-txt">
									{brand.name} {brand.partnerKicker.toLowerCase()}
								</span>
								<span className="pill">
									<JnImage asset="partner" alt={brand.partnerAlt} className="jp" />
								</span>
								<span className="lk-txt">and</span>
								<span className="pill">
									<JnImage asset="notarioph" alt={NOTARIOPH_ALT} className="np" />
								</span>
							</>
						)}
					</div>
				</div>
			</div>
			<div className="list-wrap enter">
				<div className="list-head">
					<div>
						<h1>
							Book a <span>{m.title}</span>
						</h1>
						<p>{m.sub}</p>
					</div>
					{directory.isSuccess ? (
						<span className="count d-only">
							{cards.length} {m.count}
						</span>
					) : null}
				</div>
				<div className="list-body">
					<aside className="tools" aria-label="Search and filters">
						<label className="search">
							<SearchIcon />
							<span className="sr-only">Search</span>
							<input
								type="search"
								placeholder="Name, city or field"
								autoComplete="off"
								value={query}
								onChange={event => setQuery(event.target.value)}
							/>
						</label>
						<p className="filt-label d-only">Filter</p>
						{FILTERS.map(f => (
							<button
								key={f.id}
								type="button"
								className="filter"
								aria-pressed={filter === f.id}
								onClick={() => setFilter(f.id)}
							>
								{f.label}
							</button>
						))}
					</aside>
					<div className="list-main">
						{directory.isPending ? (
							<p className="empty jn-show" role="status">
								Loading {m.count.toLowerCase()}…
							</p>
						) : directory.isError ? (
							<p className="empty jn-show" role="alert">
								We couldn’t load the list right now.{" "}
								<button type="button" className="jn-retry" onClick={() => void directory.refetch()}>
									Try again
								</button>
							</p>
						) : (
							<>
								<div className="cards">
									{cards.map((card, index) => (
										<ProfessionalCard
											key={card.id}
											card={card}
											index={index}
											cta={m.cta}
											avatarClass={m.avatar}
											onBook={() =>
												onBook({ label: `${card.name} (${m.booking})`, path: card.bookPath })
											}
										/>
									))}
								</div>
								{cards.length === 0 ? (
									<p className="empty jn-show">
										{query || filter !== "all"
											? "No match. Try another search or filter."
											: `No ${m.count.toLowerCase()} are listed right now. Please check back soon.`}
									</p>
								) : null}
							</>
						)}
						<p className="switch">
							{m.other.lead}{" "}
							<a
								href={`#/${m.other.to}`}
								onClick={event => {
									event.preventDefault()
									go(m.other.to)
								}}
							>
								{m.other.link}
							</a>
						</p>
					</div>
				</div>
			</div>
		</section>
	)
}
