import {
	signingPartyDisplayName,
	storedSigningPartyRole,
	type DocumentSigningDetails,
	type ParticipantsTimelineEntry,
} from "@repo/contracts"

export type TimelineAppearance = "in_person" | "remote"
export type TimelineSessionMode = "remote" | "in_person" | "hybrid"

export type TimelineReviewFile = {
	fileObjectId: string
	displayName: string | null
	notarizationMode?: TimelineSessionMode | null
	quicksignProjectId?: string | null
	clientSigningDetails: DocumentSigningDetails | null
}

export type TimelineHybridParticipant = {
	email: string
	role: "principal" | "witness"
	appearanceMode: TimelineAppearance
}

export type TimelineReviewInput = {
	id: string
	appointmentPurpose?: string | null
	sessionMode: TimelineSessionMode
	clientAppearanceMode: TimelineAppearance | null
	hybridParticipants: TimelineHybridParticipant[]
	clientId: string
	clientName: string
	clientEmail: string | null
	enpId: string | null
	enpName: string | null
	appointmentIds: string[]
	files: TimelineReviewFile[]
}

export type TimelineJoinEvent = {
	appointmentId: string
	userId: string
	joinedAt: Date
}

export type TimelineLocationEvent = {
	appointmentId: string
	userId: string
	occurredAt: Date
	allowed: boolean
	stage?: string | null
}

export type TimelinePresenceAnchor = {
	appointmentId: string
	enpUserId: string
	capturedAt: Date
}

export type TimelineMeetingSign = {
	appointmentId: string
	documentFileObjectId: string
	signerUserId: string
	signerRole: string
	status: string
	signedAt: Date | null
	appearanceMode?: TimelineAppearance | null
}

export type TimelineQuicksignSign = {
	projectId: string
	email: string
	signedAt: Date | null
}

export type TimelineUser = {
	id: string
	email: string | null
	name: string
}

export type TimelineInvite = {
	appointmentId: string
	email: string
	userId: string | null
	intendedRole: "principal" | "witness" | null
	appearanceMode: TimelineAppearance | null
}

export type TimelineSourceData = {
	joins: TimelineJoinEvent[]
	locationVerifies: TimelineLocationEvent[]
	presenceAnchors: TimelinePresenceAnchor[]
	meetingSigns: TimelineMeetingSign[]
	quicksignSigns: TimelineQuicksignSign[]
	users: TimelineUser[]
	invites: TimelineInvite[]
}

type PartyRole = "principal" | "witness" | "notary"

type Accumulator = {
	userId: string | null
	email: string | null
	partyIndex: number | null
	name: string
	role: PartyRole
	modeVotes: TimelineAppearance[]
	documents: NonNullable<ParticipantsTimelineEntry["documents"]>
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})/

export function normalizeTimelineEmail(value: string | null | undefined): string | null {
	const trimmed = value?.trim().toLowerCase()
	return trimmed ? trimmed : null
}

export function calendarDateOnly(value: string | null | undefined): string | null {
	if (!value) return null
	const match = DATE_ONLY.exec(value.trim())
	return match ? `${match[1]}-${match[2]}-${match[3]}` : null
}

export function isAllowedVerifyLocation(event: TimelineLocationEvent): boolean {
	if (!event.allowed) return false
	if (event.stage === "check_vpn") return false
	return !event.stage || event.stage === "verify_location"
}

function toIso(value: Date | null | undefined): string | null {
	if (!value) return null
	const time = value.getTime()
	if (Number.isNaN(time)) return null
	return value.toISOString()
}

function earliestDate(values: Array<Date | null | undefined>): Date | null {
	let best: Date | null = null
	for (const value of values) {
		if (!value || Number.isNaN(value.getTime())) continue
		if (!best || value.getTime() < best.getTime()) best = value
	}
	return best
}

function inAppointmentSet(appointmentId: string, appointmentIds: Set<string>): boolean {
	return appointmentIds.has(appointmentId)
}

function fileNotarizationMode(file: TimelineReviewFile): TimelineSessionMode | null {
	const fromDetails = file.clientSigningDetails?.notarizationMode
	if (fromDetails === "in_person" || fromDetails === "remote" || fromDetails === "hybrid") {
		return fromDetails
	}
	if (
		file.notarizationMode === "in_person" ||
		file.notarizationMode === "remote" ||
		file.notarizationMode === "hybrid"
	) {
		return file.notarizationMode
	}
	return null
}

export function resolveTimelineAppearanceMode(args: {
	role: PartyRole
	sessionMode: TimelineSessionMode
	partyAppearance?: TimelineAppearance | null
	documentModes: Array<TimelineSessionMode | null>
	clientAppearanceMode: TimelineAppearance | null
	partyIndex: number | null
	email: string | null
	hybridParticipants: TimelineHybridParticipant[]
	inviteAppearance?: TimelineAppearance | null
	meetingAppearance?: TimelineAppearance | null
}): TimelineAppearance | null {
	if (args.role === "notary") {
		if (args.sessionMode === "in_person") return "in_person"
		if (args.sessionMode === "remote" || args.sessionMode === "hybrid") return "remote"
		return null
	}
	if (args.partyAppearance === "in_person" || args.partyAppearance === "remote") {
		return args.partyAppearance
	}
	if (args.meetingAppearance === "in_person" || args.meetingAppearance === "remote") {
		return args.meetingAppearance
	}
	if (args.inviteAppearance === "in_person" || args.inviteAppearance === "remote") {
		return args.inviteAppearance
	}
	const distinctDocModes = [
		...new Set(
			args.documentModes.filter(
				(mode): mode is "in_person" | "remote" => mode === "in_person" || mode === "remote"
			)
		),
	]
	if (distinctDocModes.length === 1) return distinctDocModes[0] ?? null
	if (args.sessionMode === "in_person" || args.sessionMode === "remote") return args.sessionMode
	if (args.partyIndex === 0 && args.clientAppearanceMode) return args.clientAppearanceMode
	if (args.email) {
		const hybrid = args.hybridParticipants.find(
			participant => normalizeTimelineEmail(participant.email) === args.email
		)
		if (hybrid?.appearanceMode === "in_person" || hybrid?.appearanceMode === "remote") {
			return hybrid.appearanceMode
		}
	}
	return null
}

function isLiveSigningParty(
	details: DocumentSigningDetails | null,
	signingStatus: string | null | undefined
): boolean {
	if (!details) return true
	if (details.mode === "live") return true
	if (signingStatus === "to_sign") return true
	if (signingStatus === "pre_signed") return false
	return details.mode !== "pre_signed"
}

function isPreSignedParty(
	details: DocumentSigningDetails | null,
	signingStatus: string | null | undefined
): boolean {
	if (!details) return false
	if (signingStatus === "pre_signed") return true
	if (signingStatus === "to_sign") return false
	return details.mode === "pre_signed"
}

function partyKey(args: {
	userId?: string | null
	email?: string | null
	partyIndex?: number | null
	clientId: string
	name?: string
}): string {
	if (args.userId) return `user:${args.userId}`
	const email = normalizeTimelineEmail(args.email)
	if (email) return `email:${email}`
	if (args.partyIndex === 0) return `client:${args.clientId}`
	return `party:${args.partyIndex ?? "x"}:${(args.name ?? "").trim().toLowerCase()}`
}

function rememberIdentity(acc: Accumulator, userId?: string | null, email?: string | null): void {
	if (!acc.userId && userId) acc.userId = userId
	const normalized = normalizeTimelineEmail(email)
	if (!acc.email && normalized) acc.email = normalized
}

/**
 * Build the completed-appointment session record from already-loaded events.
 * No database access — unit-test this function directly.
 */
export function buildParticipantsTimeline(
	review: TimelineReviewInput,
	sources: TimelineSourceData
): ParticipantsTimelineEntry[] {
	if ((review.appointmentPurpose ?? "notarization") === "consultation") return []

	const appointmentIds = new Set(review.appointmentIds.filter(Boolean))
	const usersById = new Map(sources.users.map(user => [user.id, user]))
	const usersByEmail = new Map<string, TimelineUser>()
	for (const user of sources.users) {
		const email = normalizeTimelineEmail(user.email)
		if (email && !usersByEmail.has(email)) usersByEmail.set(email, user)
	}

	const firstJoinByUser = new Map<string, Date>()
	for (const event of sources.joins) {
		if (!inAppointmentSet(event.appointmentId, appointmentIds)) continue
		const current = firstJoinByUser.get(event.userId)
		if (!current || event.joinedAt.getTime() < current.getTime()) {
			firstJoinByUser.set(event.userId, event.joinedAt)
		}
	}

	const firstGeoByUser = new Map<string, Date>()
	for (const event of sources.locationVerifies) {
		if (!inAppointmentSet(event.appointmentId, appointmentIds)) continue
		if (!isAllowedVerifyLocation(event)) continue
		if (!event.userId) continue
		const current = firstGeoByUser.get(event.userId)
		if (!current || event.occurredAt.getTime() < current.getTime()) {
			firstGeoByUser.set(event.userId, event.occurredAt)
		}
	}

	const firstAnchor = earliestDate(
		sources.presenceAnchors
			.filter(anchor => inAppointmentSet(anchor.appointmentId, appointmentIds))
			.map(anchor => anchor.capturedAt)
	)

	const invites = sources.invites.filter(invite =>
		inAppointmentSet(invite.appointmentId, appointmentIds)
	)
	const inviteByEmail = new Map<string, TimelineInvite>()
	const inviteByUserId = new Map<string, TimelineInvite>()
	for (const invite of invites) {
		const email = normalizeTimelineEmail(invite.email)
		if (email && !inviteByEmail.has(email)) inviteByEmail.set(email, invite)
		if (invite.userId && !inviteByUserId.has(invite.userId)) {
			inviteByUserId.set(invite.userId, invite)
		}
	}

	const meetingByUserDoc = new Map<string, TimelineMeetingSign>()
	const meetingAppearanceByUser = new Map<string, TimelineAppearance>()
	for (const row of sources.meetingSigns) {
		if (!inAppointmentSet(row.appointmentId, appointmentIds)) continue
		meetingByUserDoc.set(`${row.signerUserId}:${row.documentFileObjectId}`, row)
		if (row.appearanceMode === "in_person" || row.appearanceMode === "remote") {
			if (!meetingAppearanceByUser.has(row.signerUserId)) {
				meetingAppearanceByUser.set(row.signerUserId, row.appearanceMode)
			}
		}
	}

	const projectToFiles = new Map<string, TimelineReviewFile[]>()
	for (const file of review.files) {
		const projectId = file.quicksignProjectId?.trim()
		if (!projectId) continue
		const bucket = projectToFiles.get(projectId) ?? []
		bucket.push(file)
		projectToFiles.set(projectId, bucket)
	}
	const quicksignByEmailDoc = new Map<string, Date>()
	for (const row of sources.quicksignSigns) {
		const email = normalizeTimelineEmail(row.email)
		if (!email || !row.signedAt) continue
		const files = projectToFiles.get(row.projectId) ?? []
		for (const file of files) {
			const key = `${email}:${file.fileObjectId}`
			const current = quicksignByEmailDoc.get(key)
			if (!current || row.signedAt.getTime() < current.getTime()) {
				quicksignByEmailDoc.set(key, row.signedAt)
			}
		}
	}

	const people = new Map<string, Accumulator>()

	const upsert = (
		key: string,
		seed: Omit<Accumulator, "modeVotes" | "documents"> & {
			modeVotes?: TimelineAppearance[]
		}
	): Accumulator => {
		const existing = people.get(key)
		if (existing) {
			rememberIdentity(existing, seed.userId, seed.email)
			if (existing.partyIndex === null && seed.partyIndex !== null) {
				existing.partyIndex = seed.partyIndex
			} else if (
				seed.partyIndex !== null &&
				existing.partyIndex !== null &&
				seed.partyIndex < existing.partyIndex
			) {
				existing.partyIndex = seed.partyIndex
			}
			if (seed.name && (!existing.name || seed.partyIndex === 0)) {
				if (!existing.name || existing.partyIndex === 0 || seed.partyIndex === 0) {
					existing.name = seed.name || existing.name
				}
			}
			if (existing.role !== "notary" && seed.role === "witness") existing.role = "witness"
			return existing
		}
		const created: Accumulator = {
			userId: seed.userId,
			email: normalizeTimelineEmail(seed.email),
			partyIndex: seed.partyIndex,
			name: seed.name,
			role: seed.role,
			modeVotes: seed.modeVotes ?? [],
			documents: [],
		}
		people.set(key, created)
		return created
	}

	if (review.enpId) {
		const enpUser = usersById.get(review.enpId)
		upsert(partyKey({ userId: review.enpId, email: enpUser?.email, clientId: review.clientId }), {
			userId: review.enpId,
			email: enpUser?.email ?? null,
			partyIndex: null,
			name: review.enpName?.trim() || enpUser?.name || "ENP",
			role: "notary",
		})
	}

	for (const file of review.files) {
		const details = file.clientSigningDetails
		const parties = details?.parties ?? []
		if (parties.length === 0) {
			// Still emit a booking-client row so a file without details is not silent.
			const acc = upsert(
				partyKey({
					userId: review.clientId,
					email: review.clientEmail,
					partyIndex: 0,
					clientId: review.clientId,
				}),
				{
					userId: review.clientId,
					email: review.clientEmail,
					partyIndex: 0,
					name: review.clientName,
					role: "principal",
				}
			)
			acc.documents.push({
				fileObjectId: file.fileObjectId,
				displayName: file.displayName ?? null,
				signedAt: null,
				preSignedOn: null,
			})
			continue
		}
		for (const party of parties) {
			const email =
				normalizeTimelineEmail(party.email) ??
				(party.partyIndex === 0 ? normalizeTimelineEmail(review.clientEmail) : null)
			const userId =
				party.partyIndex === 0
					? review.clientId
					: (email && usersByEmail.get(email)?.id) ||
						(email && inviteByEmail.get(email)?.userId) ||
						null
			const storedRole = storedSigningPartyRole(party.role)
			const role: PartyRole =
				party.partyIndex === 0 || storedRole === "client" ? "principal" : "witness"
			const name =
				signingPartyDisplayName(party).trim() ||
				(party.partyIndex === 0 ? review.clientName : "") ||
				(userId ? usersById.get(userId)?.name : "") ||
				email ||
				"Signer"
			if (
				review.enpId &&
				(userId === review.enpId ||
					email === normalizeTimelineEmail(usersById.get(review.enpId)?.email))
			) {
				continue
			}
			const acc = upsert(
				partyKey({ userId, email, partyIndex: party.partyIndex, clientId: review.clientId, name }),
				{
					userId,
					email,
					partyIndex: party.partyIndex,
					name,
					role,
				}
			)
			if (party.appearanceMode === "in_person" || party.appearanceMode === "remote") {
				acc.modeVotes.push(party.appearanceMode)
			}
			const preSignedOn = isPreSignedParty(details, party.signingStatus)
				? calendarDateOnly(party.signedAt)
				: null
			let liveSignedAt: string | null = null
			if (isLiveSigningParty(details, party.signingStatus)) {
				const meeting = userId ? meetingByUserDoc.get(`${userId}:${file.fileObjectId}`) : undefined
				const fromMeeting =
					meeting && meeting.status === "signed" && meeting.signerRole !== "notary"
						? toIso(meeting.signedAt)
						: null
				const fromQuicksign = email
					? toIso(quicksignByEmailDoc.get(`${email}:${file.fileObjectId}`) ?? null)
					: null
				liveSignedAt = fromMeeting ?? fromQuicksign
			}
			acc.documents.push({
				fileObjectId: file.fileObjectId,
				displayName: file.displayName ?? null,
				signedAt: liveSignedAt,
				preSignedOn,
			})
		}
	}

	for (const invite of invites) {
		const email = normalizeTimelineEmail(invite.email)
		const userId = invite.userId ?? (email ? usersByEmail.get(email)?.id : null) ?? null
		if (review.enpId && userId === review.enpId) continue
		const already = [...people.values()].some(person => {
			if (userId && person.userId === userId) return true
			if (email && person.email === email) return true
			return false
		})
		if (already) {
			const match = [...people.values()].find(
				person => (userId && person.userId === userId) || (email && person.email === email)
			)
			if (match) {
				rememberIdentity(match, userId, email)
				if (invite.appearanceMode) match.modeVotes.push(invite.appearanceMode)
			}
			continue
		}
		const user = userId ? usersById.get(userId) : email ? usersByEmail.get(email) : undefined
		const acc = upsert(partyKey({ userId, email, clientId: review.clientId, name: user?.name }), {
			userId,
			email,
			partyIndex: null,
			name: user?.name?.trim() || email || "Invited signer",
			role: invite.intendedRole === "witness" ? "witness" : "principal",
		})
		if (invite.appearanceMode) acc.modeVotes.push(invite.appearanceMode)
		for (const file of review.files) {
			if (acc.documents.some(doc => doc.fileObjectId === file.fileObjectId)) continue
			const meeting = userId ? meetingByUserDoc.get(`${userId}:${file.fileObjectId}`) : undefined
			const liveSignedAt =
				meeting && meeting.status === "signed" && meeting.signerRole !== "notary"
					? toIso(meeting.signedAt)
					: email
						? toIso(quicksignByEmailDoc.get(`${email}:${file.fileObjectId}`) ?? null)
						: null
			acc.documents.push({
				fileObjectId: file.fileObjectId,
				displayName: file.displayName ?? null,
				signedAt: liveSignedAt,
				preSignedOn: null,
			})
		}
	}

	const entries: ParticipantsTimelineEntry[] = []
	for (const acc of people.values()) {
		if (acc.userId) {
			const user = usersById.get(acc.userId)
			rememberIdentity(acc, acc.userId, user?.email)
			if (!acc.name && user?.name) acc.name = user.name
		}
		if (!acc.userId && acc.email) {
			const user = usersByEmail.get(acc.email)
			if (user) rememberIdentity(acc, user.id, user.email)
		}

		const documentModes = review.files.map(file => fileNotarizationMode(file))
		const invite =
			(acc.userId ? inviteByUserId.get(acc.userId) : undefined) ??
			(acc.email ? inviteByEmail.get(acc.email) : undefined)
		const meetingAppearance = acc.userId ? meetingAppearanceByUser.get(acc.userId) : undefined
		const mode = resolveTimelineAppearanceMode({
			role: acc.role,
			sessionMode: review.sessionMode,
			partyAppearance: acc.modeVotes[0] ?? null,
			documentModes,
			clientAppearanceMode: review.clientAppearanceMode,
			partyIndex: acc.partyIndex,
			email: acc.email,
			hybridParticipants: review.hybridParticipants,
			inviteAppearance: invite?.appearanceMode ?? null,
			meetingAppearance: meetingAppearance ?? null,
		})

		let joinedAt: string | null = null
		let geolocationAt: string | null = null
		if (acc.role === "notary") {
			if (mode === "remote") {
				joinedAt = acc.userId ? toIso(firstJoinByUser.get(acc.userId) ?? null) : null
			} else if (mode === "in_person") {
				const verify = acc.userId ? firstGeoByUser.get(acc.userId) : undefined
				geolocationAt = toIso(verify ?? firstAnchor)
			}
			acc.documents = review.files.map(file => {
				const existing = acc.documents.find(doc => doc.fileObjectId === file.fileObjectId)
				if (existing) return existing
				const meeting = acc.userId
					? meetingByUserDoc.get(`${acc.userId}:${file.fileObjectId}`)
					: undefined
				const signedAt =
					meeting && meeting.status === "signed" && meeting.signerRole === "notary"
						? toIso(meeting.signedAt)
						: null
				return {
					fileObjectId: file.fileObjectId,
					displayName: file.displayName ?? null,
					signedAt,
					preSignedOn: null,
				}
			})
		} else {
			if (mode !== "in_person") {
				joinedAt = acc.userId ? toIso(firstJoinByUser.get(acc.userId) ?? null) : null
			}
			if (mode !== "remote") {
				geolocationAt = acc.userId ? toIso(firstGeoByUser.get(acc.userId) ?? null) : null
			}
		}

		if (acc.role === "notary") {
			for (const file of review.files) {
				const doc = acc.documents.find(item => item.fileObjectId === file.fileObjectId)
				if (doc && !doc.signedAt && acc.userId) {
					const meeting = meetingByUserDoc.get(`${acc.userId}:${file.fileObjectId}`)
					if (meeting && meeting.status === "signed" && meeting.signerRole === "notary") {
						doc.signedAt = toIso(meeting.signedAt)
					}
				}
			}
		}

		const liveTimes = acc.documents
			.map(doc => doc.signedAt)
			.filter((value): value is string => Boolean(value))
			.sort()
		const preSignedDates = acc.documents
			.map(doc => doc.preSignedOn)
			.filter((value): value is string => Boolean(value))
			.sort()

		entries.push({
			userId: acc.userId,
			email: acc.email,
			partyIndex: acc.partyIndex,
			name: acc.name || (acc.role === "notary" ? "ENP" : "Signer"),
			role: acc.role,
			mode,
			joinedAt,
			geolocationAt,
			signedAt: liveTimes[0] ?? null,
			preSignedOn: preSignedDates[0] ?? null,
			documents: acc.documents,
		})
	}

	const roleRank = (entry: ParticipantsTimelineEntry): number => {
		if (entry.role === "notary") return 0
		if (entry.partyIndex === 0) return 1
		if (entry.role === "principal") return 2
		return 3
	}
	entries.sort((a, b) => {
		const rank = roleRank(a) - roleRank(b)
		if (rank !== 0) return rank
		const indexA = a.partyIndex ?? 999
		const indexB = b.partyIndex ?? 999
		if (indexA !== indexB) return indexA - indexB
		return a.name.localeCompare(b.name)
	})
	return entries
}
