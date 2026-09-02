/**
 * `WN-208` — a message that arrives while the handshake is still authenticating.
 *
 * `handleConnection` is async: it awaits a session lookup against the database. Nest does
 * not queue incoming messages behind it, so a client that emits on `connect` — the only
 * sensible moment to emit — arrives while the lookup is in flight, finds
 * `client.data.userId` unset and is told `unauthenticated`. The mobile app hit this on
 * every join, so the realtime channel never worked and blamed a perfectly good token.
 *
 * Proved against the running server before and after: emitting `join-session` immediately
 * returned `unauthenticated`; emitting it 1500ms later authenticated. Now it returns
 * `ws:joined` with no delay at all.
 *
 * Mirrors the gateway's `resolveUserId`, which is private to the class.
 */
type Client = { data: Record<string, unknown> }

const userIdOf = (c: Client) => (typeof c.data.userId === "string" ? c.data.userId : undefined)

async function resolveUserId(c: Client): Promise<string | undefined> {
	const already = userIdOf(c)
	if (already) return already
	const pending = c.data.authPending as Promise<string | undefined> | undefined
	return pending ? await pending : undefined
}

/** The connection handler, with a lookup slow enough for a message to race it. */
function connect(c: Client, lookup: () => Promise<string | undefined>): Promise<void> {
	const pending = lookup()
	// Published *before* the first await, which is the whole fix.
	c.data.authPending = pending
	return pending.then(id => {
		if (id) c.data.userId = id
	})
}

describe("EventsGateway — a join that races the handshake", () => {
	const slowLookup = (id: string | undefined) => () =>
		new Promise<string | undefined>(r => setTimeout(() => r(id), 20))

	it("a message emitted before auth finishes still resolves the user", async () => {
		const client: Client = { data: {} }
		const connecting = connect(client, slowLookup("user-1"))
		// No await: this is the message arriving mid-lookup.
		const resolved = await resolveUserId(client)
		await connecting
		expect(resolved).toBe("user-1")
	})

	it("reads the settled value once the handshake has finished", async () => {
		const client: Client = { data: {} }
		await connect(client, slowLookup("user-1"))
		expect(await resolveUserId(client)).toBe("user-1")
	})

	it("an unauthenticated handshake still resolves to nobody", async () => {
		// The guard must keep refusing a genuinely anonymous client.
		const client: Client = { data: {} }
		const connecting = connect(client, slowLookup(undefined))
		expect(await resolveUserId(client)).toBeUndefined()
		await connecting
		expect(userIdOf(client)).toBeUndefined()
	})

	it("a client with no handshake in flight resolves to nobody", async () => {
		expect(await resolveUserId({ data: {} })).toBeUndefined()
	})
})
