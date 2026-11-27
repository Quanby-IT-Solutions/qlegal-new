/**
 * Shared fixture for the QChat attachment integration specs (T-008 reviewer MED / QA). Real
 * FilesService, MessagesService, FileObjectTenancyGuard and FilesController against a disposable
 * loopback `*_test` database. Only storage is faked: `uploadMultipart` records the row the real
 * one would (sub-org, owner, purpose), so `uploadDmAttachment` runs for real up to the bytes.
 *
 * Import it dynamically, after the spec has pointed DATABASE_URL at QA_PG_URL.
 */
import type { Express } from "express"
import type { Client } from "pg"

import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"
import type { FileObjectTenancyGuard } from "@/shared/guards/file-object-tenancy.guard"

import type { MessagesService } from "../messages/messages.service"
import type { FilesController } from "./files.controller"
import type { FilesService } from "./files.service"

type Role = "super_admin" | "maxwell" | "sub_org_admin" | "admin" | "none"

export type DmAttachmentFixture = ReturnType<typeof dmAttachmentIds> & {
	files: FilesService
	messages: MessagesService
	open: (userId: string, fileId: string, variant?: "signed") => Promise<OpenResult>
	upload: (userId: string, conversationId: string) => Promise<string>
	post: (userId: string, conversationId: string, fileId: string) => Promise<{ id: string }>
	fileUrl: (fileId: string) => string
	ctx: (userId: string) => ReturnType<typeof qlegalSessionFallback>
	wipe: () => Promise<void>
}

export type OpenResult = { status: number; body: unknown }

export function dmAttachmentIds(prefix: string) {
	const U = {
		sa1: `${prefix}_sa1`,
		sa2: `${prefix}_sa2`,
		ops: `${prefix}_ops`,
		soa: `${prefix}_soa`,
		adm: `${prefix}_adm`,
		cli: `${prefix}_cli`,
		soa2: `${prefix}_soa2`,
		out: `${prefix}_out`,
	}
	const ROLES: Record<string, Role> = {
		[U.sa1]: "super_admin",
		[U.sa2]: "super_admin",
		[U.ops]: "maxwell",
		[U.soa]: "sub_org_admin",
		[U.adm]: "admin",
		[U.cli]: "none",
		[U.soa2]: "sub_org_admin",
		[U.out]: "none",
	}
	return {
		U,
		ROLES,
		USERS: Object.values(U),
		/** Team thread: firm sub_org_admin customer, super_admin as the stored staff participant. */
		TEAM: `${prefix}_team`,
		/** Direct thread between maxwell and a client. */
		DIRECT: `${prefix}_direct`,
		/** Direct thread between a client and an admin (the client/ENA pair rule applies). */
		PAIR: `${prefix}_pair`,
	}
}

/** Builds users, threads and services. maxwell has a client profile, as in QA's repro. */
export async function setupDmAttachmentFixture(
	pg: Client,
	prefix: string
): Promise<DmAttachmentFixture> {
	const ids = dmAttachmentIds(prefix)
	const { U, ROLES, USERS, TEAM, DIRECT, PAIR } = ids
	const subOf = (userId: string) => `${userId}_sub`
	const sessionRole = (userId: string) => (ROLES[userId] === "none" ? "client" : ROLES[userId])

	async function wipe() {
		const convs = [TEAM, DIRECT, PAIR]
		await pg.query(`delete from dm_messages where conversation_id = any($1)`, [convs])
		await pg.query(`delete from dm_conversation_staff_reads where conversation_id = any($1)`, [
			convs,
		])
		await pg.query(`delete from dm_conversations where id = any($1)`, [convs])
		await pg.query(`delete from file_objects where owner_user_id = any($1)`, [USERS])
		await pg.query(`delete from client_profiles where user_id = any($1)`, [USERS])
		await pg.query(`delete from sub_orgs where owner_id = any($1)`, [USERS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	await wipe()
	for (const id of USERS) {
		await pg.query(
			`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
			[id, ROLES[id]]
		)
		await pg.query(`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'docs','personal')`, [
			subOf(id),
			id,
		])
	}
	for (const id of [U.ops, U.cli, U.out]) {
		await pg.query(
			`insert into client_profiles(user_id,first_name,last_name) values($1,'Pat','Person')`,
			[id]
		)
	}
	const pair = (a: string, b: string) => [a, b].sort() as [string, string]
	const [tl, th] = pair(U.soa, U.sa1)
	const [dl, dh] = pair(U.ops, U.cli)
	const [pl, ph] = pair(U.cli, U.adm)
	await pg.query(
		`insert into dm_conversations(id,conv_key,low_user_id,high_user_id,kind,customer_user_id)
		 values($1,$2,$3,$4,'team',$5),($6,$7,$8,$9,'direct',null),($10,$11,$12,$13,'direct',null)`,
		[TEAM, `${tl}:${th}`, tl, th, U.soa, DIRECT, `${dl}:${dh}`, dl, dh, PAIR, `${pl}:${ph}`, pl, ph]
	)

	const { FilesService } = await import("./files.service")
	const { FilesController } = await import("./files.controller")
	const { MessagesService } = await import("../messages/messages.service")
	const { FileObjectTenancyGuard } = await import("@/shared/guards/file-object-tenancy.guard")
	const storage = {
		getSignedGetUrl: async (a: { key: string }) => `https://storage.invalid/${a.key}`,
		openReadStream: async () => ({
			stream: { pipe: () => undefined },
			contentType: "application/pdf",
			contentLength: 10,
		}),
	}
	const noop = new Proxy({}, { get: () => () => undefined })
	const files = new FilesService(storage as never, noop as never, noop as never)
	// Storage is faked: record the row the real upload writes, with the arguments it was given.
	const internals = files as unknown as {
		uploadMultipart: (a: {
			subOrgId: string
			userId: string
			rawPurpose: string
		}) => Promise<{ fileObjectId: string }>
		resolveUploaderSubOrgId: (userId: string) => Promise<string>
	}
	let seq = 0
	internals.resolveUploaderSubOrgId = async userId => subOf(userId)
	internals.uploadMultipart = async a => {
		const id = `${prefix}_f${++seq}`
		await pg.query(
			`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose)
			 values($1,$2,$3,'qlegal-documents',$4,'application/pdf',10,'x',$5)`,
			[id, a.subOrgId, a.userId, `QuanbyLegal/QLegal/Team/documents/${id}/a.pdf`, a.rawPurpose]
		)
		return { fileObjectId: id }
	}
	const events = new Proxy({}, { get: () => () => undefined })
	const contentFilter = {
		scan: (text: string) => ({ blocked: [], maskedText: text }),
		getActiveTerms: () => [],
	}
	const messages = new MessagesService(events as never, contentFilter as never, undefined, files)
	const guard: FileObjectTenancyGuard = new FileObjectTenancyGuard(files)
	const controller: FilesController = new FilesController(files, {} as never, {} as never)

	const ctx = (userId: string) =>
		qlegalSessionFallback({ userId, role: sessionRole(userId) as never, subOrgIds: [] })
	const fileUrl = (fileId: string) => `http://localhost:3001/api/v1/files/${fileId}`

	/** One `GET /v1/files/:id` through the guard and the controller: the HTTP status and body. */
	async function open(userId: string, fileId: string, variant?: "signed"): Promise<OpenResult> {
		const req = {
			params: { id: fileId },
			query: variant ? { variant } : {},
			qlegalSessionContext: ctx(userId),
		}
		const context = { switchToHttp: () => ({ getRequest: () => req }) }
		try {
			await guard.canActivate(context as never)
		} catch (error) {
			return {
				status: (error as { status?: number }).status ?? 500,
				body: (error as Error).message,
			}
		}
		let status = 200
		let body: unknown = "stream"
		const res = {
			setHeader: () => undefined,
			status: (code: number) => {
				status = code
				return { json: (b: unknown) => (body = b) }
			},
		}
		await controller.download(fileId, req as never, res as never)
		return { status, body }
	}

	const upload = async (userId: string, conversationId: string) =>
		(
			await files.uploadDmAttachment({
				conversationId,
				userId,
				file: { size: 10, originalname: "notes.pdf" } as Express.Multer.File,
			})
		).fileObjectId

	const post = async (userId: string, conversationId: string, fileId: string) =>
		messages.sendMessage(
			userId,
			{ conversationId, content: "notes.pdf", type: "file", fileUrl: fileUrl(fileId) },
			ctx(userId)
		)

	return { ...ids, files, messages, open, upload, post, fileUrl, ctx, wipe }
}
