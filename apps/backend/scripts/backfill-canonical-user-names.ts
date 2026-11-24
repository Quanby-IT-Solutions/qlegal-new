import { eq } from "drizzle-orm"

import { clientProfiles, enpProfiles, userIdentityNames, users } from "@repo/db/schema"

import { db } from "../src/common/database/database.client"
import { chooseLegacyCanonicalName } from "../src/modules/v1/auth-profile/lib/backfill-canonical-user-names"

const rows = await db
	.select({
		userId: users.id,
		userName: users.name,
		enpFirstName: enpProfiles.firstName,
		enpMiddleName: enpProfiles.middleName,
		enpLastName: enpProfiles.lastName,
		enpSuffix: enpProfiles.suffix,
		enpIdentityStatus: enpProfiles.identityStatus,
		clientFirstName: clientProfiles.firstName,
		clientMiddleName: clientProfiles.middleName,
		clientLastName: clientProfiles.lastName,
		clientIdentityStatus: clientProfiles.identityStatus,
	})
	.from(users)
	.leftJoin(enpProfiles, eq(users.id, enpProfiles.userId))
	.leftJoin(clientProfiles, eq(users.id, clientProfiles.userId))

let inserted = 0
for (const row of rows) {
	const selected = chooseLegacyCanonicalName({
		userName: row.userName,
		enp: row.enpFirstName
			? {
					firstName: row.enpFirstName,
					middleName: row.enpMiddleName,
					lastName: row.enpLastName,
					suffix: row.enpSuffix,
					identityStatus: row.enpIdentityStatus,
				}
			: null,
		client: row.clientFirstName
			? {
					firstName: row.clientFirstName,
					middleName: row.clientMiddleName,
					lastName: row.clientLastName,
					identityStatus: row.clientIdentityStatus,
				}
			: null,
	})

	const result = await db
		.insert(userIdentityNames)
		.values({ userId: row.userId, ...selected.name, source: selected.source })
		.onConflictDoNothing({ target: userIdentityNames.userId })
	if (result.rowCount) inserted += result.rowCount
}

console.log(JSON.stringify({ scanned: rows.length, inserted }))
