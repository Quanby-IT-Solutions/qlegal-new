import { describe, expect, it, vi } from "vitest"

import { withTenantScopedAuthAdapter, type AuthAdapterLike } from "./tenant-auth-adapter.js"

describe("withTenantScopedAuthAdapter", () => {
	it("adds platformId to Better Auth user email lookups", async () => {
		const findOne = vi.fn(async () => ({ id: "notario-user-1" }))
		const adapter: AuthAdapterLike = withTenantScopedAuthAdapter(
			{
				findOne: findOne as AuthAdapterLike["findOne"],
			},
			() => "notarioph"
		)

		await adapter.findOne!({
			model: "user",
			where: [{ field: "email", value: "same@example.com" }],
			join: { account: true },
		})

		expect(findOne).toHaveBeenCalledWith({
			model: "user",
			where: [
				{ field: "email", value: "same@example.com" },
				{ field: "platformId", value: "notarioph" },
			],
			join: { account: true },
		})
	})

	it("falls back to a case-insensitive platform email lookup when exact lookup misses", async () => {
		const findOne = vi.fn(async () => null)
		const findUserByEmailCaseInsensitive = vi.fn(async () => ({
			id: "notario-user-1",
			email: "MiguelIsorena@gmail.com",
			platformId: "notarioph",
		}))
		const adapter: AuthAdapterLike = withTenantScopedAuthAdapter(
			{
				findOne: findOne as AuthAdapterLike["findOne"],
			},
			() => "notarioph",
			findUserByEmailCaseInsensitive
		)

		await expect(
			adapter.findOne!({
				model: "user",
				where: [{ field: "email", value: "miguelisorena@gmail.com" }],
			})
		).resolves.toMatchObject({
			id: "notario-user-1",
			email: "MiguelIsorena@gmail.com",
			platformId: "notarioph",
		})

		expect(findUserByEmailCaseInsensitive).toHaveBeenCalledWith(
			{
				model: "user",
				where: [
					{ field: "email", value: "miguelisorena@gmail.com" },
					{ field: "platformId", value: "notarioph" },
				],
			},
			{ email: "miguelisorena@gmail.com", platformId: "notarioph" }
		)
	})

	it("does not rewrite non-email lookups", async () => {
		const query = {
			model: "user",
			where: [{ field: "id", value: "user-1" }],
		}
		const findOne = vi.fn(async () => ({ id: "user-1" }))
		const adapter: AuthAdapterLike = withTenantScopedAuthAdapter(
			{ findOne: findOne as AuthAdapterLike["findOne"] },
			() => "qlegal"
		)

		await adapter.findOne!(query)

		expect(findOne).toHaveBeenCalledWith(query)
	})

	it("adds platformId to Better Auth OAuth account lookups", async () => {
		const findOne = vi.fn(async () => ({ id: "account-1" }))
		const adapter: AuthAdapterLike = withTenantScopedAuthAdapter(
			{ findOne: findOne as AuthAdapterLike["findOne"] },
			async () => "notarioph"
		)

		await adapter.findOne!({
			model: "account",
			where: [
				{ field: "accountId", value: "google-account-1" },
				{ field: "providerId", value: "google" },
			],
		})

		expect(findOne).toHaveBeenCalledWith({
			model: "account",
			where: [
				{ field: "accountId", value: "google-account-1" },
				{ field: "providerId", value: "google" },
				{ field: "platformId", value: "notarioph" },
			],
		})
	})

	it("adds platformId to Better Auth OAuth account collection lookups", async () => {
		const findMany = vi.fn(async () => [])
		const adapter: AuthAdapterLike = withTenantScopedAuthAdapter(
			{ findMany: findMany as AuthAdapterLike["findMany"] },
			() => "qlegal"
		)

		await adapter.findMany!({
			model: "account",
			where: [{ field: "accountId", value: "google-account-1" }],
			join: { user: true },
		})

		expect(findMany).toHaveBeenCalledWith({
			model: "account",
			where: [
				{ field: "accountId", value: "google-account-1" },
				{ field: "platformId", value: "qlegal" },
			],
			join: { user: true },
		})
	})

	it("does not scope Better Auth session token lookups", async () => {
		const query = {
			model: "session",
			where: [{ field: "token", value: "session-token-1" }],
			join: { user: true },
		}
		const findOne = vi.fn(async () => null)
		const adapter: AuthAdapterLike = withTenantScopedAuthAdapter(
			{ findOne: findOne as AuthAdapterLike["findOne"] },
			() => "notarioph"
		)

		await adapter.findOne!(query)

		expect(findOne).toHaveBeenCalledWith(query)
	})
})
