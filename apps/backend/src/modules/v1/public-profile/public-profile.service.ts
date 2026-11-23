import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, sql } from "drizzle-orm"

import {
	PUBLIC_PROFILE_ID_PATTERN,
	PUBLIC_PROFILE_NOT_FOUND_MESSAGE,
	type PublicProfile,
	type PublicProfileOnline,
} from "@repo/contracts"
import { enpProfiles, subOrgs, users, userWorkspacePresence } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	buildDirectoryFirmScopeClause,
	buildDirectoryKindSelect,
	buildDirectoryListableFilter,
	buildDirectoryServiceClause,
	resolveDirectoryFirmAudience,
} from "../appointments/lib/directory-search-filters"
import { EnpPresenceService } from "../events/enp-presence.service"
import { isOnlineInWorkspace } from "../events/lib/enp-presence"

/** One error for every "there is no page" outcome, so no case can be told from another. */
export function publicProfileNotFound(): ORPCError<"NOT_FOUND", undefined> {
	return new ORPCError("NOT_FOUND", { message: PUBLIC_PROFILE_NOT_FOUND_MESSAGE })
}

const PROFILE_PHOTO_PATH =
	/^\/api\/v1\/profile-photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The one external host a photo may come from: the Google OAuth avatar, the only external host
 * in `users.image` today. Same list as the share-card fetch in the web app.
 */
const PHOTO_ALLOWED_HOSTS: readonly string[] = ["lh3.googleusercontent.com"]

/**
 * Only our own profile-photo route (`/api/v1/profile-photos/<uuid>`) or an https URL on the
 * allow-listed Google avatar host. `users.image` is whatever the profile form accepted (any URL),
 * so everything else is dropped and the page shows initials.
 */
export function publicProfilePhotoUrl(image: string | null | undefined): string | null {
	const value = image?.trim()
	if (!value) return null
	if (value.startsWith("/")) return PROFILE_PHOTO_PATH.test(value) ? value : null

	let url: URL
	try {
		url = new URL(value)
	} catch {
		return null
	}
	if (url.protocol !== "https:") return null
	if (url.username || url.password) return null
	if (url.port && url.port !== "443") return null
	if (!PHOTO_ALLOWED_HOSTS.includes(url.hostname.toLowerCase())) return null
	return value
}

function present(value: string | null | undefined): string | null {
	const trimmed = value?.trim()
	return trimmed ? trimmed : null
}

/**
 * Anonymous read of one professional's public page.
 *
 * Eligibility is the directory's, not a second copy of it: the same firm-scope clause guests
 * already get (personal sub-org, not deleted, so an ENP whose own org is a firm is out), the same
 * consultation-capable rule, the same service clause, and the same ENP-vs-lawyer filter.
 * One query answers every case, so a missing id and an ineligible one cost the same.
 */
@Injectable()
export class PublicProfileService {
	constructor(private readonly enpPresence: EnpPresenceService) {}

	/**
	 * The one eligibility check, shared by `get` and `online` so an id that has no page has no
	 * online status either, with the same error and the same cost. Throws the one not-found.
	 */
	private async loadEligible(rawId: string) {
		const id = rawId.trim()
		if (!PUBLIC_PROFILE_ID_PATTERN.test(id)) throw publicProfileNotFound()

		const [row] = await db
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				image: users.image,
				cityProvince: enpProfiles.cityProvince,
				bionote: enpProfiles.bionote,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				subOrgId: enpProfiles.subOrgId,
				lastSeenAt: userWorkspacePresence.lastSeenAt,
				kind: buildDirectoryKindSelect(),
				// Same rule as the directory's consultation listing.
				consultationCapable: sql<boolean>`(
					${enpProfiles.certificateStatus} = 'certified' or ${enpProfiles.courseCompletedAt} is not null
				)`,
				consultationOffered: sql<boolean>`${buildDirectoryServiceClause("consultation")}`,
				notarizationOffered: sql<boolean>`${buildDirectoryServiceClause("notarization")}`,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.leftJoin(
				userWorkspacePresence,
				and(
					eq(userWorkspacePresence.userId, enpProfiles.userId),
					eq(userWorkspacePresence.workspaceSubOrgId, enpProfiles.subOrgId)
				)
			)
			.where(
				and(
					eq(enpProfiles.userId, id),
					sql`${users.deletedAt} is null`,
					buildDirectoryFirmScopeClause(resolveDirectoryFirmAudience(null)),
					buildDirectoryListableFilter()
				)
			)
			.limit(1)

		if (!row || (row.kind !== "enp" && row.kind !== "lawyer")) throw publicProfileNotFound()

		const isEnp = row.kind === "enp"
		const offers = {
			// A lawyer never offers notarization, even when `servicesProvided` lists it.
			notarization: isEnp && row.notarizationOffered === true,
			consultation: row.consultationCapable === true && row.consultationOffered === true,
		}
		if (!offers.notarization && !offers.consultation) throw publicProfileNotFound()
		return { row, isEnp, offers }
	}

	/** `{ isOnline }` only, for the page's badge. Same not-found cases as `get`. */
	async online(rawId: string): Promise<PublicProfileOnline> {
		const { row } = await this.loadEligible(rawId)
		return { isOnline: await this.isOnline(row) }
	}

	private async isOnline(row: { userId: string; subOrgId: string; lastSeenAt: Date | null }) {
		const live = await this.enpPresence.liveWorkspaceByUser([row.userId])
		return isOnlineInWorkspace(row.lastSeenAt, live.get(row.userId), row.subOrgId, Date.now())
	}

	async get(rawId: string): Promise<PublicProfile> {
		const { row, isEnp, offers } = await this.loadEligible(rawId)

		const firstName = row.firstName?.trim() ?? ""
		const lastName = row.lastName?.trim() ?? ""
		const validUntil = row.commissionValidUntil ? new Date(row.commissionValidUntil) : null

		// Named fields only: this object is built key by key and never spreads the row.
		return {
			id: row.userId,
			displayName: `Atty. ${firstName} ${lastName}`.trim(),
			kind: isEnp ? "enp" : "lawyer",
			photoUrl: publicProfilePhotoUrl(row.image),
			city: present(row.cityProvince),
			bionote: present(row.bionote),
			offers,
			commission:
				isEnp && validUntil && !Number.isNaN(validUntil.getTime())
					? { validUntil: validUntil.toISOString() }
					: null,
			isOnline: await this.isOnline(row),
		}
	}
}
