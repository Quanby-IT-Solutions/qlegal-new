import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import { ORPCError } from "@orpc/server"
import {
  and,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm"

import {
  CHATBOT_FEATURED_QUESTION_LIMIT,
  formatTicketCode,
  labelForCancelReasonCode,
  resolveCancelReasonCodeFromStored,
  TicketCategoryMetadata,
  type AccountTier,
  type AdminApproveChatbotDocumentUploadInput,
  type AdminApproveChatbotOcrUploadInput,
  type AdminCancellationAnalytics,
  type AdminCancellationAnalyticsInput,
  type AdminChatbotDocumentExtractInput,
  type AdminChatbotOcrExtractInput,
  type AdminCreateChatbotKnowledgeItemInput,
  type AdminCreateIntegrationApiKeyInput,
  type AdminCreateIntegrationApiKeyResult,
  type AdminCreateSecretaryInput,
  type AdminCreateSecretaryResult,
  type AdminDoconchainParentOrgSyncResult,
  type AdminDoconchainSubOrg,
  type AdminEnpPartnerApplication,
  type AdminIntegrationApiKey,
  type AdminListChatbotConversationsInput,
  type AdminListChatbotKnowledgeInput,
  type AdminListCtcRequestsInput,
  type AdminListCtcRequestsResult,
  type AdminListEnpPartnerApplicationsInput,
  type AdminListPartnerOrdersInput,
  type AdminListSalesLeadsInput,
  type AdminListTicketsInput,
  type AdminListTicketsResult,
  type AdminListTokenTransactionsInput,
  type AdminListTokenTransactionsResult,
  type AdminListUsersInput,
  type AdminListUsersResult,
  type AdminPartnerOrder,
  type AdminPreparedEnterpriseFormSummary,
  type AdminRevealIntegrationApiKeyResult,
  type AdminRotateIntegrationWebhookSecretResult,
  type AdminSalesLead,
  type AdminSecretary,
  type AdminSetChatbotKnowledgeItemFeaturedInput,
  type AdminTicket,
  type AdminTicketAnalyticsInput,
  type AdminTicketAnalyticsResult,
  type AdminUpdateChatbotKnowledgeItemInput,
  type AdminUpdateIntegrationApiKeyInput,
  type AdminUser,
  type AdminUserSummary,
  type ChatbotConversationDetail,
  type ChatbotDocumentUpload,
  type ChatbotKnowledgeItem,
  type ChatbotOcrUpload,
  type TicketCategory,
} from "@repo/contracts"
import {
  accounts,
  adobeSignSubOrgCredentials,
  appointments,
  auditEvents,
  chatbotConversations,
  chatbotDocumentUploads,
  chatbotKnowledgeItems,
  chatbotMessages,
  chatbotOcrUploads,
  clientProfiles,
  clientTokenLedger,
  doconchainSubOrgCredentials,
  doconchainSubOrgInvites,
  enbAccessRequests,
  enpPartnerApplications,
  enpProfiles,
  enterpriseApplications,
  fileObjects,
  hypervergeTransactions,
  integrationApiKeys,
  integrationUserLinks,
  partnerOrders,
  paymentIntents,
  registryActs,
  salesLeads,
  salesPreparedEnterpriseForms,
  secretaryInvites,
  secretarySubOrgMemberships,
  sessions,
  subOrgAdminInvites,
  subOrgs,
  tickets,
  users,
} from "@repo/db/schema"

import { invalidateEmailMfaPreferenceCache } from "@repo/auth/mfa-requirement"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { pickNumericDoconchainId } from "@/services/doconchain/lib/numeric-org-id"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { LmsSyncService } from "@/services/lms/lms-sync.service"
import { isQlearnCertificateNumber } from "@/services/lms/lms.client"
import { db } from "@/common/database/database.client"
import {
  decryptEnvelopeString,
  encryptEnvelopeString,
  isEnvelopeEncrypted,
  maskSecretLast4,
} from "@/common/security/envelope-encryption"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { doconchainOrgEmailFallback, env, publicAppUrl } from "@/config/env.config"
import {
  canonicalizeCreatedDoconchainOrg,
  credentialNeedsIdentityRepair,
  doconchainOrgLookupKeys,
  findCredentialForLiveOrg,
  findLiveOrgForCreated,
} from "@/modules/v1/admin/lib/doconchain-sub-org-identity"
import { AuthProfileService } from "@/modules/v1/auth-profile/auth-profile.service"
import { deriveEnpCommissionRecordStatus } from "@/modules/v1/auth-profile/lib/derive-enp-commission-record-status"
import { normalizeScCommissionStatus } from "@/modules/v1/auth-profile/lib/enp-commission-validation"
import {
  persistEnpScCommissionStatus,
  syncEnpScCommissionStatusFromSc,
} from "@/modules/v1/auth-profile/lib/sync-enp-sc-commission-status"
import {
  extractDocumentText,
  resolveDocumentSourceType,
} from "@/modules/v1/chatbot/document-text-extractor"
import { ChatbotKnowledgeIndexService } from "@/modules/v1/chatbot/knowledge-index.service"
import { ChatbotOpenAiClient } from "@/modules/v1/chatbot/openai.client"
import { DoconchainInviteService } from "@/modules/v1/doconchain-invite/doconchain-invite.service"
import {
  generateIntegrationApiKeyPlaintext,
  generatePartnerWebhookSecret,
  hashIntegrationApiKey,
  integrationApiKeyPrefix,
} from "@/modules/v1/external-api/lib/integration-api-key"
import { enpInSubOrg } from "@/modules/v1/secretary/lib/enp-in-secretary-org"
import { firmLogoUrl } from "@/modules/v1/sub-orgs/lib/firm-scope"
import { restoreUserById, softDeleteUserById } from "@/utils/user-soft-delete"

import { mapHypervergeTxnToAdminStatus } from "../onboarding/lib/map-hyperverge-admin-status"
import {
  PaymentRefundService,
  type RefundExecutionResult,
} from "../payments/payment-refund.service"
import { PaymentsService } from "../payments/payments.service"
import {
  newSubOrgAdminInviteToken,
  SUB_ORG_ADMIN_INVITE_TTL_MS,
} from "../sub-org-admin-invite/lib/invite-token"
import { WalletService } from "../wallet/wallet.service"
import {
  approveEnpCommissionCertificate,
  listEnpCommissionCertificates,
  rejectEnpCommissionCertificate,
} from "./lib/enp-commission-certificates"
import { promoteUserToEnp } from "./lib/promote-user-to-enp"
import { emailFromQlegalOnlyMemberId, qlegalOnlyMemberId } from "./lib/qlegal-only-member"
import { tenantSubOrgIds } from "./lib/tenant-admin-scope"

function readTxnMeta(raw: unknown): { documentType?: string; reason?: string | null } {
  if (!raw || typeof raw !== "object") return {}
  const o = raw as Record<string, unknown>
  const documentType = typeof o.documentType === "string" ? o.documentType : undefined
  const reason = typeof o.reason === "string" ? o.reason : null
  return { documentType, reason }
}

function parseTicketCode(value: string): { category: TicketCategory; id: number } | null {
  const match = /^([A-Z]+)-(\d+)-TICKET$/i.exec(value)
  if (!match) return null

  const category = (
    Object.entries(TicketCategoryMetadata) as Array<
      [TicketCategory, (typeof TicketCategoryMetadata)[TicketCategory]]
    >
  ).find(([, metadata]) => metadata.code === match[1]?.toUpperCase())?.[0]
  const id = Number(match[2])

  if (!category || !Number.isSafeInteger(id) || id < 1) return null
  return { category, id }
}

function ticketCategoryFilter(category: TicketCategory): SQL {
  if (category === "other") {
    return or(eq(tickets.category, category), isNull(tickets.category))!
  }
  return eq(tickets.category, category)
}

function ticketStatusLabel(status: string): string {
  const label = status.replaceAll("_", " ")
  return `${label.slice(0, 1).toUpperCase()}${label.slice(1)}`
}

type TicketAnalyticsQueryRow = {
  summary: unknown
  timing: unknown
  categoryBreakdown: unknown
  statusBreakdown: unknown
  trend: unknown
}

function ticketAnalyticsJson<T>(value: unknown, fallback: T): T {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T
    } catch {
      return fallback
    }
  }
  return (value as T | null | undefined) ?? fallback
}

function ticketAnalyticsBounds(input: { from: string; to: string }) {
  return {
    from: input.from,
    to: input.to,
  }
}

function ticketAnalyticsCategoryFilter(category: TicketCategory): SQL {
  if (category === "other") {
    return sql`(t.category = ${category} OR t.category IS NULL)`
  }
  return sql`t.category = ${category}`
}

function slugify(name: string, id: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
  const suffix = id.replace(/[^a-z0-9]/gi, "").slice(0, 8)
  return base.length > 0 ? `${base}-${suffix}` : `org-${suffix}`
}

const terminalSc: Array<(typeof registryActs.$inferSelect)["scStatus"]> = ["synced", "rejected"]

type StoredDoconchainSubOrgCredential = typeof doconchainSubOrgCredentials.$inferSelect
type DoconchainSubOrgFromAdapter = Awaited<
  ReturnType<DoconchainAdapterService["fetchSubOrganizations"]>
>[number] & {
  clientId?: string | null
  clientKey?: string | null
  clientSecret?: string | null
}

function mapAdminScCommissionStatus(
  value: string | null | undefined
):
  | "active"
  | "inactive"
  | "cancelled"
  | "revoked"
  | "disqualified"
  | "suspended"
  | "unknown"
  | null {
  if (!value?.trim()) return null
  const normalized = normalizeScCommissionStatus(value)
  if (normalized === "canceled") return "cancelled"
  return normalized as ReturnType<typeof mapAdminScCommissionStatus>
}

function startOfLocalDay(d: Date): Date {
  const copy = new Date(d)
  copy.setHours(0, 0, 0, 0)
  return copy
}

function datePresetStart(preset: AdminListUsersInput["createdAtPreset"]): Date | null {
  if (!preset || preset === "all") return null
  const todayStart = startOfLocalDay(new Date())
  if (preset === "today") return todayStart
  const from = new Date(todayStart)
  from.setDate(from.getDate() - (preset === "7d" ? 6 : 29))
  return from
}

function certificateFilterStart(filter: AdminListUsersInput["certificateFilter"]): Date | null {
  if (!filter || filter === "all" || filter === "qlearn") return null
  const todayStart = startOfLocalDay(new Date())
  if (filter === "issued_today") return todayStart
  const from = new Date(todayStart)
  from.setDate(from.getDate() - (filter === "issued_7d" ? 6 : 29))
  return from
}

function certificateDailyWindow(days: number) {
  const todayStart = startOfLocalDay(new Date())
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(todayStart)
    day.setDate(day.getDate() - (days - 1 - index))
    const date = day.toISOString().slice(0, 10)
    return {
      date,
      label: new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      count: 0,
    }
  })
}

function namesFromEmail(email: string): { firstName: string; lastName: string } {
  const local = email.split("@")[0]?.trim() || "Member"
  const parts = local.split(/[._+\-]+/).filter(Boolean)
  const firstName = (parts[0] || "Member").slice(0, 80)
  const lastName = (parts.slice(1).join(" ") || "Member").slice(0, 80)
  return { firstName, lastName }
}

@Injectable()
export class AdminService {
  private readonly log = new Logger(AdminService.name)

  constructor(
    private readonly payments: PaymentsService,
    private readonly paymentRefunds: PaymentRefundService,
    private readonly wallet: WalletService,
    private readonly dc: DoconchainAdapterService,
    private readonly chatbotKnowledgeIndex: ChatbotKnowledgeIndexService,
    private readonly chatbotOpenai: ChatbotOpenAiClient,
    private readonly lmsSync: LmsSyncService,
    @Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
    private readonly doconchainInvites: DoconchainInviteService,
    private readonly authProfile: AuthProfileService
  ) { }

  private async insertAudit(
    actorUserId: string,
    eventType: string,
    targetTable: string | null,
    targetId: string | null,
    payload?: Record<string, unknown>
  ) {
    await db.insert(auditEvents).values({
      actorUserId,
      subOrgId: null,
      eventType,
      targetTable,
      targetId,
      payload: payload ?? null,
    })
  }

  private toAdminSecretary(input: {
    user: Pick<typeof users.$inferSelect, "id" | "name" | "email" | "deletedAt" | "createdAt">
    subOrgId: string
    subOrgName: string
    coveredEnpCount: number
    kind: "enp" | "enterprise"
  }): AdminSecretary {
    return {
      id: input.user.id,
      email: input.user.email,
      name: input.user.name,
      role: "secretary",
      kind: input.kind,
      isActive: input.user.deletedAt === null,
      invitePending: false,
      subOrgId: input.subOrgId,
      subOrgName: input.subOrgName,
      coveredEnpCount: input.coveredEnpCount,
      createdAt: input.user.createdAt.toISOString(),
    }
  }

  private toPendingAdminSecretary(input: {
    invite: Pick<
      typeof secretaryInvites.$inferSelect,
      "id" | "name" | "email" | "kind" | "createdAt"
    >
    subOrgId: string
    subOrgName: string
    coveredEnpCount: number
  }): AdminSecretary {
    return {
      id: input.invite.id,
      email: input.invite.email,
      name: input.invite.name,
      role: "secretary",
      kind: input.invite.kind,
      isActive: true,
      invitePending: true,
      subOrgId: input.subOrgId,
      subOrgName: input.subOrgName,
      coveredEnpCount: input.coveredEnpCount,
      createdAt: input.invite.createdAt.toISOString(),
    }
  }

  private async sendSecretaryInviteEmail(input: {
    email: string
    name: string
    orgName: string
    kind: "enp" | "enterprise"
  }): Promise<void> {
    const registerUrl = `${publicAppUrl()}/register?email=${encodeURIComponent(input.email)}`
    try {
      await this.email.sendTransactional(input.email, "secretary_invite", {
        name: input.name,
        orgName: input.orgName,
        roleLabel: input.kind === "enterprise" ? "Enterprise Secretary" : "ENP Secretary",
        registerUrl,
        email: input.email,
      })
    } catch (err) {
      this.log.warn(
        `Failed to send secretary invite to ${input.email}: ${err instanceof Error ? err.message : String(err)}`
      )
    }
  }

  private requireSingleSubOrgAdminScope(ctx: QlegalSessionContext | null | undefined): string {
    if (ctx?.role !== "sub_org_admin") {
      throw new ForbiddenException("Only sub-organization admins can manage secretaries")
    }
    if (ctx.subOrgIds.length !== 1) {
      throw new ForbiddenException("Secretary management requires exactly one sub-organization")
    }
    const subOrgId = ctx.subOrgIds[0]
    if (!subOrgId) {
      throw new ForbiddenException("Secretary management requires exactly one sub-organization")
    }
    return subOrgId
  }

  private async secretaryCoverageForSubOrg(subOrgId: string) {
    const [{ value: coveredEnpCount } = { value: 0 }] = await db
      .select({ value: count() })
      .from(enpProfiles)
      .innerJoin(users, eq(users.id, enpProfiles.userId))
      .where(and(enpInSubOrg(subOrgId), isNull(users.deletedAt)))
    return Number(coveredEnpCount)
  }

  private async userIdsInTenant(subOrgIds: string[]): Promise<string[]> {
    if (subOrgIds.length === 0) return []
    const [enpRows, clientRows, ownerRows] = await Promise.all([
      db
        .select({ userId: enpProfiles.userId })
        .from(enpProfiles)
        .where(inArray(enpProfiles.subOrgId, subOrgIds)),
      db
        .select({ userId: clientProfiles.userId })
        .from(clientProfiles)
        .where(inArray(clientProfiles.firmSubOrgId, subOrgIds)),
      db.select({ ownerId: subOrgs.ownerId }).from(subOrgs).where(inArray(subOrgs.id, subOrgIds)),
    ])
    return [
      ...new Set([
        ...enpRows.map(r => r.userId),
        ...clientRows.map(r => r.userId),
        ...ownerRows.map(r => r.ownerId),
      ]),
    ]
  }

  /**
   * Tenant guard for qlegal-native `sub_orgs.id` values (as opposed to
   * assertDoconchainUuidInTenant, which resolves a DocOnChain org uuid back to a
   * qlegal sub-org first). Super admins / parent admins have a null scope and pass.
   */
  private assertSubOrgIdInTenant(
    subOrgId: string,
    ctx: QlegalSessionContext | null | undefined
  ): void {
    const scope = tenantSubOrgIds(ctx)
    if (!scope) return
    if (!scope.includes(subOrgId.trim())) {
      throw new ForbiddenException("Not allowed for this sub-organization")
    }
  }

  private async assertDoconchainUuidInTenant(
    subOrganizationUuid: string,
    ctx: QlegalSessionContext | null | undefined
  ): Promise<void> {
    const scope = tenantSubOrgIds(ctx)
    if (!scope) return
    if (scope.length === 0) {
      throw new ForbiddenException("Not allowed for this sub-organization")
    }
    const target = subOrganizationUuid.trim()
    const [row] = await db
      .select({ id: doconchainSubOrgInvites.id })
      .from(doconchainSubOrgInvites)
      .where(
        and(
          or(
            eq(doconchainSubOrgInvites.subOrganizationUuid, target),
            eq(doconchainSubOrgInvites.doconchainOrganizationId, target)
          ),
          inArray(doconchainSubOrgInvites.qlegalSubOrgId, scope)
        )
      )
      .limit(1)
    if (!row) {
      throw new ForbiddenException("Not allowed for this sub-organization")
    }
  }

  private async assertDoconchainOrgIdInTenant(
    doconchainOrganizationId: string,
    ctx: QlegalSessionContext | null | undefined
  ): Promise<void> {
    const scope = tenantSubOrgIds(ctx)
    if (!scope) return
    if (scope.length === 0) {
      throw new ForbiddenException("Not allowed for this sub-organization")
    }
    const [row] = await db
      .select({ id: doconchainSubOrgInvites.id })
      .from(doconchainSubOrgInvites)
      .where(
        and(
          or(
            eq(doconchainSubOrgInvites.doconchainOrganizationId, doconchainOrganizationId),
            eq(doconchainSubOrgInvites.subOrganizationUuid, doconchainOrganizationId)
          ),
          inArray(doconchainSubOrgInvites.qlegalSubOrgId, scope)
        )
      )
      .limit(1)
    if (!row) {
      throw new ForbiddenException("Not allowed for this sub-organization")
    }
  }

  private async sendSubOrgAdminInviteEmail(input: {
    email: string
    name: string
    orgName: string
    token: string
  }): Promise<void> {
    const registerUrl = `${publicAppUrl()}/register?email=${encodeURIComponent(input.email)}`
    const inviteUrl = `${publicAppUrl()}/join/sub-org-admin/${input.token}`
    try {
      await this.email.sendTransactional(input.email, "sub_org_admin_invite", {
        name: input.name,
        orgName: input.orgName,
        inviteUrl,
        registerUrl,
        email: input.email,
      })
    } catch (err) {
      this.log.warn(
        `Failed to send sub-org admin invite to ${input.email}: ${err instanceof Error ? err.message : String(err)
        }`
      )
    }
  }

  private storedDoconchainSecretMask(last4: string | null | undefined): string | null {
    const suffix = last4?.trim()
    return suffix ? `...${suffix.slice(-4)}` : null
  }

  private toAdminDoconchainSubOrg(
    org: DoconchainSubOrgFromAdapter,
    credential?: StoredDoconchainSubOrgCredential | null,
    admin?: {
      adminUserId: string | null
      adminName: string | null
      adminEmail: string | null
      adminInvitePending: boolean
    } | null
  ): AdminDoconchainSubOrg {
    const clientId =
      credential?.clientKey?.trim() || org.clientId?.trim() || org.clientKey?.trim() || null
    const clientSecretMasked =
      this.storedDoconchainSecretMask(credential?.clientSecretLast4) ??
      maskSecretLast4(org.clientSecret)
    const hasClientSecret = Boolean(credential?.clientSecretEncrypted?.trim())
    const hasCredentials = Boolean(
      credential?.clientKey?.trim() || credential?.clientSecretEncrypted?.trim()
    )
    return {
      id: org.id,
      uuid: org.uuid,
      name: org.name,
      address: org.address,
      type: org.type,
      status: org.status,
      photoUrl: org.photoUrl,
      totalCredits: org.totalCredits,
      remainingCredits: org.remainingCredits,
      createdAt: org.createdAt,
      updatedAt: org.updatedAt,
      clientId,
      clientSecretMasked,
      hasClientSecret,
      hasCredentials,
      adminUserId: admin?.adminUserId ?? null,
      adminName: admin?.adminName ?? null,
      adminEmail: admin?.adminEmail ?? null,
      adminInvitePending: admin?.adminInvitePending ?? false,
    }
  }

  private async normalizeDoconchainCredential(
    row: StoredDoconchainSubOrgCredential
  ): Promise<StoredDoconchainSubOrgCredential> {
    const storedSecret = row.clientSecretEncrypted?.trim()
    if (!storedSecret) return row
    try {
      if (isEnvelopeEncrypted(storedSecret)) {
        if (row.clientSecretLast4?.trim()) return row
        const decrypted = decryptEnvelopeString(storedSecret, env.DATA_ENCRYPTION_KEY)
        const last4 = decrypted.slice(-4)
        const now = new Date()
        await db
          .update(doconchainSubOrgCredentials)
          .set({ clientSecretLast4: last4, updatedAt: now })
          .where(eq(doconchainSubOrgCredentials.subOrganizationUuid, row.subOrganizationUuid))
        return { ...row, clientSecretLast4: last4, updatedAt: now }
      }

      const last4 = row.clientSecretLast4?.trim() || storedSecret.slice(-4)
      if (!env.DATA_ENCRYPTION_KEY?.trim()) {
        return { ...row, clientSecretLast4: last4 }
      }

      const encrypted = encryptEnvelopeString(storedSecret, env.DATA_ENCRYPTION_KEY)
      const now = new Date()
      await db
        .update(doconchainSubOrgCredentials)
        .set({
          clientSecretEncrypted: encrypted,
          clientSecretLast4: last4,
          updatedAt: now,
        })
        .where(eq(doconchainSubOrgCredentials.subOrganizationUuid, row.subOrganizationUuid))
      return {
        ...row,
        clientSecretEncrypted: encrypted,
        clientSecretLast4: last4,
        updatedAt: now,
      }
    } catch (err) {
      this.log.warn(
        `Failed to normalize DocOnChain credential for ${row.subOrganizationUuid}: ${err instanceof Error ? err.message : String(err)
        }`
      )
      if (!isEnvelopeEncrypted(storedSecret) && !row.clientSecretLast4?.trim()) {
        return { ...row, clientSecretLast4: storedSecret.slice(-4) }
      }
      return row
    }
  }

  private async loadAllDoconchainCredentials(): Promise<StoredDoconchainSubOrgCredential[]> {
    const load = () =>
      db
        .select()
        .from(doconchainSubOrgCredentials)
        .where(sql`true`)
    try {
      return await load()
    } catch (err) {
      this.log.warn(
        `DocOnChain credential full load failed; retrying once: ${err instanceof Error ? err.message : String(err)
        }`
      )
      return load()
    }
  }

  /**
   * Re-attach stored credentials when DocOnChain list uuid/id drifts from create-time keys.
   * Migrates the credential PK and invite link when the live UUID changes.
   */
  private async alignCredentialIdentity(
    credential: StoredDoconchainSubOrgCredential,
    org: DoconchainSubOrgFromAdapter
  ): Promise<StoredDoconchainSubOrgCredential> {
    const liveUuid = org.uuid?.trim() || org.id?.trim()
    const liveId =
      pickNumericDoconchainId(org.id, org.uuid) ||
      org.id?.trim() ||
      credential.doconchainOrganizationId
    const liveName = org.name?.trim() || credential.name
    if (!liveUuid) return credential
    if (
      !credentialNeedsIdentityRepair(credential, { id: org.id, uuid: org.uuid, name: org.name })
    ) {
      return credential
    }

    const now = new Date()
    const storedUuid = credential.subOrganizationUuid.trim()

    if (storedUuid === liveUuid) {
      const [updated] = await db
        .update(doconchainSubOrgCredentials)
        .set({
          doconchainOrganizationId: liveId || credential.doconchainOrganizationId,
          name: liveName,
          updatedAt: now,
        })
        .where(eq(doconchainSubOrgCredentials.subOrganizationUuid, storedUuid))
        .returning()
      return (
        updated ?? {
          ...credential,
          doconchainOrganizationId: liveId,
          name: liveName,
          updatedAt: now,
        }
      )
    }

    const [existingLive] = await db
      .select()
      .from(doconchainSubOrgCredentials)
      .where(eq(doconchainSubOrgCredentials.subOrganizationUuid, liveUuid))
      .limit(1)

    if (existingLive?.subOrganizationUuid?.trim() === liveUuid) {
      await db
        .update(doconchainSubOrgInvites)
        .set({
          subOrganizationUuid: liveUuid,
          doconchainOrganizationId: liveId || existingLive.doconchainOrganizationId || storedUuid,
          updatedAt: now,
        })
        .where(eq(doconchainSubOrgInvites.subOrganizationUuid, storedUuid))
      return existingLive
    }

    const [inserted] = await db
      .insert(doconchainSubOrgCredentials)
      .values({
        subOrganizationUuid: liveUuid,
        doconchainOrganizationId: liveId || credential.doconchainOrganizationId,
        name: liveName,
        clientKey: credential.clientKey,
        clientSecretEncrypted: credential.clientSecretEncrypted,
        clientSecretLast4: credential.clientSecretLast4,
        createdAt: credential.createdAt,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: doconchainSubOrgCredentials.subOrganizationUuid,
        set: {
          doconchainOrganizationId: liveId || credential.doconchainOrganizationId,
          name: liveName,
          clientKey: credential.clientKey,
          clientSecretEncrypted: credential.clientSecretEncrypted,
          clientSecretLast4: credential.clientSecretLast4,
          updatedAt: now,
        },
      })
      .returning()

    await db
      .update(doconchainSubOrgInvites)
      .set({
        subOrganizationUuid: liveUuid,
        doconchainOrganizationId: liveId || credential.doconchainOrganizationId || storedUuid,
        updatedAt: now,
      })
      .where(
        or(
          eq(doconchainSubOrgInvites.subOrganizationUuid, storedUuid),
          eq(doconchainSubOrgInvites.doconchainOrganizationId, storedUuid)
        )
      )

    if (storedUuid !== liveUuid) {
      await db
        .delete(doconchainSubOrgCredentials)
        .where(eq(doconchainSubOrgCredentials.subOrganizationUuid, storedUuid))
    }

    this.log.log(
      `Repaired DocOnChain credential identity ${storedUuid.slice(0, 8)}… → ${liveUuid.slice(0, 8)}…`
    )
    return (
      inserted ?? {
        ...credential,
        subOrganizationUuid: liveUuid,
        doconchainOrganizationId: liveId || credential.doconchainOrganizationId,
        name: liveName,
        updatedAt: now,
      }
    )
  }

  private async doconchainCredentialMap(
    orgs: DoconchainSubOrgFromAdapter[]
  ): Promise<Map<string, StoredDoconchainSubOrgCredential>> {
    const rows = await this.loadAllDoconchainCredentials()
    const normalized = await Promise.all(rows.map(row => this.normalizeDoconchainCredential(row)))
    const byOrgKey = new Map<string, StoredDoconchainSubOrgCredential>()
    const claimed = new Set<string>()

    for (const org of orgs) {
      const match = findCredentialForLiveOrg(
        { id: org.id, uuid: org.uuid, name: org.name },
        normalized,
        claimed
      )
      if (!match) continue
      claimed.add(match.subOrganizationUuid)
      let credential = match
      try {
        credential = await this.alignCredentialIdentity(match, org)
      } catch (err) {
        this.log.warn(
          `Failed to repair DocOnChain credential identity for ${org.uuid || org.id}: ${err instanceof Error ? err.message : String(err)
          }`
        )
      }
      for (const key of doconchainOrgLookupKeys(org)) {
        byOrgKey.set(key, credential)
      }
      byOrgKey.set(credential.subOrganizationUuid, credential)
      const organizationId = credential.doconchainOrganizationId?.trim()
      if (organizationId) byOrgKey.set(organizationId, credential)
    }
    return byOrgKey
  }

  private async doconchainAdminMap(orgs: DoconchainSubOrgFromAdapter[]): Promise<
    Map<
      string,
      {
        adminUserId: string | null
        adminName: string | null
        adminEmail: string | null
        adminInvitePending: boolean
      }
    >
  > {
    const keys = Array.from(
      new Set(orgs.flatMap(org => doconchainOrgLookupKeys(org)).filter(Boolean))
    )
    if (keys.length === 0) return new Map()

    let links: Array<{
      uuid: string
      orgId: string | null
      qlegalSubOrgId: string | null
    }>
    try {
      links = await db
        .select({
          uuid: doconchainSubOrgInvites.subOrganizationUuid,
          orgId: doconchainSubOrgInvites.doconchainOrganizationId,
          qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId,
        })
        .from(doconchainSubOrgInvites)
        .where(
          or(
            inArray(doconchainSubOrgInvites.subOrganizationUuid, keys),
            inArray(doconchainSubOrgInvites.doconchainOrganizationId, keys)
          )
        )
    } catch (err) {
      this.log.warn(
        `DocOnChain admin invite lookup failed; retrying once: ${err instanceof Error ? err.message : String(err)
        }`
      )
      links = await db
        .select({
          uuid: doconchainSubOrgInvites.subOrganizationUuid,
          orgId: doconchainSubOrgInvites.doconchainOrganizationId,
          qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId,
        })
        .from(doconchainSubOrgInvites)
        .where(
          or(
            inArray(doconchainSubOrgInvites.subOrganizationUuid, keys),
            inArray(doconchainSubOrgInvites.doconchainOrganizationId, keys)
          )
        )
    }

    const subOrgIds = Array.from(
      new Set(links.map(link => link.qlegalSubOrgId).filter((id): id is string => Boolean(id)))
    )
    if (subOrgIds.length === 0) return new Map()

    const inviteRows = await db
      .select({
        subOrgId: subOrgAdminInvites.subOrgId,
        userId: subOrgAdminInvites.userId,
        inviteEmail: subOrgAdminInvites.email,
        inviteAdminName: subOrgAdminInvites.adminName,
        name: users.name,
        email: users.email,
        acceptedAt: subOrgAdminInvites.acceptedAt,
        platformRole: users.platformRole,
      })
      .from(subOrgAdminInvites)
      .leftJoin(users, eq(subOrgAdminInvites.userId, users.id))
      .where(inArray(subOrgAdminInvites.subOrgId, subOrgIds))

    const ownerRows = await db
      .select({
        subOrgId: subOrgs.id,
        userId: users.id,
        name: users.name,
        email: users.email,
        platformRole: users.platformRole,
      })
      .from(subOrgs)
      .innerJoin(users, eq(subOrgs.ownerId, users.id))
      .where(inArray(subOrgs.id, subOrgIds))

    const inviteBySubOrg = new Map(inviteRows.map(row => [row.subOrgId, row]))
    const ownerBySubOrg = new Map(ownerRows.map(row => [row.subOrgId, row]))
    const adminUserIds = Array.from(
      new Set(
        [...inviteRows, ...ownerRows]
          .map(row => ("userId" in row ? row.userId : null))
          .filter((id): id is string => Boolean(id))
      )
    )
    const signedInUserIds = new Set<string>()
    if (adminUserIds.length > 0) {
      const accountRows = await db
        .select({ userId: accounts.userId })
        .from(accounts)
        .where(inArray(accounts.userId, adminUserIds))
      for (const row of accountRows) {
        if (row.userId) signedInUserIds.add(row.userId)
      }
    }
    const admins = new Map<
      string,
      {
        adminUserId: string | null
        adminName: string | null
        adminEmail: string | null
        adminInvitePending: boolean
      }
    >()

    const orgByKey = new Map<string, DoconchainSubOrgFromAdapter>()
    for (const org of orgs) {
      for (const key of doconchainOrgLookupKeys(org)) {
        orgByKey.set(key, org)
      }
    }

    for (const link of links) {
      const linkUuid = link.uuid?.trim()
      const linkOrgId = link.orgId?.trim()
      const subOrgId = link.qlegalSubOrgId
      if (!subOrgId) continue
      const live =
        (linkUuid ? orgByKey.get(linkUuid) : undefined) ??
        (linkOrgId ? orgByKey.get(linkOrgId) : undefined)
      const invite = inviteBySubOrg.get(subOrgId)
      const owner = ownerBySubOrg.get(subOrgId)
      const inviteEmail = invite?.inviteEmail?.trim() || invite?.email?.trim() || null
      const inviteName =
        invite?.inviteAdminName?.trim() || invite?.name?.trim() || inviteEmail || null
      const adminFromInvite = inviteEmail
        ? {
          userId: invite?.userId ?? null,
          name: inviteName,
          email: inviteEmail,
          acceptedAt: invite?.acceptedAt ?? null,
        }
        : null
      const adminFromOwner =
        owner?.platformRole === "sub_org_admin" && owner.userId && owner.email ? owner : null
      const admin = adminFromInvite ?? adminFromOwner
      if (!admin?.email) continue

      const entry = {
        adminUserId: admin.userId,
        adminName: admin.name?.trim() || null,
        adminEmail: admin.email.trim().toLowerCase(),
        adminInvitePending:
          invite !== undefined &&
          !invite.acceptedAt &&
          (!admin.userId || !signedInUserIds.has(admin.userId)),
      }

      const indexKeys = new Set<string>()
      if (linkUuid) indexKeys.add(linkUuid)
      if (linkOrgId) indexKeys.add(linkOrgId)
      for (const key of live ? doconchainOrgLookupKeys(live) : []) {
        indexKeys.add(key)
      }
      for (const key of indexKeys) {
        admins.set(key, entry)
      }

      const liveUuid = live?.uuid?.trim()
      if (liveUuid && linkUuid && liveUuid !== linkUuid) {
        try {
          await db
            .update(doconchainSubOrgInvites)
            .set({
              subOrganizationUuid: liveUuid,
              doconchainOrganizationId:
                pickNumericDoconchainId(live?.id, linkOrgId) || linkOrgId || liveUuid,
              updatedAt: new Date(),
            })
            .where(eq(doconchainSubOrgInvites.subOrganizationUuid, linkUuid))
        } catch (err) {
          this.log.warn(
            `Failed to repair DocOnChain invite uuid ${linkUuid.slice(0, 8)}…: ${err instanceof Error ? err.message : String(err)
            }`
          )
        }
      }
    }
    return admins
  }

  private async upsertDoconchainCredential(
    org: DoconchainSubOrgFromAdapter
  ): Promise<StoredDoconchainSubOrgCredential | null> {
    const subOrganizationUuid = org.uuid?.trim() || org.id?.trim()
    const clientKey = org.clientKey?.trim() || org.clientId?.trim()
    const clientSecret = org.clientSecret?.trim()
    if (!subOrganizationUuid || !clientKey || !clientSecret) {
      this.log.warn(
        `Skipping DocOnChain credential save for ${org.name || "sub-org"}: missing ${[
          !subOrganizationUuid ? "id/uuid" : null,
          !clientKey ? "client key" : null,
          !clientSecret ? "client secret" : null,
        ]
          .filter(Boolean)
          .join(", ")}`
      )
      return null
    }

    const now = new Date()
    const clientSecretEncrypted = encryptEnvelopeString(clientSecret, env.DATA_ENCRYPTION_KEY)
    const clientSecretLast4 = clientSecret.slice(-4)
    const organizationId = pickNumericDoconchainId(org.id, org.uuid) || org.id?.trim() || null
    const [row] = await db
      .insert(doconchainSubOrgCredentials)
      .values({
        subOrganizationUuid,
        doconchainOrganizationId: organizationId,
        name: org.name,
        clientKey,
        clientSecretEncrypted,
        clientSecretLast4,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: doconchainSubOrgCredentials.subOrganizationUuid,
        set: {
          doconchainOrganizationId: organizationId,
          name: org.name,
          clientKey,
          clientSecretEncrypted,
          clientSecretLast4,
          updatedAt: now,
        },
      })
      .returning()
    return row ?? null
  }

  private async findDoconchainCredential(id: string): Promise<StoredDoconchainSubOrgCredential> {
    const target = id.trim()
    if (!target) throw new BadRequestException("DocOnChain sub-organization id is required")
    const [row] = await db
      .select()
      .from(doconchainSubOrgCredentials)
      .where(
        or(
          eq(doconchainSubOrgCredentials.subOrganizationUuid, target),
          eq(doconchainSubOrgCredentials.doconchainOrganizationId, target)
        )
      )
      .limit(1)
    if (row) return this.normalizeDoconchainCredential(row)

    // Last resort: DocOnChain may have rotated uuid vs numeric id — match via live list + name.
    try {
      const liveOrgs = await this.dc.fetchSubOrganizations()
      const live = liveOrgs.find(org => doconchainOrgLookupKeys(org).includes(target)) ?? null
      if (live) {
        const all = await this.loadAllDoconchainCredentials()
        const match = findCredentialForLiveOrg(
          { id: live.id, uuid: live.uuid, name: live.name },
          all,
          new Set()
        )
        if (match) {
          const repaired = await this.alignCredentialIdentity(match, live)
          return this.normalizeDoconchainCredential(repaired)
        }
      }
    } catch (err) {
      this.log.warn(
        `DocOnChain credential fallback lookup failed for ${target.slice(0, 12)}: ${err instanceof Error ? err.message : String(err)
        }`
      )
    }

    throw new NotFoundException(
      "No stored client credentials for this sub-organization. Credentials are saved when DocOnChain returns them at create time."
    )
  }

  private async subOrgMemberCount(org: typeof subOrgs.$inferSelect): Promise<number> {
    const enpIds = await db
      .select({ userId: enpProfiles.userId })
      .from(enpProfiles)
      .where(eq(enpProfiles.subOrgId, org.id))
    const clientIds = await db
      .select({ userId: clientProfiles.userId })
      .from(clientProfiles)
      .where(eq(clientProfiles.firmSubOrgId, org.id))
    const ids = new Set([...enpIds.map(r => r.userId), ...clientIds.map(r => r.userId)])
    ids.add(org.ownerId)
    return ids.size
  }

  private async ownerDisplayName(ownerId: string): Promise<string> {
    const [owner] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, ownerId))
      .limit(1)
    return owner?.name ?? "Unknown"
  }

  private async toSubOrgDto(row: typeof subOrgs.$inferSelect) {
    const memberCount = await this.subOrgMemberCount(row)
    const ownerName = await this.ownerDisplayName(row.ownerId)
    return {
      id: row.id,
      name: row.name,
      slug: slugify(row.name, row.id),
      description: null as string | null,
      logoUrl: firmLogoUrl(row.logoFileObjectId),
      primaryColor: row.primaryColor,
      accentColor: row.accentColor,
      kind: row.kind,
      ownerName,
      memberCount,
      isActive: row.deletedAt === null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }
  }

  private deriveAppRole(
    platformRole:
      | "none"
      | "admin"
      | "super_admin"
      | "sub_org_admin"
      | "secretary"
      | "warehouse"
      | "accounting"
      | "sales",
    hasEnp: boolean,
    hasClient: boolean
  ):
    | "enp"
    | "client"
    | "admin"
    | "super_admin"
    | "sub_org_admin"
    | "secretary"
    | "warehouse"
    | "accounting"
    | "sales" {
    if (platformRole === "super_admin") return "super_admin"
    if (platformRole === "admin") return "admin"
    if (platformRole === "sub_org_admin") return "sub_org_admin"
    if (platformRole === "secretary") return "secretary"
    if (platformRole === "warehouse") return "warehouse"
    if (platformRole === "accounting") return "accounting"
    if (platformRole === "sales") return "sales"
    if (hasEnp) return "enp"
    if (hasClient) return "client"
    return "client"
  }

  async getDashboardStats(ctx?: QlegalSessionContext | null) {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const scope = tenantSubOrgIds(ctx)

    if (scope) {
      return this.getDashboardStatsForTenant(scope, monthStart)
    }

    const [userAll] = await db.select({ n: count() }).from(users)
    const [userActive] = await db.select({ n: count() }).from(users).where(isNull(users.deletedAt))
    const [enpTotal] = await db.select({ n: count() }).from(enpProfiles)
    const [clientTotal] = await db.select({ n: count() }).from(clientProfiles)
    const [hvPending] = await db
      .select({ n: count() })
      .from(hypervergeTransactions)
      .where(
        and(
          isNull(hypervergeTransactions.deletedAt),
          eq(hypervergeTransactions.status, "needs_review"),
          sql`coalesce(${hypervergeTransactions.rawResponseJson}->>'workflowKind', 'onboarding') <> 'liveness'`
        )
      )
    const [orgActive] = await db
      .select({ n: count() })
      .from(subOrgs)
      .where(isNull(subOrgs.deletedAt))
    const [payTotal] = await db.select({ n: count() }).from(paymentIntents)
    const [failedSyncRow] = await db
      .select({ n: count() })
      .from(registryActs)
      .where(eq(registryActs.scStatus, "sync_failed"))

    const succeededPayments = await db
      .select({
        amount: paymentIntents.amount,
        paidAt: paymentIntents.paidAt,
        createdAt: paymentIntents.createdAt,
      })
      .from(paymentIntents)
      .where(eq(paymentIntents.status, "succeeded"))
    let revenueThisMonth = 0
    let revenuePaid = 0
    for (const p of succeededPayments) {
      revenuePaid += p.amount
      const d = p.paidAt ?? p.createdAt
      if (d >= monthStart) revenueThisMonth += p.amount
    }

    const pendingPayments = await db
      .select({ amount: paymentIntents.amount })
      .from(paymentIntents)
      .where(inArray(paymentIntents.status, ["pending", "processing"]))
    let revenuePending = 0
    for (const p of pendingPayments) {
      revenuePending += p.amount
    }

    return {
      totalUsers: Number(userAll?.n ?? 0),
      activeUsers: Number(userActive?.n ?? 0),
      totalEnps: Number(enpTotal?.n ?? 0),
      totalClients: Number(clientTotal?.n ?? 0),
      pendingVerifications: Number(hvPending?.n ?? 0),
      activeSubOrgs: Number(orgActive?.n ?? 0),
      totalPayments: Number(payTotal?.n ?? 0),
      revenueThisMonth,
      revenuePaid,
      revenuePending,
      failedSyncs: Number(failedSyncRow?.n ?? 0),
    }
  }

  private async getDashboardStatsForTenant(subOrgIds: string[], monthStart: Date) {
    if (subOrgIds.length === 0) {
      return {
        totalUsers: 0,
        activeUsers: 0,
        totalEnps: 0,
        totalClients: 0,
        pendingVerifications: 0,
        activeSubOrgs: 0,
        totalPayments: 0,
        revenueThisMonth: 0,
        revenuePaid: 0,
        revenuePending: 0,
        failedSyncs: 0,
      }
    }

    const tenantUserIds = await this.userIdsInTenant(subOrgIds)
    const [userAll] =
      tenantUserIds.length === 0
        ? [{ n: 0 }]
        : await db.select({ n: count() }).from(users).where(inArray(users.id, tenantUserIds))
    const [userActive] =
      tenantUserIds.length === 0
        ? [{ n: 0 }]
        : await db
          .select({ n: count() })
          .from(users)
          .where(and(inArray(users.id, tenantUserIds), isNull(users.deletedAt)))
    const [enpTotal] = await db
      .select({ n: count() })
      .from(enpProfiles)
      .where(inArray(enpProfiles.subOrgId, subOrgIds))
    const [clientTotal] = await db
      .select({ n: count() })
      .from(clientProfiles)
      .where(inArray(clientProfiles.firmSubOrgId, subOrgIds))
    const [hvPending] =
      tenantUserIds.length === 0
        ? [{ n: 0 }]
        : await db
          .select({ n: count() })
          .from(hypervergeTransactions)
          .where(
            and(
              inArray(hypervergeTransactions.userId, tenantUserIds),
              isNull(hypervergeTransactions.deletedAt),
              eq(hypervergeTransactions.status, "needs_review"),
              sql`coalesce(${hypervergeTransactions.rawResponseJson}->>'workflowKind', 'onboarding') <> 'liveness'`
            )
          )
    const [orgActive] = await db
      .select({ n: count() })
      .from(subOrgs)
      .where(and(inArray(subOrgs.id, subOrgIds), isNull(subOrgs.deletedAt)))
    const paymentRows = await this.payments.findAllForAdmin(subOrgIds)
    const succeededPayments = paymentRows.filter(p => p.status === "succeeded")
    let revenueThisMonth = 0
    let revenuePaid = 0
    for (const p of succeededPayments) {
      revenuePaid += p.amount
      const d = p.paidAt ? new Date(p.paidAt) : new Date(p.createdAt)
      if (d >= monthStart) revenueThisMonth += p.amount
    }
    let revenuePending = 0
    for (const p of paymentRows) {
      if (p.status === "pending" || p.status === "processing") revenuePending += p.amount
    }
    const [failedSyncRow] =
      tenantUserIds.length === 0
        ? [{ n: 0 }]
        : await db
          .select({ n: count() })
          .from(registryActs)
          .where(
            and(
              eq(registryActs.scStatus, "sync_failed"),
              inArray(registryActs.enpUserId, tenantUserIds)
            )
          )

    return {
      totalUsers: Number(userAll?.n ?? 0),
      activeUsers: Number(userActive?.n ?? 0),
      totalEnps: Number(enpTotal?.n ?? 0),
      totalClients: Number(clientTotal?.n ?? 0),
      pendingVerifications: Number(hvPending?.n ?? 0),
      activeSubOrgs: Number(orgActive?.n ?? 0),
      totalPayments: paymentRows.length,
      revenueThisMonth,
      revenuePaid,
      revenuePending,
      failedSyncs: Number(failedSyncRow?.n ?? 0),
    }
  }

  async listUsers(
    input: Partial<AdminListUsersInput> = {},
    ctx?: QlegalSessionContext | null
  ): Promise<AdminListUsersResult> {
    const page = input.page ?? 0
    const limit = input.limit ?? 10
    const offset = page * limit
    const createdAtPreset = input.createdAtPreset ?? "all"
    const certificateFilter = input.certificateFilter ?? "all"
    const scope = tenantSubOrgIds(ctx)
    const tenantUserIds = scope ? await this.userIdsInTenant(scope) : null
    const emptySummary: AdminUserSummary = {
      total: 0,
      active: 0,
      deactivated: 0,
      enps: 0,
      clients: 0,
      qlearnCertificates: 0,
      issuedToday: 0,
      certificateIssuanceDaily: certificateDailyWindow(7),
    }

    if (tenantUserIds && tenantUserIds.length === 0) {
      return { items: [], total: 0, page, limit, summary: emptySummary }
    }

    const filters: SQL[] = []
    if (tenantUserIds) filters.push(inArray(users.id, tenantUserIds))
    if (!input.includeDeleted) filters.push(isNull(users.deletedAt))

    const createdFrom = datePresetStart(createdAtPreset)
    if (createdFrom) filters.push(gte(users.createdAt, createdFrom))

    const certificateFrom = certificateFilterStart(certificateFilter)
    if (certificateFilter === "qlearn") {
      filters.push(ilike(enpProfiles.certificateId, "QLRN-%"))
    } else if (certificateFrom) {
      filters.push(
        and(
          ilike(enpProfiles.certificateId, "QLRN-%"),
          gte(enpProfiles.courseCompletedAt, certificateFrom)
        )!
      )
    }

    const role = input.role
    if (role === "enp") {
      filters.push(and(eq(users.platformRole, "none"), sql`${enpProfiles.userId} is not null`)!)
    } else if (role === "client") {
      filters.push(and(eq(users.platformRole, "none"), sql`${enpProfiles.userId} is null`)!)
    } else if (role) {
      filters.push(eq(users.platformRole, role))
    }

    if (input.subOrgId) {
      filters.push(eq(enpProfiles.subOrgId, input.subOrgId))
    }

    if (input.accountTier) {
      filters.push(eq(users.accountTier, input.accountTier))
    }

    const search = input.search?.trim()
    if (search) {
      const like = `%${search}%`
      filters.push(
        or(
          ilike(users.id, like),
          ilike(users.name, like),
          ilike(users.email, like),
          ilike(enpProfiles.phoneE164, like),
          ilike(clientProfiles.phoneE164, like)
        )!
      )
    }

    const where = filters.length > 0 ? and(...filters) : undefined
    const selectShape = {
      user: users,
      enp: enpProfiles,
      client: clientProfiles,
      subOrgName: subOrgs.name,
    }
    const withUserJoins = <T extends { from: (table: typeof users) => unknown }>(query: T) =>
      (
        query.from(users) as {
          leftJoin: (
            table: unknown,
            on: SQL | undefined
          ) => {
            leftJoin: (
              table: unknown,
              on: SQL | undefined
            ) => {
              leftJoin: (
                table: unknown,
                on: SQL | undefined
              ) => {
                where: (where: SQL | undefined) => unknown
              }
            }
          }
        }
      )
        .leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
        .leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
        .leftJoin(
          subOrgs,
          and(
            eq(subOrgs.id, enpProfiles.subOrgId),
            eq(subOrgs.kind, "firm"),
            isNull(subOrgs.deletedAt)
          )
        )

    const [countRow] = (await (
      withUserJoins(db.select({ n: count() })) as {
        where: (where: SQL | undefined) => Promise<Array<{ n: number }>>
      }
    ).where(where)) ?? [{ n: 0 }]
    const summaryRows = await (
      withUserJoins(db.select(selectShape)) as {
        where: (where: SQL | undefined) => Promise<
          Array<{
            user: typeof users.$inferSelect
            enp: typeof enpProfiles.$inferSelect | null
            client: typeof clientProfiles.$inferSelect | null
            subOrgName: string | null
          }>
        >
      }
    ).where(where)
    const rows = await (
      withUserJoins(db.select(selectShape)) as {
        where: (where: SQL | undefined) => {
          orderBy: (orderBy: SQL) => {
            limit: (limit: number) => { offset: (offset: number) => Promise<typeof summaryRows> }
          }
        }
      }
    )
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(limit)
      .offset(offset)

    return {
      items: rows.map(row => this.toAdminUser(row)),
      total: Number(countRow?.n ?? 0),
      page,
      limit,
      summary: this.buildAdminUserSummary(summaryRows),
    }
  }

  async listSecretaries(ctx?: QlegalSessionContext | null): Promise<AdminSecretary[]> {
    const subOrgId = this.requireSingleSubOrgAdminScope(ctx)
    const rows = await db
      .select({
        user: users,
        subOrgId: secretarySubOrgMemberships.subOrgId,
        subOrgName: subOrgs.name,
        kind: secretarySubOrgMemberships.kind,
      })
      .from(secretarySubOrgMemberships)
      .innerJoin(users, eq(users.id, secretarySubOrgMemberships.secretaryUserId))
      .innerJoin(subOrgs, eq(subOrgs.id, secretarySubOrgMemberships.subOrgId))
      .where(
        and(eq(secretarySubOrgMemberships.subOrgId, subOrgId), eq(users.platformRole, "secretary"))
      )
      .orderBy(desc(users.createdAt))
    const [pendingInvites, [subOrg], coveredEnpCount] = await Promise.all([
      db
        .select()
        .from(secretaryInvites)
        .where(
          and(
            eq(secretaryInvites.subOrgId, subOrgId),
            isNull(secretaryInvites.acceptedAt),
            isNull(secretaryInvites.revokedAt),
            gt(secretaryInvites.expiresAt, new Date())
          )
        ),
      db.select({ name: subOrgs.name }).from(subOrgs).where(eq(subOrgs.id, subOrgId)).limit(1),
      this.secretaryCoverageForSubOrg(subOrgId),
    ])
    const subOrgName = subOrg?.name ?? rows[0]?.subOrgName ?? "Sub-organization"
    return [
      ...pendingInvites.map(invite =>
        this.toPendingAdminSecretary({ invite, subOrgId, subOrgName, coveredEnpCount })
      ),
      ...rows.map(row => this.toAdminSecretary({ ...row, coveredEnpCount })),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  private toAdminUser(row: {
    user: typeof users.$inferSelect
    enp: typeof enpProfiles.$inferSelect | null
    client: typeof clientProfiles.$inferSelect | null
    subOrgName: string | null
  }): AdminUser {
    const { user: u, enp, client } = row
    const role = this.deriveAppRole(u.platformRole ?? "none", Boolean(enp), Boolean(client))
    const phone = (enp?.phoneE164 ?? client?.phoneE164)?.trim() || null

    let identityStatus: AdminUser["identityStatus"] = "unverified"
    let certificateStatus: AdminUser["certificateStatus"] = "none"
    if (enp) {
      if (enp.identityStatus === "pending") identityStatus = "pending"
      else if (enp.identityStatus === "verified") identityStatus = "verified"
      else if (enp.identityStatus === "failed") identityStatus = "rejected"

      if (enp.certificateStatus === "none") certificateStatus = "none"
      else if (enp.certificateStatus === "certified") certificateStatus = "active"
      else if (enp.certificateStatus === "revoked") certificateStatus = "revoked"
    }

    return {
      id: u.id,
      email: u.email,
      name: u.name,
      phone,
      role,
      complianceAuditAccess: u.complianceAuditAccess ?? false,
      emailMfaEnabled: u.emailMfaEnabled,
      kycBypass: u.kycBypass,
      accountTier: u.accountTier === "enterprise" ? "enterprise" : "normal",
      identityStatus,
      certificateStatus,
      ...(enp
        ? {
          certificateId: enp.certificateId,
          hasQlearnCertificate: isQlearnCertificateNumber(enp.certificateId),
          certificateFileObjectId: enp.certificateFileObjectId,
          courseCompletedAt: enp.courseCompletedAt?.toISOString() ?? null,
          scCommissionStatus: mapAdminScCommissionStatus(enp.scCommissionStatus),
          scCommissionStatusAdminOverride: enp.scCommissionStatusAdminOverride ?? false,
        }
        : {}),
      isActive: u.deletedAt === null,
      createdAt: u.createdAt.toISOString(),
      subOrgName: enp ? row.subOrgName : null,
    }
  }

  private buildAdminUserSummary(
    rows: Array<{
      user: typeof users.$inferSelect
      enp: typeof enpProfiles.$inferSelect | null
      client: typeof clientProfiles.$inferSelect | null
      subOrgName: string | null
    }>
  ): AdminUserSummary {
    const certificateIssuanceDaily = certificateDailyWindow(7)
    const dailyByDate = new Map(certificateIssuanceDaily.map(day => [day.date, day]))
    let active = 0
    let deactivated = 0
    let enps = 0
    let clients = 0
    let qlearnCertificates = 0
    let issuedToday = 0
    const todayStart = startOfLocalDay(new Date())

    for (const row of rows) {
      if (row.user.deletedAt === null) active += 1
      else deactivated += 1

      const dto = this.toAdminUser(row)
      if (dto.role === "enp") enps += 1
      if (dto.role === "client") clients += 1
      if (!dto.hasQlearnCertificate || !dto.courseCompletedAt) continue

      qlearnCertificates += 1
      const issuedAt = new Date(dto.courseCompletedAt)
      if (Number.isNaN(issuedAt.getTime())) continue
      if (issuedAt >= todayStart) issuedToday += 1
      const date = startOfLocalDay(issuedAt).toISOString().slice(0, 10)
      const daily = dailyByDate.get(date)
      if (daily) daily.count += 1
    }

    return {
      total: rows.length,
      active,
      deactivated,
      enps,
      clients,
      qlearnCertificates,
      issuedToday,
      certificateIssuanceDaily,
    }
  }

  async createSecretary(
    input: AdminCreateSecretaryInput,
    actorUserId: string,
    ctx?: QlegalSessionContext | null
  ): Promise<AdminCreateSecretaryResult> {
    const subOrgId = this.requireSingleSubOrgAdminScope(ctx)
    const name = input.name.trim()
    const email = input.email.trim().toLowerCase()
    const kind = input.kind ?? "enp"
    if (!name) throw new BadRequestException("Secretary name is required")
    const [subOrg] = await db
      .select({ id: subOrgs.id, name: subOrgs.name })
      .from(subOrgs)
      .where(eq(subOrgs.id, subOrgId))
      .limit(1)
    if (!subOrg) throw new NotFoundException(`Sub-organization ${subOrgId} not found`)
    const coveredEnpCount = await this.secretaryCoverageForSubOrg(subOrgId)

    const [existingUser] = await db
      .select({ id: users.id, deletedAt: users.deletedAt })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`)
      .limit(1)
    if (existingUser && !existingUser.deletedAt) {
      throw new BadRequestException(
        "An account with this email already exists. Use an email that has not signed up yet."
      )
    }
    if (existingUser?.deletedAt) {
      throw new BadRequestException(
        "A deleted user with this email already exists. Restore or permanently resolve it before inviting a secretary."
      )
    }

    const [pendingAdminInvite] = await db
      .select({ id: subOrgAdminInvites.id })
      .from(subOrgAdminInvites)
      .where(
        and(sql`lower(${subOrgAdminInvites.email}) = ${email}`, isNull(subOrgAdminInvites.acceptedAt))
      )
      .limit(1)
    if (pendingAdminInvite) {
      throw new BadRequestException(
        "This email is already reserved for a sub-organization admin. Use a different email."
      )
    }

    const now = new Date()
    const expiresAt = new Date(now.getTime() + SUB_ORG_ADMIN_INVITE_TTL_MS)
    const [pendingInvite] = await db
      .select()
      .from(secretaryInvites)
      .where(
        and(
          sql`lower(${secretaryInvites.email}) = ${email}`,
          isNull(secretaryInvites.acceptedAt),
          isNull(secretaryInvites.revokedAt)
        )
      )
      .limit(1)
    if (
      pendingInvite &&
      pendingInvite.subOrgId !== subOrgId &&
      pendingInvite.expiresAt.getTime() > now.getTime()
    ) {
      throw new BadRequestException(
        "This email already has a pending secretary invite from another sub-organization."
      )
    }

    const invite = await db.transaction(async tx => {
      // Re-inviting (or taking over an expired invite) refreshes the same placeholder row.
      const [saved] = pendingInvite
        ? await tx
          .update(secretaryInvites)
          .set({
            subOrgId,
            email,
            name,
            kind,
            createdByUserId: actorUserId,
            expiresAt,
            updatedAt: now,
          })
          .where(eq(secretaryInvites.id, pendingInvite.id))
          .returning()
        : await tx
          .insert(secretaryInvites)
          .values({
            subOrgId,
            email,
            name,
            kind,
            createdByUserId: actorUserId,
            expiresAt,
            createdAt: now,
            updatedAt: now,
          })
          .returning()
      if (!saved) throw new Error("Failed to save secretary invite")

      await tx.insert(auditEvents).values({
        actorUserId,
        subOrgId,
        eventType: "sub_org_secretary_invited",
        targetTable: "secretary_invites",
        targetId: saved.id,
        payload: { email, kind },
      })

      return saved
    })

    await this.sendSecretaryInviteEmail({ email, name, orgName: subOrg.name, kind })

    return this.toPendingAdminSecretary({
      invite,
      subOrgId,
      subOrgName: subOrg.name,
      coveredEnpCount,
    })
  }

  async deactivateSecretary(
    secretaryUserId: string,
    actorUserId: string,
    ctx?: QlegalSessionContext | null
  ): Promise<{ ok: true }> {
    const subOrgId = this.requireSingleSubOrgAdminScope(ctx)

    const [pendingInvite] = await db
      .select({ id: secretaryInvites.id, email: secretaryInvites.email })
      .from(secretaryInvites)
      .where(
        and(
          eq(secretaryInvites.id, secretaryUserId),
          eq(secretaryInvites.subOrgId, subOrgId),
          isNull(secretaryInvites.acceptedAt),
          isNull(secretaryInvites.revokedAt)
        )
      )
      .limit(1)
    if (pendingInvite) {
      const now = new Date()
      await db.transaction(async tx => {
        await tx
          .update(secretaryInvites)
          .set({ revokedAt: now, updatedAt: now })
          .where(eq(secretaryInvites.id, pendingInvite.id))
        await tx.insert(auditEvents).values({
          actorUserId,
          subOrgId,
          eventType: "sub_org_secretary_invite_revoked",
          targetTable: "secretary_invites",
          targetId: pendingInvite.id,
          payload: { email: pendingInvite.email },
        })
      })
      return { ok: true as const }
    }

    const [membership] = await db
      .select({ id: secretarySubOrgMemberships.id })
      .from(secretarySubOrgMemberships)
      .where(
        and(
          eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
          eq(secretarySubOrgMemberships.subOrgId, subOrgId)
        )
      )
      .limit(1)
    if (!membership)
      throw new ForbiddenException("Secretary is not assigned to this sub-organization")
    const [secretary] = await db.select().from(users).where(eq(users.id, secretaryUserId)).limit(1)
    if (!secretary) throw new NotFoundException(`Secretary ${secretaryUserId} not found`)
    if (secretary.platformRole !== "secretary") {
      throw new BadRequestException("User is not a secretary account")
    }
    if (secretary.deletedAt) return { ok: true as const }

    const now = new Date()
    await db.transaction(async tx => {
      await tx
        .update(users)
        .set({ deletedAt: now, updatedAt: now })
        .where(eq(users.id, secretaryUserId))

      await tx.insert(auditEvents).values({
        actorUserId,
        subOrgId,
        eventType: "sub_org_secretary_deactivated",
        targetTable: "users",
        targetId: secretaryUserId,
        payload: { subOrgId },
      })
    })

    return { ok: true as const }
  }

  async updateUserRole(
    userId: string,
    role: "enp" | "client" | "admin" | "super_admin" | "sub_org_admin",
    actorUserId: string
  ) {
    const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
    if (!u) throw new NotFoundException(`User ${userId} not found`)

    let platform: "none" | "admin" | "super_admin" | "sub_org_admin" = "none"
    if (role === "admin" || role === "super_admin" || role === "sub_org_admin") {
      platform = role
    }

    await db
      .update(users)
      .set({ platformRole: platform, updatedAt: new Date() })
      .where(eq(users.id, userId))

    await this.insertAudit(actorUserId, "admin_user_role_updated", "users", userId, { role })

    const [after] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
    const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
    const [client] = await db
      .select()
      .from(clientProfiles)
      .where(eq(clientProfiles.userId, userId))
      .limit(1)
    const r = this.deriveAppRole(after!.platformRole ?? "none", Boolean(enp), Boolean(client))

    let identityStatus: "unverified" | "pending" | "verified" | "rejected" | "expired" =
      "unverified"
    let certificateStatus:
      | "none"
      | "studying"
      | "scheduled"
      | "failed"
      | "passed"
      | "active"
      | "expired"
      | "revoked" = "none"
    if (enp) {
      if (enp.identityStatus === "pending") identityStatus = "pending"
      else if (enp.identityStatus === "verified") identityStatus = "verified"
      else if (enp.identityStatus === "failed") identityStatus = "rejected"
      if (enp.certificateStatus === "none") certificateStatus = "none"
      else if (enp.certificateStatus === "certified") certificateStatus = "active"
      else if (enp.certificateStatus === "revoked") certificateStatus = "revoked"
    }

    return {
      id: after!.id,
      email: after!.email,
      name: after!.name,
      phone: (enp?.phoneE164 ?? client?.phoneE164)?.trim() || null,
      role: r,
      complianceAuditAccess: after!.complianceAuditAccess ?? false,
      accountTier: after!.accountTier === "enterprise" ? ("enterprise" as const) : ("normal" as const),
      identityStatus,
      certificateStatus,
      isActive: after!.deletedAt === null,
      createdAt: after!.createdAt.toISOString(),
    }
  }

  async setUserEmailMfa(userId: string, enabled: boolean, actorUserId: string): Promise<AdminUser> {
    const now = new Date()
    const [updated] = await db
      .update(users)
      .set({ emailMfaEnabled: enabled, updatedAt: now })
      .where(eq(users.id, userId))
      .returning()
    if (!updated) throw new NotFoundException(`User ${userId} not found`)

    invalidateEmailMfaPreferenceCache(userId)
    if (!enabled) {
      await db
        .update(sessions)
        .set({ mfaRequiredAt: null, mfaVerifiedAt: now, updatedAt: now })
        .where(eq(sessions.userId, userId))
    }

    await this.insertAudit(actorUserId, "admin_user_email_mfa_changed", "users", userId, {
      enabled,
      actorId: actorUserId,
    })

    const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
    const [client] = await db
      .select()
      .from(clientProfiles)
      .where(eq(clientProfiles.userId, userId))
      .limit(1)
    const [subOrg] = enp?.subOrgId
      ? await db
          .select({ name: subOrgs.name })
          .from(subOrgs)
          .where(
            and(
              eq(subOrgs.id, enp.subOrgId),
              eq(subOrgs.kind, "firm"),
              isNull(subOrgs.deletedAt)
            )
          )
          .limit(1)
      : []
    return this.toAdminUser({
      user: updated,
      enp: enp ?? null,
      client: client ?? null,
      subOrgName: subOrg?.name ?? null,
    })
  }

  async setUserKycBypass(userId: string, enabled: boolean, actorUserId: string): Promise<AdminUser> {
    const now = new Date()
    const [updated] = await db
      .update(users)
      .set({ kycBypass: enabled, updatedAt: now })
      .where(eq(users.id, userId))
      .returning()
    if (!updated) throw new NotFoundException(`User ${userId} not found`)

    if (enabled) {
      const verified = {
        identityStatus: "verified" as const,
        identityVerifiedAt: now,
        identityLastExpiredAt: null,
        identityReviewReason: null,
        identityReverifyReason: null,
        updatedAt: now,
      }
      await db.update(enpProfiles).set(verified).where(eq(enpProfiles.userId, userId))
      await db
        .update(clientProfiles)
        .set({
          identityStatus: "verified",
          identityVerifiedAt: now,
          identityLastExpiredAt: null,
          identityReviewReason: null,
          updatedAt: now,
        })
        .where(eq(clientProfiles.userId, userId))
    } else {
      // Only profiles that never completed a real HyperVerge check go back to unverified.
      const unverified = { identityStatus: "unverified" as const, identityVerifiedAt: null, updatedAt: now }
      await db
        .update(enpProfiles)
        .set(unverified)
        .where(and(eq(enpProfiles.userId, userId), isNull(enpProfiles.latestHypervergeTxnId)))
      await db
        .update(clientProfiles)
        .set(unverified)
        .where(and(eq(clientProfiles.userId, userId), isNull(clientProfiles.latestHypervergeTxnId)))
    }

    await this.insertAudit(actorUserId, "admin_user_kyc_bypass_changed", "users", userId, {
      enabled,
      actorId: actorUserId,
    })

    const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
    const [client] = await db
      .select()
      .from(clientProfiles)
      .where(eq(clientProfiles.userId, userId))
      .limit(1)
    return this.toAdminUser({
      user: updated,
      enp: enp ?? null,
      client: client ?? null,
      subOrgName: null,
    })
  }

  async setUserAccountTier(
    userId: string,
    accountTier: AccountTier,
    actorUserId: string
  ): Promise<AdminUser> {
    const [existing] = await db
      .select({ accountTier: users.accountTier })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    if (!existing) throw new NotFoundException(`User ${userId} not found`)

    const [updated] = await db
      .update(users)
      .set({ accountTier, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning()
    if (!updated) throw new NotFoundException(`User ${userId} not found`)

    if (existing.accountTier !== accountTier) {
      await this.insertAudit(actorUserId, "admin_user_account_tier_changed", "users", userId, {
        from: existing.accountTier,
        to: accountTier,
        actorId: actorUserId,
      })
    }

    const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
    const [client] = await db
      .select()
      .from(clientProfiles)
      .where(eq(clientProfiles.userId, userId))
      .limit(1)
    const [subOrg] = enp?.subOrgId
      ? await db
          .select({ name: subOrgs.name })
          .from(subOrgs)
          .where(
            and(eq(subOrgs.id, enp.subOrgId), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt))
          )
          .limit(1)
      : []
    return this.toAdminUser({
      user: updated,
      enp: enp ?? null,
      client: client ?? null,
      subOrgName: subOrg?.name ?? null,
    })
  }

  async promoteUserToEnp(userId: string, actorUserId: string): Promise<{ created: boolean }> {
    const result = await promoteUserToEnp(userId)
    await this.insertAudit(actorUserId, "admin_user_promoted_to_enp", "enp_profiles", userId, {
      created: result.created,
      actorId: actorUserId,
    })
    return result
  }

  listEnpCommissionCertificates(status: "pending" | "approved" | "rejected" | "all") {
    return listEnpCommissionCertificates(status)
  }

  async approveEnpCommissionCertificate(userId: string, actorUserId: string) {
    const result = await approveEnpCommissionCertificate(userId, actorUserId)
    await this.insertAudit(
      actorUserId,
      "admin_enp_commission_certificate_approved",
      "enp_profiles",
      userId,
      { fileObjectId: result.fileObjectId, actorId: actorUserId }
    )
    return result
  }

  async rejectEnpCommissionCertificate(userId: string, reason: string, actorUserId: string) {
    const result = await rejectEnpCommissionCertificate(userId, reason, actorUserId)
    await this.insertAudit(
      actorUserId,
      "admin_enp_commission_certificate_rejected",
      "enp_profiles",
      userId,
      { fileObjectId: result.fileObjectId, reason, actorId: actorUserId }
    )
    return result
  }

  async setComplianceAccess(userId: string, granted: boolean, actorUserId: string) {
    const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
    if (!u) throw new NotFoundException(`User ${userId} not found`)

    await db
      .update(users)
      .set({ complianceAuditAccess: granted, updatedAt: new Date() })
      .where(eq(users.id, userId))

    await this.insertAudit(actorUserId, "admin_compliance_access_changed", "users", userId, {
      granted,
      actorId: actorUserId,
    })

    const [after] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
    const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
    const [client] = await db
      .select()
      .from(clientProfiles)
      .where(eq(clientProfiles.userId, userId))
      .limit(1)
    const r = this.deriveAppRole(after!.platformRole ?? "none", Boolean(enp), Boolean(client))

    let identityStatus: "unverified" | "pending" | "verified" | "rejected" | "expired" =
      "unverified"
    let certificateStatus:
      | "none"
      | "studying"
      | "scheduled"
      | "failed"
      | "passed"
      | "active"
      | "expired"
      | "revoked" = "none"
    if (enp) {
      if (enp.identityStatus === "pending") identityStatus = "pending"
      else if (enp.identityStatus === "verified") identityStatus = "verified"
      else if (enp.identityStatus === "failed") identityStatus = "rejected"
      if (enp.certificateStatus === "none") certificateStatus = "none"
      else if (enp.certificateStatus === "certified") certificateStatus = "active"
      else if (enp.certificateStatus === "revoked") certificateStatus = "revoked"
    }

    return {
      id: after!.id,
      email: after!.email,
      name: after!.name,
      phone: (enp?.phoneE164 ?? client?.phoneE164)?.trim() || null,
      role: r,
      complianceAuditAccess: after!.complianceAuditAccess ?? false,
      accountTier: after!.accountTier === "enterprise" ? ("enterprise" as const) : ("normal" as const),
      identityStatus,
      certificateStatus,
      isActive: after!.deletedAt === null,
      createdAt: after!.createdAt.toISOString(),
    }
  }

  async listIdentityAudits() {
    const rows = await db
      .select()
      .from(hypervergeTransactions)
      .where(isNull(hypervergeTransactions.deletedAt))
      .orderBy(desc(hypervergeTransactions.createdAt))

    const out = []
    for (const t of rows) {
      const [u] = await db
        .select({ name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, t.userId))
        .limit(1)
      const meta = readTxnMeta(t.rawResponseJson)
      const apiStatus = mapHypervergeTxnToAdminStatus(t.status, t.rawResponseJson)
      const reviewed = t.status === "success" || t.status === "fail"
      out.push({
        id: t.id,
        userId: t.userId,
        userName: u?.name ?? "Unknown",
        userEmail: u?.email ?? "unknown@example.com",
        hvTransactionId: t.hvTransactionId ?? null,
        status: apiStatus,
        documentType: meta.documentType ?? "Identity verification",
        submittedAt: t.createdAt.toISOString(),
        reviewedAt: reviewed ? t.updatedAt.toISOString() : null,
        reviewerNotes: meta.reason ?? null,
      })
    }
    return out
  }

  async grantExamRetake(targetUserId: string, adminActorId: string) {
    const { id } = await this.payments.createAdminRetakeGrant(targetUserId, adminActorId)
    await this.insertAudit(adminActorId, "admin_exam_retake_granted", "payment_intents", id, {
      targetUserId,
    })
    return { paymentIntentId: id }
  }

  /** Super-admin: bulk push ENP profiles to QLearn (`POST /integration/users/bulk-update`). */
  async syncQlearnEnpProfiles(adminActorId: string) {
    const result = await this.lmsSync.bulkSyncEnpProfilesToQlearn()
    await this.insertAudit(
      adminActorId,
      "admin_qlearn_enp_profiles_bulk_synced",
      "enp_profiles",
      null,
      {
        sent: result.sent,
        updated: result.updated,
        upserted: result.upserted,
        failedCount: result.failed.length,
        failedSample: result.failed.slice(0, 20),
      }
    )
    return result
  }

  async getScSyncStatuses() {
    const rows = await db
      .select()
      .from(registryActs)
      .where(notInArray(registryActs.scStatus, ["synced", "rejected"]))
      .orderBy(desc(registryActs.updatedAt))

    const out = []
    for (const act of rows) {
      const [u] = await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, act.enpUserId))
        .limit(1)
      out.push({
        id: act.id,
        actNumber: act.actNumber,
        enpName: u?.name ?? "Unknown",
        scStatus: act.scStatus,
        lastAttemptAt: act.scSubmittedAt?.toISOString() ?? act.updatedAt.toISOString(),
        errorMessage: act.scRejectionReason ?? null,
      })
    }
    return out
  }

  async softDeleteUser(targetUserId: string, actorUserId: string) {
    const [u] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1)
    if (!u) throw new NotFoundException(`User ${targetUserId} not found`)
    if (u.platformRole === "admin" || u.platformRole === "super_admin") {
      throw new BadRequestException("Cannot deactivate platform operator accounts")
    }
    if (u.deletedAt) return { ok: true as const }
    await softDeleteUserById(targetUserId)
    await this.insertAudit(actorUserId, "admin_user_soft_deleted", "users", targetUserId, {})
    return { ok: true as const }
  }

  async restoreUser(targetUserId: string, actorUserId: string) {
    const [u] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1)
    if (!u) throw new NotFoundException(`User ${targetUserId} not found`)
    if (!u.deletedAt) return { ok: true as const }
    await restoreUserById(targetUserId)
    await this.insertAudit(actorUserId, "admin_user_restored", "users", targetUserId, {})
    return { ok: true as const }
  }

  async listUserAudits(targetUserId: string) {
    const rows = await db
      .select()
      .from(auditEvents)
      .where(
        or(
          eq(auditEvents.actorUserId, targetUserId),
          and(eq(auditEvents.targetTable, "users"), eq(auditEvents.targetId, targetUserId))
        )
      )
      .orderBy(desc(auditEvents.occurredAt))

    return rows.map(r => ({
      id: r.id,
      actorUserId: r.actorUserId,
      eventType: r.eventType,
      targetTable: r.targetTable,
      targetId: r.targetId,
      occurredAt: r.occurredAt.toISOString(),
      payload: (r.payload as Record<string, unknown> | null) ?? null,
    }))
  }

  async revokeCertificate(targetUserId: string, actorUserId: string) {
    const [enp] = await db
      .select()
      .from(enpProfiles)
      .where(eq(enpProfiles.userId, targetUserId))
      .limit(1)
    if (!enp) throw new NotFoundException("ENP profile not found for user")
    if (enp.certificateStatus !== "certified") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Only an active ENP certificate can be revoked.",
      })
    }
    const now = new Date()
    await db
      .update(enpProfiles)
      .set({ certificateStatus: "revoked", updatedAt: now })
      .where(eq(enpProfiles.userId, targetUserId))
    await this.insertAudit(
      actorUserId,
      "admin_certificate_revoked",
      "enp_profiles",
      targetUserId,
      {}
    )
    return { ok: true as const }
  }

  async reinstateCertificate(targetUserId: string, actorUserId: string) {
    const [enp] = await db
      .select()
      .from(enpProfiles)
      .where(eq(enpProfiles.userId, targetUserId))
      .limit(1)
    if (!enp) throw new NotFoundException("ENP profile not found for user")
    if (enp.certificateStatus !== "revoked") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Only a revoked ENP certificate can be reinstated.",
      })
    }
    if (!enp.certificateId?.trim()) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Cannot reinstate — no certificate is on file for this ENP.",
      })
    }
    const now = new Date()
    await db
      .update(enpProfiles)
      .set({ certificateStatus: "certified", updatedAt: now })
      .where(eq(enpProfiles.userId, targetUserId))
    await this.insertAudit(
      actorUserId,
      "admin_certificate_reinstated",
      "enp_profiles",
      targetUserId,
      {}
    )
    return { ok: true as const }
  }

  async setEnpScCommissionStatus(
    targetUserId: string,
    status:
      | "active"
      | "inactive"
      | "cancelled"
      | "revoked"
      | "disqualified"
      | "suspended"
      | "unknown",
    actorUserId: string
  ) {
    const [enp] = await db
      .select()
      .from(enpProfiles)
      .where(eq(enpProfiles.userId, targetUserId))
      .limit(1)
    if (!enp) throw new NotFoundException("ENP profile not found for user")
    const normalized = normalizeScCommissionStatus(status)
    await persistEnpScCommissionStatus(targetUserId, normalized, { adminOverride: true })
    await this.insertAudit(
      actorUserId,
      "admin_sc_commission_status_set",
      "enp_profiles",
      targetUserId,
      { status: normalized }
    )
    return this.getAdminUserDto(targetUserId)
  }

  async syncEnpScCommissionFromSc(targetUserId: string, actorUserId: string) {
    const [enp] = await db
      .select()
      .from(enpProfiles)
      .where(eq(enpProfiles.userId, targetUserId))
      .limit(1)
    if (!enp) throw new NotFoundException("ENP profile not found for user")
    const result = await syncEnpScCommissionStatusFromSc(targetUserId, { force: true })
    if (!result.synced) {
      throw new ORPCError("BAD_REQUEST", {
        message:
          "Could not refresh commission status from the Supreme Court. Check ENP NPN/RN and SC API configuration.",
      })
    }
    await this.insertAudit(
      actorUserId,
      "admin_sc_commission_status_synced",
      "enp_profiles",
      targetUserId,
      { status: result.status }
    )
    return this.getAdminUserDto(targetUserId)
  }

  private async getAdminUserDto(userId: string) {
    const usersList = await this.listUsers({ search: userId, includeDeleted: true, limit: 1 })
    const user = usersList.items.find(entry => entry.id === userId)
    if (!user) throw new NotFoundException(`User ${userId} not found`)
    return user
  }

  async listPayments(ctx?: QlegalSessionContext | null) {
    return this.payments.findAllForAdmin(tenantSubOrgIds(ctx))
  }

  async listTokenTransactions(
    input: AdminListTokenTransactionsInput
  ): Promise<AdminListTokenTransactionsResult> {
    const limit = input.limit ?? 50
    const offset = input.offset ?? 0
    const filters: SQL[] = []
    const entryFilter = input.entryType
    if (entryFilter === "session_liveness") {
      filters.push(inArray(clientTokenLedger.entryType, ["session_liveness", "session_fee"]))
      filters.push(
        sql`(
					${clientTokenLedger.entryType} = 'session_liveness'
					OR coalesce((${clientTokenLedger.metadata}->>'livenessTokens')::int, 0) > 0
				)`
      )
    } else if (entryFilter === "session_documents") {
      filters.push(inArray(clientTokenLedger.entryType, ["session_documents", "session_fee"]))
      filters.push(
        sql`(
					${clientTokenLedger.entryType} = 'session_documents'
					OR coalesce((${clientTokenLedger.metadata}->>'documentTokens')::int, 0) > 0
				)`
      )
    } else if (entryFilter === "session_livekit") {
      filters.push(eq(clientTokenLedger.entryType, "session_livekit"))
    } else if (entryFilter) {
      filters.push(eq(clientTokenLedger.entryType, entryFilter))
    }
    const q = input.q?.trim()
    if (q) {
      const pattern = `%${q}%`
      const userMatch = or(ilike(users.name, pattern), ilike(users.email, pattern))
      if (userMatch) filters.push(userMatch)
    }
    const whereClause = filters.length > 0 ? and(...filters) : undefined

    const [totalRow] = await db
      .select({ n: count() })
      .from(clientTokenLedger)
      .innerJoin(users, eq(clientTokenLedger.userId, users.id))
      .where(whereClause)

    const rows = await db
      .select({
        id: clientTokenLedger.id,
        createdAt: clientTokenLedger.createdAt,
        userId: clientTokenLedger.userId,
        userName: users.name,
        userEmail: users.email,
        entryType: clientTokenLedger.entryType,
        amountTokens: clientTokenLedger.amountTokens,
        balanceAfterTokens: clientTokenLedger.balanceAfterTokens,
        metadata: clientTokenLedger.metadata,
        appointmentId: clientTokenLedger.appointmentId,
        paymentIntentId: clientTokenLedger.paymentIntentId,
        hypervergeTransactionId: clientTokenLedger.hypervergeTransactionId,
      })
      .from(clientTokenLedger)
      .innerJoin(users, eq(clientTokenLedger.userId, users.id))
      .where(whereClause)
      .orderBy(desc(clientTokenLedger.createdAt))
      .limit(limit)
      .offset(offset)

    const items: AdminListTokenTransactionsResult["items"] = []
    for (const row of rows) {
      const meta =
        row.metadata && typeof row.metadata === "object"
          ? (row.metadata as Record<string, unknown>)
          : null
      const livenessTokens =
        meta && typeof meta.livenessTokens === "number" && Number.isFinite(meta.livenessTokens)
          ? Math.max(0, Math.floor(meta.livenessTokens))
          : null
      const documentTokens =
        meta && typeof meta.documentTokens === "number" && Number.isFinite(meta.documentTokens)
          ? Math.max(0, Math.floor(meta.documentTokens))
          : null

      const base = {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        userId: row.userId,
        userName: row.userName,
        userEmail: row.userEmail,
        entryType: row.entryType,
        balanceAfterTokens: row.balanceAfterTokens,
        livenessTokens,
        documentTokens,
        appointmentId: row.appointmentId ?? null,
        paymentIntentId: row.paymentIntentId ?? null,
        hypervergeTransactionId: row.hypervergeTransactionId ?? null,
      }

      if (row.entryType !== "session_fee") {
        const sessionPart =
          row.entryType === "session_liveness"
            ? ("liveness" as const)
            : row.entryType === "session_documents"
              ? ("documents" as const)
              : row.entryType === "session_livekit"
                ? ("livekit" as const)
                : row.entryType === "session_time"
                  ? ("time" as const)
                  : null
        items.push({
          ...base,
          sessionPart,
          amountTokens: row.amountTokens,
        })
        continue
      }

      if (entryFilter === "session_liveness") {
        items.push({
          ...base,
          id: `${row.id}:liveness`,
          sessionPart: "liveness",
          amountTokens: -(livenessTokens ?? 0),
        })
        continue
      }
      if (entryFilter === "session_documents") {
        items.push({
          ...base,
          id: `${row.id}:documents`,
          sessionPart: "documents",
          amountTokens: -(documentTokens ?? 0),
        })
        continue
      }

      /** Unfiltered / other filters: split session fee into liveness + documents rows. */
      if ((livenessTokens ?? 0) > 0) {
        items.push({
          ...base,
          id: `${row.id}:liveness`,
          sessionPart: "liveness",
          amountTokens: -(livenessTokens ?? 0),
        })
      }
      if ((documentTokens ?? 0) > 0) {
        items.push({
          ...base,
          id: `${row.id}:documents`,
          sessionPart: "documents",
          amountTokens: -(documentTokens ?? 0),
        })
      }
      if ((livenessTokens ?? 0) <= 0 && (documentTokens ?? 0) <= 0) {
        items.push({
          ...base,
          sessionPart: null,
          amountTokens: row.amountTokens,
        })
      }
    }

    return {
      total: Number(totalRow?.n ?? 0),
      items,
    }
  }

  async markPaymentPaid(paymentIntentId: string, actorUserId: string) {
    const dto = await this.payments.markSucceededByAdmin(paymentIntentId, actorUserId)
    await this.insertAudit(
      actorUserId,
      "admin_payment_marked_paid",
      "payment_intents",
      paymentIntentId,
      {}
    )
    return dto
  }

  async listRefundRequests(status?: "pending_approval" | "all") {
    return this.paymentRefunds.listRefundRequests({ status })
  }

  async approveRefundRequest(requestId: string, actorUserId: string) {
    const { refundRequest, execution } = await this.paymentRefunds.approveRefundRequest({
      requestId,
      actorUserId,
    })
    if (execution.attemptStatus === "succeeded" || execution.attemptStatus === "pending") {
      await this.wallet.finalizeWalletRefundCompleted(requestId)
    }
    await this.insertAudit(
      actorUserId,
      "admin_refund_request_approved",
      "payment_refund_requests",
      requestId,
      { paymentIntentId: refundRequest.paymentIntentId, outcome: execution.attemptStatus }
    )
    const paymentDto = await this.payments.getPaymentDtoById(refundRequest.paymentIntentId)
    return this.shapeRefundExecutionResult(execution, paymentDto, refundRequest)
  }

  async rejectRefundRequest(requestId: string, reason: string, actorUserId: string) {
    const dto = await this.paymentRefunds.rejectRefundRequest({ requestId, actorUserId, reason })
    await this.wallet.restoreWalletRefundRejected(requestId)
    await this.insertAudit(
      actorUserId,
      "admin_refund_request_rejected",
      "payment_refund_requests",
      requestId,
      { paymentIntentId: dto.paymentIntentId, reason }
    )
    return dto
  }

  async refundPayment(paymentIntentId: string, reason: string, actorUserId: string) {
    const execution = await this.paymentRefunds.refundPaymentDirect({
      paymentIntentId,
      reason,
      actorUserId,
    })
    const paymentDto = await this.payments.getPaymentDtoById(paymentIntentId)
    await this.insertAudit(
      actorUserId,
      "admin_payment_refunded",
      "payment_intents",
      paymentIntentId,
      {
        reason,
        outcome: execution.attemptStatus,
        devFallback: execution.devFallback,
      }
    )
    return this.shapeRefundExecutionResult(execution, paymentDto)
  }

  private shapeRefundExecutionResult(
    execution: RefundExecutionResult,
    paymentIntent: Awaited<ReturnType<PaymentsService["getPaymentDtoById"]>>,
    refundRequest?: Awaited<ReturnType<PaymentRefundService["listRefundRequests"]>>[number]
  ) {
    return {
      outcome: execution.attemptStatus,
      message: execution.message,
      devFallback: execution.devFallback || undefined,
      providerStatusCode: execution.providerStatusCode,
      providerStatusDescription: execution.providerStatusDescription,
      paymentIntent,
      refundRequest,
    }
  }

  private toAdminTicket(row: typeof tickets.$inferSelect): AdminTicket {
    const category = row.category ?? "other"

    return {
      id: row.id,
      ticketCode: formatTicketCode(category, row.id),
      category,
      name: row.name,
      email: row.email,
      subject: row.subject,
      priority: row.priority,
      concern: row.concern,
      status: row.status,
      authorId: row.authorId,
      firstViewedAt: row.firstViewedAt?.toISOString() ?? null,
      firstViewedByUserId: row.firstViewedByUserId,
      isUnread: row.firstViewedAt === null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  async listTickets(input: AdminListTicketsInput) {
    const filters: SQL[] = []

    if (input.status) {
      filters.push(eq(tickets.status, input.status))
    } else if (input.statusGroup === "active") {
      filters.push(inArray(tickets.status, ["received", "in_progress"]))
    } else if (input.statusGroup === "history") {
      filters.push(inArray(tickets.status, ["resolved", "closed"]))
    }

    if (input.priority) {
      filters.push(eq(tickets.priority, input.priority))
    }

    if (input.category) {
      filters.push(ticketCategoryFilter(input.category))
    }

    if (input.readStatus === "unread") {
      filters.push(isNull(tickets.firstViewedAt))
    }

    if (input.readStatus === "viewed") {
      filters.push(sql`${tickets.firstViewedAt} is not null`)
    }

    const q = input.q?.trim()
    if (q) {
      const like = `%${q}%`
      const ticketCode = parseTicketCode(q)
      const searchFilters: SQL[] = [
        ilike(tickets.name, like),
        ilike(tickets.email, like),
        ilike(tickets.subject, like),
        ilike(tickets.concern, like),
      ]
      if (ticketCode) {
        searchFilters.push(
          and(ticketCategoryFilter(ticketCode.category), eq(tickets.id, ticketCode.id))!
        )
      }
      filters.push(or(...searchFilters)!)
    }

    const where = filters.length > 0 ? and(...filters) : undefined

    const [countRow] = await db.select({ n: count() }).from(tickets).where(where)
    const rows = await db
      .select()
      .from(tickets)
      .where(where)
      .orderBy(desc(tickets.createdAt))
      .limit(input.limit)
      .offset(input.offset)
    const statusRows = await db
      .select({ status: tickets.status, n: count() })
      .from(tickets)
      .groupBy(tickets.status)

    const statusCounts: AdminListTicketsResult["statusCounts"] = {
      received: 0,
      inProgress: 0,
      resolved: 0,
      closed: 0,
    }
    for (const row of Array.isArray(statusRows) ? statusRows : []) {
      if (row.status === "received") statusCounts.received = Number(row.n)
      if (row.status === "in_progress") statusCounts.inProgress = Number(row.n)
      if (row.status === "resolved") statusCounts.resolved = Number(row.n)
      if (row.status === "closed") statusCounts.closed = Number(row.n)
    }

    return {
      items: rows.map(row => this.toAdminTicket(row)),
      total: Number(countRow?.n ?? 0),
      statusCounts: {
        received: statusCounts.received,
        inProgress: statusCounts.inProgress,
        resolved: statusCounts.resolved,
        closed: statusCounts.closed,
      },
    }
  }

  async ticketAnalytics(input: AdminTicketAnalyticsInput): Promise<AdminTicketAnalyticsResult> {
    const { from, to } = ticketAnalyticsBounds(input)
    const filters: SQL[] = [
      sql`t.author_id is not null`,
      sql`t.created_at >= ${from}::date`,
      sql`t.created_at < (${to}::date + interval '1 day')`,
    ]
    if (input.status) filters.push(sql`t.status = ${input.status}`)
    if (input.category) filters.push(ticketAnalyticsCategoryFilter(input.category))
    const resolutionFilters: SQL[] = [sql`t.author_id is not null`]
    if (input.status) resolutionFilters.push(sql`t.status = ${input.status}`)
    if (input.category) resolutionFilters.push(ticketAnalyticsCategoryFilter(input.category))

    const result = await db.execute(sql`
			WITH filtered_tickets AS (
				SELECT t.id, t.category, t.status, t.first_viewed_at, t.created_at
				FROM tickets AS t
				WHERE ${sql.join(filters, sql` AND `)}
			), first_responses AS (
				SELECT message.ticket_id, MIN(message.created_at) AS responded_at
				FROM dm_messages AS message
				INNER JOIN users AS sender ON sender.id = message.sender_user_id
				INNER JOIN filtered_tickets AS ticket ON ticket.id = message.ticket_id
				WHERE sender.platform_role = 'super_admin'
				GROUP BY message.ticket_id
			), cohort_first_resolutions AS (
				SELECT ticket.id AS ticket_id, MIN(audit.occurred_at) AS resolved_at
				FROM filtered_tickets AS ticket
				INNER JOIN audit_events AS audit
					ON audit.target_table = 'tickets'
					AND audit.target_id = ticket.id::text
					AND audit.event_type = 'admin_ticket_status_updated'
					AND audit.payload->>'to' IN ('resolved', 'closed')
				GROUP BY ticket.id
			), resolution_eligible_tickets AS (
				SELECT t.id
				FROM tickets AS t
				WHERE ${sql.join(resolutionFilters, sql` AND `)}
			), first_resolutions AS (
				SELECT ticket.id AS ticket_id, MIN(audit.occurred_at) AS resolved_at
				FROM resolution_eligible_tickets AS ticket
				INNER JOIN audit_events AS audit
					ON audit.target_table = 'tickets'
					AND audit.target_id = ticket.id::text
					AND audit.event_type = 'admin_ticket_status_updated'
					AND audit.payload->>'to' IN ('resolved', 'closed')
				GROUP BY ticket.id
			), days AS (
				SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS day
			)
			SELECT
				(SELECT json_build_object(
					'submitted', count(*)::int,
					'unread', count(*) FILTER (WHERE first_viewed_at IS NULL)::int,
					'open', count(*) FILTER (WHERE status = 'received')::int,
					'inProgress', count(*) FILTER (WHERE status = 'in_progress')::int,
					'resolved', count(*) FILTER (WHERE status = 'resolved')::int,
					'closed', count(*) FILTER (WHERE status = 'closed')::int
				) FROM filtered_tickets) AS summary,
				(SELECT json_build_object(
					'responseRate', COALESCE(
						100.0 * count(response.ticket_id) FILTER (WHERE response.responded_at >= ticket.created_at)
						/ NULLIF(count(ticket.id), 0),
						0
					),
					'averageFirstResponseMinutes', AVG(EXTRACT(EPOCH FROM (response.responded_at - ticket.created_at)) / 60.0)
						FILTER (WHERE response.responded_at >= ticket.created_at),
					'averageResolutionMinutes', AVG(EXTRACT(EPOCH FROM (resolution.resolved_at - ticket.created_at)) / 60.0)
						FILTER (WHERE resolution.resolved_at >= ticket.created_at)
				) FROM filtered_tickets AS ticket
					LEFT JOIN first_responses AS response ON response.ticket_id = ticket.id
					LEFT JOIN cohort_first_resolutions AS resolution ON resolution.ticket_id = ticket.id
				) AS timing,
				(SELECT COALESCE(json_agg(json_build_object('key', category, 'count', count) ORDER BY count DESC, category), '[]'::json)
					FROM (SELECT COALESCE(category, 'other') AS category, count(*)::int AS count FROM filtered_tickets GROUP BY COALESCE(category, 'other')) AS category_counts
				) AS "categoryBreakdown",
				(SELECT COALESCE(json_agg(json_build_object('key', status, 'count', count) ORDER BY count DESC, status), '[]'::json)
					FROM (SELECT status, count(*)::int AS count FROM filtered_tickets GROUP BY status) AS status_counts
				) AS "statusBreakdown",
				(SELECT COALESCE(json_agg(json_build_object(
					'date', to_char(days.day, 'YYYY-MM-DD'),
					'submitted', COALESCE(submissions.count, 0)::int,
					'resolved', COALESCE(resolutions.count, 0)::int
				) ORDER BY days.day), '[]'::json)
					FROM days
					LEFT JOIN (SELECT created_at::date AS day, count(*)::int AS count FROM filtered_tickets GROUP BY created_at::date) AS submissions ON submissions.day = days.day
					LEFT JOIN (
						SELECT resolved_at::date AS day, count(*)::int AS count
						FROM first_resolutions
						WHERE resolved_at >= ${from}::date
							AND resolved_at < (${to}::date + interval '1 day')
						GROUP BY resolved_at::date
					) AS resolutions ON resolutions.day = days.day
				) AS trend
		`)
    const row = (result as unknown as { rows: TicketAnalyticsQueryRow[] }).rows[0]

    return {
      range: { from: input.from, to: input.to },
      totals: ticketAnalyticsJson(row?.summary, {
        submitted: 0,
        unread: 0,
        open: 0,
        inProgress: 0,
        resolved: 0,
        closed: 0,
      }),
      timing: ticketAnalyticsJson(row?.timing, {
        responseRate: 0,
        averageFirstResponseMinutes: null,
        averageResolutionMinutes: null,
      }),
      categoryBreakdown: ticketAnalyticsJson(row?.categoryBreakdown, []),
      statusBreakdown: ticketAnalyticsJson(row?.statusBreakdown, []),
      trend: ticketAnalyticsJson(row?.trend, []),
    }
  }

  async getTicket(id: number) {
    const [row] = await db.select().from(tickets).where(eq(tickets.id, id)).limit(1)
    if (!row) {
      throw new NotFoundException(`Ticket ${id} not found`)
    }

    return this.toAdminTicket(row)
  }

  async listTicketAudits(id: number) {
    const rows = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          inArray(auditEvents.eventType, ["admin_ticket_status_updated", "admin_ticket_viewed"]),
          eq(auditEvents.targetTable, "tickets"),
          eq(auditEvents.targetId, String(id))
        )
      )
      .orderBy(desc(auditEvents.occurredAt))

    return rows.map(r => ({
      id: r.id,
      actorUserId: r.actorUserId,
      eventType: r.eventType,
      targetTable: r.targetTable,
      targetId: r.targetId,
      occurredAt: r.occurredAt.toISOString(),
      payload: (r.payload as Record<string, unknown> | null) ?? null,
    }))
  }

  async markTicketViewed(id: number, actorUserId: string): Promise<AdminTicket> {
    const [existing] = await db.select().from(tickets).where(eq(tickets.id, id)).limit(1)
    if (!existing) throw new NotFoundException(`Ticket ${id} not found`)

    if (existing.firstViewedAt) {
      return this.toAdminTicket(existing)
    }

    const updated = await db.transaction(async tx => {
      const [updated] = await tx
        .update(tickets)
        .set({
          firstViewedAt: new Date(),
          firstViewedByUserId: actorUserId,
          updatedAt: new Date(),
        })
        .where(and(eq(tickets.id, id), isNull(tickets.firstViewedAt)))
        .returning()

      if (updated) {
        await tx.insert(auditEvents).values({
          actorUserId,
          subOrgId: null,
          eventType: "admin_ticket_viewed",
          targetTable: "tickets",
          targetId: String(id),
          payload: { firstView: true },
        })
      }

      return updated
    })

    if (updated) {
      return this.toAdminTicket(updated)
    }

    const [current] = await db.select().from(tickets).where(eq(tickets.id, id)).limit(1)
    if (!current) throw new NotFoundException(`Ticket ${id} not found`)

    return this.toAdminTicket(current)
  }

  async updateTicketStatus(id: number, status: AdminTicket["status"], actorUserId: string) {
    const [existing] = await db.select().from(tickets).where(eq(tickets.id, id)).limit(1)
    if (!existing) {
      throw new NotFoundException(`Ticket ${id} not found`)
    }
    if (existing.status === status) {
      return this.toAdminTicket(existing)
    }

    const updated = await db.transaction(async tx => {
      const [updated] = await tx
        .update(tickets)
        .set({ status, updatedAt: new Date() })
        .where(and(eq(tickets.id, id), eq(tickets.status, existing.status)))
        .returning()

      if (!updated) {
        throw new ConflictException(`Ticket ${id} status changed before update`)
      }

      await tx.insert(auditEvents).values({
        actorUserId,
        subOrgId: null,
        eventType: "admin_ticket_status_updated",
        targetTable: "tickets",
        targetId: String(id),
        payload: { from: existing.status, to: status },
      })

      return updated
    })

    if (updated.authorId) {
      const category = updated.category ?? "other"
      const ticketCode = formatTicketCode(category, updated.id)
      try {
        await this.email.sendTransactional(updated.email, "ticket_status_updated", {
          ticketId: String(updated.id),
          ticketCode,
          subject: updated.subject,
          category: TicketCategoryMetadata[category].label,
          previousStatus: ticketStatusLabel(existing.status),
          newStatus: ticketStatusLabel(updated.status),
        })
      } catch (err) {
        this.log.warn(
          `Failed to send ticket status email for ticket ${updated.id} (${ticketCode}): ${err instanceof Error ? err.message : String(err)
          }`
        )
      }
    }

    return this.toAdminTicket(updated)
  }

  private toAdminSalesLead(
    row: typeof salesLeads.$inferSelect,
    enterpriseApplicationId: string | null = null
  ): AdminSalesLead {
    return {
      id: row.id,
      firstName: row.firstName,
      lastName: row.lastName,
      companyName: row.companyName,
      title: row.title,
      email: row.email,
      phone: row.phone,
      helpTopic: row.helpTopic,
      helpDetails: row.helpDetails,
      status: row.status,
      enterpriseApplicationId,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private preparedEnterpriseStatus(
    status: typeof salesPreparedEnterpriseForms.$inferSelect.status
  ): AdminPreparedEnterpriseFormSummary["status"] {
    if (status === "submitted") return "submitted"
    if (status === "sent") return "link_generated"
    return "prepared"
  }

  private preparedEnterpriseValue(
    values: Record<string, unknown>,
    key: string,
    fallback = ""
  ): string {
    const value = values[key]
    return typeof value === "string" && value.trim() ? value.trim() : fallback
  }

  private toAdminPreparedEnterpriseFormSummary(
    form: typeof salesPreparedEnterpriseForms.$inferSelect
  ): AdminPreparedEnterpriseFormSummary {
    const values = form.valuesJson

    return {
      id: form.id,
      salesLeadId: form.salesLeadId,
      conversationId: form.conversationId,
      status: this.preparedEnterpriseStatus(form.status),
      companyName: this.preparedEnterpriseValue(
        values,
        "registeredCorporateName",
        "Unnamed enterprise form"
      ),
      signatoryName: this.preparedEnterpriseValue(values, "signatoryFullName", "Signatory not set"),
      email: this.preparedEnterpriseValue(values, "signatoryEmail") || null,
      submittedApplicationId: form.submittedApplicationId,
      createdAt: form.createdAt.toISOString(),
      updatedAt: form.updatedAt.toISOString(),
      submittedAt: form.submittedAt?.toISOString() ?? null,
    }
  }

  async listSalesLeads(input: AdminListSalesLeadsInput) {
    const filters: SQL[] = []

    if (input.status) {
      filters.push(eq(salesLeads.status, input.status))
    }

    if (input.helpTopic) {
      filters.push(eq(salesLeads.helpTopic, input.helpTopic))
    }

    const q = input.q?.trim()
    if (q) {
      const like = `%${q}%`
      filters.push(
        or(
          ilike(salesLeads.firstName, like),
          ilike(salesLeads.lastName, like),
          ilike(salesLeads.companyName, like),
          ilike(salesLeads.email, like),
          ilike(salesLeads.title, like),
          ilike(salesLeads.phone, like),
          ilike(salesLeads.helpDetails, like)
        )!
      )
    }

    const where = filters.length > 0 ? and(...filters) : undefined

    const leadRows = await db
      .select()
      .from(salesLeads)
      .where(where)
      .orderBy(desc(salesLeads.createdAt))
      .limit(input.limit)
      .offset(input.offset)

    const [countRow] = await db.select({ n: count() }).from(salesLeads).where(where)

    const shouldIncludePreparedForms =
      input.offset === 0 && !input.status && (!input.helpTopic || input.helpTopic === "enterprise")
    const preparedFormRows = shouldIncludePreparedForms
      ? await db
        .select()
        .from(salesPreparedEnterpriseForms)
        .orderBy(desc(salesPreparedEnterpriseForms.updatedAt))
        .limit(50)
      : []
    const preparedEnterpriseForms = preparedFormRows
      .map(form => this.toAdminPreparedEnterpriseFormSummary(form))
      .filter(form => {
        if (!q) return true
        const haystack = [form.companyName, form.signatoryName, form.email ?? ""]
          .join(" ")
          .toLowerCase()
        return haystack.includes(q.toLowerCase())
      })

    return {
      items: leadRows.map(row => this.toAdminSalesLead(row)),
      preparedEnterpriseForms,
      total: Number(countRow?.n ?? 0) + preparedEnterpriseForms.length,
    }
  }

  async getSalesLead(id: number) {
    const [row] = await db.select().from(salesLeads).where(eq(salesLeads.id, id)).limit(1)
    if (!row) {
      throw new NotFoundException(`Sales lead ${id} not found`)
    }

    const [application] = await db
      .select({ id: enterpriseApplications.id })
      .from(enterpriseApplications)
      .where(eq(enterpriseApplications.salesLeadId, id))
      .limit(1)

    return this.toAdminSalesLead(row, application?.id ?? null)
  }

  async updateSalesLeadStatus(id: number, status: AdminSalesLead["status"], actorUserId: string) {
    const [existing] = await db.select().from(salesLeads).where(eq(salesLeads.id, id)).limit(1)
    if (!existing) {
      throw new NotFoundException(`Sales lead ${id} not found`)
    }

    const [updated] = await db
      .update(salesLeads)
      .set({ status, updatedAt: new Date() })
      .where(eq(salesLeads.id, id))
      .returning()

    if (!updated) {
      throw new NotFoundException(`Sales lead ${id} not found`)
    }

    await this.insertAudit(
      actorUserId,
      "admin_sales_lead_status_updated",
      "sales_leads",
      String(id),
      {
        from: existing.status,
        to: status,
      }
    )

    return this.toAdminSalesLead(updated)
  }

  private toAdminPartnerOrder(row: typeof partnerOrders.$inferSelect): AdminPartnerOrder {
    return {
      id: row.id,
      fullLegalBusinessName: row.fullLegalBusinessName,
      businessType: row.businessType,
      businessTypeOther: row.businessTypeOther,
      address: row.address,
      authorizedRepresentative: row.authorizedRepresentative,
      email: row.email,
      mobile: row.mobile,
      effectiveDate: row.effectiveDate,
      initialTerm: row.initialTerm,
      initialTermOther: row.initialTermOther,
      includeWhiteLabel: row.includeWhiteLabel,
      whiteLabelPreferredDomain: row.whiteLabelPreferredDomain,
      whiteLabelDomainManagement: row.whiteLabelDomainManagement ?? null,
      whiteLabelServiceDescription: row.whiteLabelServiceDescription,
      includeApiIntegration: row.includeApiIntegration,
      apiSystemForIntegration: row.apiSystemForIntegration,
      apiHostingType: row.apiHostingType ?? null,
      apiPreferredDomain: row.apiPreferredDomain,
      apiDomainManagement: row.apiDomainManagement ?? null,
      apiServiceDescription: row.apiServiceDescription,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  async listPartnerOrders(input: AdminListPartnerOrdersInput) {
    const filters: SQL[] = []

    if (input.status) {
      filters.push(eq(partnerOrders.status, input.status))
    }

    const q = input.q?.trim()
    if (q) {
      const like = `%${q}%`
      filters.push(
        or(
          ilike(partnerOrders.fullLegalBusinessName, like),
          ilike(partnerOrders.authorizedRepresentative, like),
          ilike(partnerOrders.email, like),
          ilike(partnerOrders.mobile, like),
          ilike(partnerOrders.address, like),
          ilike(partnerOrders.whiteLabelPreferredDomain, like),
          ilike(partnerOrders.apiPreferredDomain, like),
          ilike(partnerOrders.apiSystemForIntegration, like)
        )!
      )
    }

    const where = filters.length > 0 ? and(...filters) : undefined

    const [countRow] = await db.select({ n: count() }).from(partnerOrders).where(where)
    const rows = await db
      .select()
      .from(partnerOrders)
      .where(where)
      .orderBy(desc(partnerOrders.createdAt))
      .limit(input.limit)
      .offset(input.offset)

    return {
      items: rows.map(row => this.toAdminPartnerOrder(row)),
      total: Number(countRow?.n ?? 0),
    }
  }

  async getPartnerOrder(id: number) {
    const [row] = await db.select().from(partnerOrders).where(eq(partnerOrders.id, id)).limit(1)
    if (!row) {
      throw new NotFoundException(`Partner order ${id} not found`)
    }

    return this.toAdminPartnerOrder(row)
  }

  async updatePartnerOrderStatus(
    id: number,
    status: AdminPartnerOrder["status"],
    actorUserId: string
  ) {
    const [existing] = await db
      .select()
      .from(partnerOrders)
      .where(eq(partnerOrders.id, id))
      .limit(1)
    if (!existing) {
      throw new NotFoundException(`Partner order ${id} not found`)
    }

    const [updated] = await db
      .update(partnerOrders)
      .set({ status, updatedAt: new Date() })
      .where(eq(partnerOrders.id, id))
      .returning()

    if (!updated) {
      throw new NotFoundException(`Partner order ${id} not found`)
    }

    await this.insertAudit(
      actorUserId,
      "admin_partner_order_status_updated",
      "partner_orders",
      String(id),
      {
        from: existing.status,
        to: status,
      }
    )

    return this.toAdminPartnerOrder(updated)
  }

  private toAdminEnpPartnerApplication(
    row: typeof enpPartnerApplications.$inferSelect,
    subOrg?: { name: string } | null
  ): AdminEnpPartnerApplication {
    return {
      id: row.id,
      fullName: row.fullName,
      commissionName: row.commissionName,
      dateOfBirth: row.dateOfBirth,
      mobileNumber: row.mobileNumber,
      email: row.email,
      residentialAddress: row.residentialAddress,
      rollNumber: row.rollNumber,
      ibpChapter: row.ibpChapter,
      ibpMembershipNo: row.ibpMembershipNo,
      ptrNo: row.ptrNo,
      mcleComplianceNo: row.mcleComplianceNo,
      lawOffice: row.lawOffice,
      lawOfficeAddress: row.lawOfficeAddress,
      yearsInPractice: row.yearsInPractice,
      commissionedNotary: row.commissionedNotary,
      electronicNotaryStatus: row.electronicNotaryStatus,
      notarialCommissionNo: row.notarialCommissionNo,
      commissionDateIssued: row.commissionDateIssued,
      commissionValidUntil: row.commissionValidUntil,
      affiliatedWithEnf: row.affiliatedWithEnf,
      enfName: row.enfName,
      enfAccreditation: row.enfAccreditation,
      subOrgId: row.subOrgId ?? null,
      subOrgName: subOrg?.name ?? null,
      hasElectronicSeal: row.hasElectronicSeal,
      serviceCoverage: row.serviceCoverageJson,
      availability: row.availabilityJson,
      interests: row.interestsJson,
      interestOther: row.interestOther,
      clientCoverage: row.clientCoverageJson,
      clientCoverageOther: row.clientCoverageOther,
      documents: row.documentsJson,
      documentsOther: row.documentsOther,
      applicantFullName: row.applicantFullName,
      signature: row.signature,
      declarationDate: row.declarationDate,
      acceptedDeclaration: row.acceptedDeclaration,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  async listEnpPartnerApplications(input: AdminListEnpPartnerApplicationsInput) {
    const filters: SQL[] = []

    if (input.status) {
      filters.push(eq(enpPartnerApplications.status, input.status))
    }

    if (input.subOrgId) {
      filters.push(eq(enpPartnerApplications.subOrgId, input.subOrgId))
    }

    const q = input.q?.trim()
    if (q) {
      const like = `%${q}%`
      filters.push(
        or(
          ilike(enpPartnerApplications.fullName, like),
          ilike(enpPartnerApplications.commissionName, like),
          ilike(enpPartnerApplications.email, like),
          ilike(enpPartnerApplications.mobileNumber, like),
          ilike(enpPartnerApplications.lawOffice, like),
          ilike(enpPartnerApplications.rollNumber, like),
          ilike(enpPartnerApplications.ibpChapter, like)
        )!
      )
    }

    const where = filters.length > 0 ? and(...filters) : undefined

    const [countRow] = await db.select({ n: count() }).from(enpPartnerApplications).where(where)
    const rows = await db
      .select({
        application: enpPartnerApplications,
        subOrgName: subOrgs.name,
      })
      .from(enpPartnerApplications)
      .leftJoin(subOrgs, eq(enpPartnerApplications.subOrgId, subOrgs.id))
      .where(where)
      .orderBy(desc(enpPartnerApplications.createdAt))
      .limit(input.limit)
      .offset(input.offset)

    return {
      items: rows.map(row =>
        this.toAdminEnpPartnerApplication(
          row.application,
          row.subOrgName ? { name: row.subOrgName } : null
        )
      ),
      total: Number(countRow?.n ?? 0),
    }
  }

  async getEnpPartnerApplication(id: number) {
    const [row] = await db
      .select({
        application: enpPartnerApplications,
        subOrgName: subOrgs.name,
      })
      .from(enpPartnerApplications)
      .leftJoin(subOrgs, eq(enpPartnerApplications.subOrgId, subOrgs.id))
      .where(eq(enpPartnerApplications.id, id))
      .limit(1)
    if (!row) {
      throw new NotFoundException(`ENP partner application ${id} not found`)
    }

    return this.toAdminEnpPartnerApplication(
      row.application,
      row.subOrgName ? { name: row.subOrgName } : null
    )
  }

  async updateEnpPartnerApplicationStatus(
    id: number,
    status: AdminEnpPartnerApplication["status"],
    actorUserId: string
  ) {
    const [existing] = await db
      .select()
      .from(enpPartnerApplications)
      .where(eq(enpPartnerApplications.id, id))
      .limit(1)
    if (!existing) {
      throw new NotFoundException(`ENP partner application ${id} not found`)
    }

    const [updated] = await db
      .update(enpPartnerApplications)
      .set({ status, updatedAt: new Date() })
      .where(eq(enpPartnerApplications.id, id))
      .returning()

    if (!updated) {
      throw new NotFoundException(`ENP partner application ${id} not found`)
    }

    await this.insertAudit(
      actorUserId,
      "admin_enp_partner_application_status_updated",
      "enp_partner_applications",
      String(id),
      {
        from: existing.status,
        to: status,
      }
    )

    return this.getEnpPartnerApplication(id)
  }

  async listSubOrgs(ctx?: QlegalSessionContext | null) {
    const scope = tenantSubOrgIds(ctx)
    if (scope && scope.length === 0) return []
    const rows = await db
      .select()
      .from(subOrgs)
      .where(
        scope
          ? and(isNull(subOrgs.deletedAt), inArray(subOrgs.id, scope))
          : isNull(subOrgs.deletedAt)
      )
      .orderBy(subOrgs.name)
    return Promise.all(rows.map(r => this.toSubOrgDto(r)))
  }

  async getDoconchainParentOrg() {
    return this.dc.fetchParentOrganizationOverview()
  }

  async syncDoconchainParentOrgMembers(
    input: {
      emails?: string[]
      syncAllNonDeleted?: boolean
      limit?: number
    },
    actorUserId: string
  ): Promise<AdminDoconchainParentOrgSyncResult> {
    const organizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim() ?? null
    if (!organizationId || !this.dc.isConfigured()) {
      throw new BadRequestException(
        "DocOnChain parent org is not configured on this backend (DOCONCHAIN_ORGANIZATION_ID)"
      )
    }
    if (!doconchainOrgEmailFallback()?.trim()) {
      throw new BadRequestException(
        "DOCONCHAIN_ORG_EMAIL or DOCONCHAIN_EMAIL is required for parent-org auto-join"
      )
    }

    const limit = Math.min(Math.max(input.limit ?? 100, 1), 200)
    let targets: { email: string; name: string | null }[] = []

    if (input.emails?.length) {
      const normalized = [
        ...new Set(input.emails.map(email => email.trim().toLowerCase()).filter(Boolean)),
      ].slice(0, limit)
      if (normalized.length === 0) {
        throw new BadRequestException("At least one valid email is required")
      }
      const rows = await db
        .select({ email: users.email, name: users.name })
        .from(users)
        .where(and(inArray(sql`lower(${users.email})`, normalized), isNull(users.deletedAt)))
      const found = new Map(rows.map(row => [row.email.trim().toLowerCase(), row]))
      targets = normalized.map(email => {
        const row = found.get(email)
        return row ?? { email, name: null }
      })
    } else if (input.syncAllNonDeleted) {
      targets = await db
        .select({ email: users.email, name: users.name })
        .from(users)
        .where(isNull(users.deletedAt))
        .orderBy(desc(users.createdAt))
        .limit(limit)
    } else {
      throw new BadRequestException("Provide emails or set syncAllNonDeleted")
    }

    const results = []
    for (const target of targets) {
      results.push(
        await this.authProfile.syncDoconchainParentOrgMembershipForUser(
          { email: target.email, name: target.name ?? target.email },
          { bypassCooldown: true }
        )
      )
    }

    const joined = results.filter(r => r.status === "joined").length
    const already = results.filter(r => r.status === "already_member").length
    const failed = results.filter(r => r.status === "failed").length

    await this.insertAudit(actorUserId, "admin_doconchain_parent_org_sync", "users", null, {
      organizationId,
      requested: targets.length,
      joined,
      alreadyMember: already,
      failed,
      syncAllNonDeleted: Boolean(input.syncAllNonDeleted),
      failedSample: results
        .filter(r => r.status === "failed")
        .slice(0, 20)
        .map(r => ({ email: r.email, message: r.message })),
    })

    return { organizationId, results }
  }

  async listDoconchainSubOrgs(ctx?: QlegalSessionContext | null) {
    const orgs = await this.dc.fetchSubOrganizations()
    const scope = tenantSubOrgIds(ctx)
    const scopedOrgs = await this.filterDoconchainOrgsForTenant(orgs, scope)
    let credentialsByOrgKey = new Map<string, StoredDoconchainSubOrgCredential>()
    try {
      credentialsByOrgKey = await this.doconchainCredentialMap(scopedOrgs)
    } catch (err) {
      this.log.warn(
        `Failed to load stored DocOnChain credentials while listing sub-orgs: ${err instanceof Error ? err.message : String(err)
        }`
      )
    }
    let adminsByUuid = new Map<
      string,
      {
        adminUserId: string | null
        adminName: string | null
        adminEmail: string | null
        adminInvitePending: boolean
      }
    >()
    try {
      adminsByUuid = await this.doconchainAdminMap(scopedOrgs)
    } catch (err) {
      this.log.warn(
        `Failed to load sub-org admins while listing DocOnChain orgs: ${err instanceof Error ? err.message : String(err)
        }`
      )
    }
    const mapped = scopedOrgs.map(org =>
      this.toAdminDoconchainSubOrg(
        org,
        credentialsByOrgKey.get(org.uuid) ?? credentialsByOrgKey.get(org.id) ?? null,
        adminsByUuid.get(org.uuid) ?? adminsByUuid.get(org.id) ?? null
      )
    )
    try {
      return await this.enrichDoconchainSubOrgsWithOnboardingVolume(mapped)
    } catch (err) {
      this.log.warn(
        `Failed to load DocOnChain sub-org onboarding volume while listing sub-orgs: ${err instanceof Error ? err.message : String(err)
        }`
      )
      return mapped
    }
  }

  private async enrichDoconchainSubOrgsWithOnboardingVolume(orgs: AdminDoconchainSubOrg[]) {
    if (orgs.length === 0) return orgs

    const keys = Array.from(new Set(orgs.flatMap(org => [org.uuid, org.id]).filter(Boolean)))
    const inviteLinks = await db
      .select({
        uuid: doconchainSubOrgInvites.subOrganizationUuid,
        orgId: doconchainSubOrgInvites.doconchainOrganizationId,
        qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId,
      })
      .from(doconchainSubOrgInvites)
      .where(
        or(
          inArray(doconchainSubOrgInvites.subOrganizationUuid, keys),
          inArray(doconchainSubOrgInvites.doconchainOrganizationId, keys)
        )
      )

    const qlegalByKey = new Map<string, string>()
    for (const link of inviteLinks) {
      if (!link.qlegalSubOrgId) continue
      qlegalByKey.set(link.uuid, link.qlegalSubOrgId)
      if (link.orgId) qlegalByKey.set(link.orgId, link.qlegalSubOrgId)
    }

    const subOrgIds = Array.from(
      new Set(inviteLinks.map(link => link.qlegalSubOrgId).filter(Boolean))
    )
    const enpCounts = subOrgIds.length
      ? await db
        .select({ subOrgId: enpProfiles.subOrgId, n: count() })
        .from(enpProfiles)
        .where(inArray(enpProfiles.subOrgId, subOrgIds as string[]))
        .groupBy(enpProfiles.subOrgId)
      : []
    const appCounts = subOrgIds.length
      ? await db
        .select({ subOrgId: enpPartnerApplications.subOrgId, n: count() })
        .from(enpPartnerApplications)
        .where(inArray(enpPartnerApplications.subOrgId, subOrgIds as string[]))
        .groupBy(enpPartnerApplications.subOrgId)
      : []

    const enpBySubOrg = new Map(
      enpCounts.filter(r => r.subOrgId).map(r => [r.subOrgId as string, Number(r.n)])
    )
    const appBySubOrg = new Map(
      appCounts.filter(r => r.subOrgId).map(r => [r.subOrgId as string, Number(r.n)])
    )

    return orgs.map(org => {
      const qlegalSubOrgId = qlegalByKey.get(org.uuid) ?? qlegalByKey.get(org.id) ?? null
      return {
        ...org,
        qlegalSubOrgId,
        enpSignupCount: qlegalSubOrgId ? (enpBySubOrg.get(qlegalSubOrgId) ?? 0) : 0,
        enpPartnerApplicationCount: qlegalSubOrgId ? (appBySubOrg.get(qlegalSubOrgId) ?? 0) : 0,
      }
    })
  }

  private async filterDoconchainOrgsForTenant(
    orgs: DoconchainSubOrgFromAdapter[],
    scope: string[] | null
  ): Promise<DoconchainSubOrgFromAdapter[]> {
    if (!scope) return orgs
    if (scope.length === 0) return []
    const allowed = await db
      .select({ uuid: doconchainSubOrgInvites.subOrganizationUuid })
      .from(doconchainSubOrgInvites)
      .where(inArray(doconchainSubOrgInvites.qlegalSubOrgId, scope))
    const allowedSet = new Set(allowed.map(r => r.uuid))
    return orgs.filter(org => allowedSet.has(org.uuid))
  }

  async listDoconchainSubOrgTypes() {
    return this.dc.fetchSubOrganizationTypes()
  }

  async createDoconchainSubOrg(
    input: {
      name: string
      address: string
      subOrganizationTypeName: string
      adminName: string
      adminEmail: string
      photo?: { filename: string; contentType: string; base64: string }
    },
    actorUserId: string
  ) {
    const adminName = input.adminName.trim()
    const adminEmail = input.adminEmail.trim().toLowerCase()
    if (!adminName || !adminEmail) {
      throw new BadRequestException("Admin name and email are required")
    }

    const [existingUser] = await db
      .select({ id: users.id, platformRole: users.platformRole, deletedAt: users.deletedAt })
      .from(users)
      .where(sql`lower(${users.email}) = ${adminEmail}`)
      .limit(1)

    let promoteExistingUserId: string | null = null
    if (existingUser && !existingUser.deletedAt) {
      const [activeOwnedFirm] = await db
        .select({ id: subOrgs.id })
        .from(subOrgs)
        .where(
          and(
            eq(subOrgs.ownerId, existingUser.id),
            eq(subOrgs.kind, "firm"),
            isNull(subOrgs.deletedAt)
          )
        )
        .limit(1)
      if (activeOwnedFirm) {
        throw new BadRequestException(
          "A user with this email already exists. Choose a unique work email for the sub-org admin."
        )
      }

      const [existingAccount] = await db
        .select({ userId: accounts.userId })
        .from(accounts)
        .where(eq(accounts.userId, existingUser.id))
        .limit(1)

      if (existingAccount) {
        // Official account already exists — promote them when the firm is created.
        promoteExistingUserId = existingUser.id
      } else {
        // Legacy orphan row (reserved email, no password). Free the email for real sign-up.
        const freedAt = new Date()
        await db
          .update(users)
          .set({
            email: `freed.${existingUser.id}.${freedAt.getTime()}@invalid.local`,
            platformRole: "none",
            deletedAt: freedAt,
            updatedAt: freedAt,
          })
          .where(eq(users.id, existingUser.id))
      }
    }
    if (!env.DATA_ENCRYPTION_KEY?.trim()) {
      throw new BadRequestException(
        "DATA_ENCRYPTION_KEY is required before creating DocOnChain sub-organizations."
      )
    }

    let created: Awaited<ReturnType<DoconchainAdapterService["createSubOrganization"]>>
    try {
      created = await this.dc.createSubOrganization(input)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (/client key|client secret|credentials/i.test(message)) {
        throw new BadRequestException(message)
      }
      throw err
    }

    // DocOnChain sometimes returns only a numeric id on create; list has the stable UUID.
    try {
      const liveOrgs = await this.dc.fetchSubOrganizations()
      const live = findLiveOrgForCreated(
        { id: created.id, uuid: created.uuid, name: created.name },
        liveOrgs
      )
      created = canonicalizeCreatedDoconchainOrg(created, live)
    } catch (err) {
      this.log.warn(
        `Could not canonicalize DocOnChain sub-org identity after create: ${err instanceof Error ? err.message : String(err)
        }`
      )
    }

    const credential = await this.upsertDoconchainCredential(created)
    if (!credential) {
      this.log.warn(
        `DocOnChain sub-org ${created.name} created without stored client credentials; firm signing uses parent credentials until they are saved`
      )
    }

    const { token, tokenHash } = newSubOrgAdminInviteToken()
    const now = new Date()
    const expiresAt = new Date(now.getTime() + SUB_ORG_ADMIN_INVITE_TTL_MS)
    const dcInviteToken = randomBytes(24).toString("base64url")
    const subOrganizationUuid = created.uuid?.trim() || created.id?.trim()
    const doconchainOrganizationId =
      pickNumericDoconchainId(created.id, created.uuid) || created.id?.trim() || subOrganizationUuid
    /** Holding owner until the placeholder email signs up; or the existing promoted account. */
    const firmOwnerId = promoteExistingUserId ?? actorUserId
    const adminUserId = promoteExistingUserId
    const inviteAcceptedAt = promoteExistingUserId ? now : null

    const provisioned = await db.transaction(async tx => {
      if (promoteExistingUserId) {
        await tx
          .update(users)
          .set({
            name: adminName,
            emailVerified: true,
            platformRole: "sub_org_admin",
            deletedAt: null,
            updatedAt: now,
          })
          .where(eq(users.id, promoteExistingUserId))
      }

      const [firm] = await tx
        .insert(subOrgs)
        .values({
          ownerId: firmOwnerId,
          name: created.name.trim() || input.name.trim(),
          kind: "firm",
          createdAt: now,
          updatedAt: now,
        })
        .returning()
      if (!firm) throw new Error("Failed to create Quanby firm sub-organization")

      const [existingInvite] = await tx
        .select()
        .from(doconchainSubOrgInvites)
        .where(
          or(
            eq(doconchainSubOrgInvites.subOrganizationUuid, subOrganizationUuid),
            eq(doconchainSubOrgInvites.doconchainOrganizationId, doconchainOrganizationId)
          )
        )
        .limit(1)

      if (existingInvite) {
        await tx
          .update(doconchainSubOrgInvites)
          .set({
            subOrganizationUuid,
            doconchainOrganizationId,
            qlegalSubOrgId: firm.id,
            name: created.name,
            token: existingInvite.revokedAt ? dcInviteToken : existingInvite.token,
            createdByUserId: actorUserId,
            updatedAt: now,
            revokedAt: null,
          })
          .where(eq(doconchainSubOrgInvites.id, existingInvite.id))
      } else {
        await tx.insert(doconchainSubOrgInvites).values({
          subOrganizationUuid,
          doconchainOrganizationId,
          qlegalSubOrgId: firm.id,
          name: created.name,
          token: dcInviteToken,
          createdByUserId: actorUserId,
          createdAt: now,
          updatedAt: now,
        })
      }

      const [existingAdminInvite] = await tx
        .select()
        .from(subOrgAdminInvites)
        .where(
          and(
            eq(subOrgAdminInvites.subOrgId, firm.id),
            sql`lower(${subOrgAdminInvites.email}) = ${adminEmail}`
          )
        )
        .limit(1)

      if (existingAdminInvite) {
        await tx
          .update(subOrgAdminInvites)
          .set({
            userId: adminUserId,
            email: adminEmail,
            adminName,
            tokenHash,
            expiresAt,
            acceptedAt: inviteAcceptedAt,
            updatedAt: now,
          })
          .where(eq(subOrgAdminInvites.id, existingAdminInvite.id))
      } else {
        await tx.insert(subOrgAdminInvites).values({
          userId: adminUserId,
          subOrgId: firm.id,
          email: adminEmail,
          adminName,
          tokenHash,
          expiresAt,
          acceptedAt: inviteAcceptedAt,
          createdAt: now,
          updatedAt: now,
        })
      }

      return { qlegalSubOrgId: firm.id }
    })

    if (!promoteExistingUserId) {
      await this.sendSubOrgAdminInviteEmail({
        email: adminEmail,
        name: adminName,
        orgName: created.name,
        token,
      })
    }

    await this.insertAudit(
      actorUserId,
      "admin_doconchain_sub_org_created",
      "doconchain_sub_orgs",
      created.uuid || created.id,
      {
        uuid: created.uuid,
        name: created.name,
        type: created.type,
        hasClientCredentials: true,
        adminUserId,
        qlegalSubOrgId: provisioned.qlegalSubOrgId,
        inviteEmail: adminEmail,
        placeholderAdmin: !promoteExistingUserId,
      }
    )
    return {
      ...this.toAdminDoconchainSubOrg(created, credential, {
        adminUserId,
        adminName,
        adminEmail,
        adminInvitePending: !promoteExistingUserId,
      }),
      inviteEmail: adminEmail,
      qlegalSubOrgId: provisioned.qlegalSubOrgId,
      adminUserId,
    }
  }

  async getDoconchainSubOrgCredentials(
    subOrganizationUuid: string,
    ctx?: QlegalSessionContext | null
  ) {
    await this.assertDoconchainUuidInTenant(subOrganizationUuid, ctx)
    const row = await this.findDoconchainCredential(subOrganizationUuid)
    return {
      subOrganizationUuid: row.subOrganizationUuid,
      name: row.name,
      clientKey: row.clientKey,
      clientSecretMasked: this.storedDoconchainSecretMask(row.clientSecretLast4),
      hasClientSecret: Boolean(row.clientSecretEncrypted?.trim()),
    }
  }

  async revealDoconchainSubOrgSecret(input: { id: string }, actorUserId: string) {
    const row = await this.findDoconchainCredential(input.id)
    const clientSecret = decryptEnvelopeString(row.clientSecretEncrypted, env.DATA_ENCRYPTION_KEY)
    await this.insertAudit(
      actorUserId,
      "admin_doconchain_sub_org_secret_revealed",
      "doconchain_sub_org_credentials",
      row.subOrganizationUuid,
      {
        doconchainOrganizationId: row.doconchainOrganizationId,
        name: row.name,
        clientKey: row.clientKey,
      }
    )
    return {
      id: row.subOrganizationUuid,
      clientId: row.clientKey || null,
      clientSecret,
    }
  }

  private maskAdobeSignSecret(last4: string | null | undefined): string | null {
    const suffix = last4?.trim()
    return suffix ? `...${suffix.slice(-4)}` : null
  }

  private async findAdobeSignCredentialRow(subOrgId: string) {
    const [row] = await db
      .select()
      .from(adobeSignSubOrgCredentials)
      .where(eq(adobeSignSubOrgCredentials.subOrgId, subOrgId))
      .limit(1)
    return row ?? null
  }

  async getAdobeSignSubOrgCredentials(subOrgId: string, ctx?: QlegalSessionContext | null) {
    this.assertSubOrgIdInTenant(subOrgId, ctx)
    const row = await this.findAdobeSignCredentialRow(subOrgId)
    if (!row) {
      return {
        subOrgId,
        oauthClientId: null,
        oauthClientSecretMasked: null,
        hasOauthClientSecret: false,
        apiBaseUrl: null,
        isConnected: false,
      }
    }
    return {
      subOrgId: row.subOrgId,
      oauthClientId: row.oauthClientId,
      oauthClientSecretMasked: this.maskAdobeSignSecret(row.clientSecretLast4),
      hasOauthClientSecret: Boolean(row.oauthClientSecretEncrypted?.trim()),
      apiBaseUrl: row.apiBaseUrl,
      isConnected: Boolean(row.oauthRefreshTokenEncrypted?.trim()),
    }
  }

  async saveAdobeSignSubOrgCredentials(
    input: { subOrgId: string; oauthClientId: string; oauthClientSecret: string; apiBaseUrl: string },
    actorUserId: string
  ) {
    const encrypted = encryptEnvelopeString(input.oauthClientSecret, env.DATA_ENCRYPTION_KEY)
    const last4 = input.oauthClientSecret.slice(-4)
    const now = new Date()

    await db
      .insert(adobeSignSubOrgCredentials)
      .values({
        subOrgId: input.subOrgId,
        oauthClientId: input.oauthClientId,
        oauthClientSecretEncrypted: encrypted,
        apiBaseUrl: input.apiBaseUrl,
        clientSecretLast4: last4,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: adobeSignSubOrgCredentials.subOrgId,
        set: {
          oauthClientId: input.oauthClientId,
          oauthClientSecretEncrypted: encrypted,
          apiBaseUrl: input.apiBaseUrl,
          clientSecretLast4: last4,
          updatedAt: now,
        },
      })

    await this.insertAudit(
      actorUserId,
      "admin_adobe_sign_sub_org_credentials_saved",
      "adobe_sign_sub_org_credentials",
      input.subOrgId,
      { subOrgId: input.subOrgId, oauthClientId: input.oauthClientId, apiBaseUrl: input.apiBaseUrl }
    )

    return this.getAdobeSignSubOrgCredentials(input.subOrgId)
  }

  async revealAdobeSignSubOrgSecret(input: { subOrgId: string }, actorUserId: string) {
    const row = await this.findAdobeSignCredentialRow(input.subOrgId)
    if (!row?.oauthClientSecretEncrypted) {
      throw new ORPCError("NOT_FOUND", { message: "Adobe Sign credentials not found for this sub-org" })
    }
    const oauthClientSecret = decryptEnvelopeString(row.oauthClientSecretEncrypted, env.DATA_ENCRYPTION_KEY)
    await this.insertAudit(
      actorUserId,
      "admin_adobe_sign_sub_org_secret_revealed",
      "adobe_sign_sub_org_credentials",
      row.subOrgId,
      { subOrgId: row.subOrgId, oauthClientId: row.oauthClientId }
    )
    return {
      subOrgId: row.subOrgId,
      oauthClientId: row.oauthClientId,
      oauthClientSecret,
    }
  }

  async transferDoconchainCreditsToSubOrg(
    input: { subOrganizationUuid: string; credits: number },
    actorUserId: string
  ) {
    const result = await this.dc.transferCreditsToSubOrganization({
      subOrganizationUuid: input.subOrganizationUuid,
      credits: input.credits,
    })
    await this.insertAudit(
      actorUserId,
      "admin_doconchain_credits_transferred_to_sub_org",
      "doconchain_sub_orgs",
      input.subOrganizationUuid,
      {
        subOrganizationUuid: input.subOrganizationUuid,
        credits: input.credits,
        transferredCredits: result.transferredCredits,
        remainingCredits: result.remainingCredits,
        parentOrgUuid: result.parentOrgUuid,
      }
    )
    return result
  }

  async ensureDoconchainSubOrgInvite(
    input: {
      subOrganizationUuid: string
      doconchainOrganizationId: string
      name: string
    },
    actorUserId: string,
    ctx?: QlegalSessionContext | null
  ) {
    const uuid = input.subOrganizationUuid.trim()
    const orgId = input.doconchainOrganizationId.trim()
    const name = input.name.trim()
    if (!uuid || !orgId || !name) {
      throw new BadRequestException("Sub-organization uuid, id, and name are required")
    }
    await this.assertDoconchainUuidInTenant(uuid, ctx)

    const [existing] = await db
      .select()
      .from(doconchainSubOrgInvites)
      .where(eq(doconchainSubOrgInvites.subOrganizationUuid, uuid))
      .limit(1)

    if (existing && !existing.revokedAt) {
      const qlegalSubOrgId = await this.ensureQlegalFirmSubOrgForDoconchainInvite(
        name,
        actorUserId,
        existing.qlegalSubOrgId
      )
      if (qlegalSubOrgId !== existing.qlegalSubOrgId) {
        const now = new Date()
        await db
          .update(doconchainSubOrgInvites)
          .set({ qlegalSubOrgId, updatedAt: now })
          .where(eq(doconchainSubOrgInvites.id, existing.id))
      }
      return {
        subOrganizationUuid: existing.subOrganizationUuid,
        doconchainOrganizationId: existing.doconchainOrganizationId,
        name: existing.name,
        token: existing.token,
        inviteUrl: `${publicAppUrl()}/join/dc/${existing.token}`,
        createdAt: existing.createdAt.toISOString(),
        qlegalSubOrgId,
      }
    }

    const qlegalSubOrgId = await this.ensureQlegalFirmSubOrgForDoconchainInvite(
      name,
      actorUserId,
      null
    )
    const token = randomBytes(24).toString("base64url")
    const now = new Date()

    if (existing?.revokedAt) {
      const [row] = await db
        .update(doconchainSubOrgInvites)
        .set({
          doconchainOrganizationId: orgId,
          qlegalSubOrgId,
          name,
          token,
          createdByUserId: actorUserId,
          updatedAt: now,
          revokedAt: null,
        })
        .where(eq(doconchainSubOrgInvites.id, existing.id))
        .returning()
      if (!row) throw new Error("Failed to renew invite")
      await this.insertAudit(
        actorUserId,
        "admin_doconchain_sub_org_invite_renewed",
        "doconchain_sub_org_invites",
        row.id,
        { subOrganizationUuid: uuid }
      )
      return {
        subOrganizationUuid: row.subOrganizationUuid,
        doconchainOrganizationId: row.doconchainOrganizationId,
        name: row.name,
        token: row.token,
        inviteUrl: `${publicAppUrl()}/join/dc/${row.token}`,
        createdAt: row.createdAt.toISOString(),
        qlegalSubOrgId: row.qlegalSubOrgId,
      }
    }

    const [row] = await db
      .insert(doconchainSubOrgInvites)
      .values({
        subOrganizationUuid: uuid,
        doconchainOrganizationId: orgId,
        qlegalSubOrgId,
        name,
        token,
        createdByUserId: actorUserId,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
    if (!row) throw new Error("Failed to create invite")
    await this.insertAudit(
      actorUserId,
      "admin_doconchain_sub_org_invite_created",
      "doconchain_sub_org_invites",
      row.id,
      { subOrganizationUuid: uuid }
    )
    return {
      subOrganizationUuid: row.subOrganizationUuid,
      doconchainOrganizationId: row.doconchainOrganizationId,
      name: row.name,
      token: row.token,
      inviteUrl: `${publicAppUrl()}/join/dc/${row.token}`,
      createdAt: row.createdAt.toISOString(),
      qlegalSubOrgId: row.qlegalSubOrgId,
    }
  }

  async resendSubOrgAdminInvite(
    subOrganizationUuid: string,
    actorUserId: string,
    ctx?: QlegalSessionContext | null
  ) {
    const uuid = subOrganizationUuid.trim()
    await this.assertDoconchainUuidInTenant(uuid, ctx)

    const [dcInvite] = await db
      .select()
      .from(doconchainSubOrgInvites)
      .where(eq(doconchainSubOrgInvites.subOrganizationUuid, uuid))
      .limit(1)
    if (!dcInvite?.qlegalSubOrgId) {
      throw new NotFoundException("No Quanby sub-organization is linked to this DocOnChain org")
    }

    const [invite] = await db
      .select()
      .from(subOrgAdminInvites)
      .where(eq(subOrgAdminInvites.subOrgId, dcInvite.qlegalSubOrgId))
      .limit(1)
    if (!invite) {
      throw new NotFoundException("No sub-org admin invite exists for this organization")
    }
    if (invite.acceptedAt) {
      throw new BadRequestException("This invite has already been accepted")
    }

    if (invite.userId) {
      const [existingAccount] = await db
        .select({ userId: accounts.userId })
        .from(accounts)
        .where(eq(accounts.userId, invite.userId))
        .limit(1)
      if (existingAccount) {
        throw new BadRequestException("This invite has already been accepted")
      }
    }

    const { token, tokenHash } = newSubOrgAdminInviteToken()
    const now = new Date()
    await db
      .update(subOrgAdminInvites)
      .set({
        tokenHash,
        expiresAt: new Date(now.getTime() + SUB_ORG_ADMIN_INVITE_TTL_MS),
        updatedAt: now,
      })
      .where(eq(subOrgAdminInvites.id, invite.id))

    await this.sendSubOrgAdminInviteEmail({
      email: invite.email,
      name: invite.adminName?.trim() || invite.email,
      orgName: dcInvite.name,
      token,
    })
    await this.insertAudit(
      actorUserId,
      "admin_sub_org_admin_invite_resent",
      "sub_org_admin_invites",
      invite.id,
      { subOrganizationUuid: uuid, email: invite.email }
    )
    return { ok: true as const, inviteEmail: invite.email }
  }

  private async ensureQlegalFirmSubOrgForDoconchainInvite(
    name: string,
    actorUserId: string,
    existingQlegalSubOrgId: string | null
  ): Promise<string> {
    if (existingQlegalSubOrgId) {
      const [existing] = await db
        .select({ id: subOrgs.id, deletedAt: subOrgs.deletedAt })
        .from(subOrgs)
        .where(eq(subOrgs.id, existingQlegalSubOrgId))
        .limit(1)
      if (existing && !existing.deletedAt) return existing.id
    }

    const now = new Date()
    const [row] = await db
      .insert(subOrgs)
      .values({
        ownerId: actorUserId,
        name: name.trim(),
        kind: "firm",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: subOrgs.id })
    if (!row) throw new Error("Failed to create Quanby firm sub-organization for invite")
    return row.id
  }

  async deleteDoconchainSubOrg(subOrganizationUuid: string, actorUserId: string) {
    const uuid = subOrganizationUuid.trim()
    const qlegalSubOrgId = await this.returnDoconchainSubOrgMembersToParent(uuid)
    const result = await this.dc.deleteSubOrganization(uuid)
    if (qlegalSubOrgId) {
      await this.retireQlegalSubOrgAccounts(qlegalSubOrgId, actorUserId)
    }
    await db
      .delete(doconchainSubOrgCredentials)
      .where(eq(doconchainSubOrgCredentials.subOrganizationUuid, uuid))
    await db
      .delete(doconchainSubOrgInvites)
      .where(eq(doconchainSubOrgInvites.subOrganizationUuid, uuid))
    await this.insertAudit(
      actorUserId,
      "admin_doconchain_sub_org_deleted",
      "doconchain_sub_orgs",
      uuid,
      { uuid, message: result.message }
    )
    return { ok: true as const, message: result.message }
  }

  private async qlegalSubOrgIdForDoconchainUuid(
    subOrganizationUuid: string
  ): Promise<string | null> {
    const [invite] = await db
      .select({ qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId })
      .from(doconchainSubOrgInvites)
      .where(eq(doconchainSubOrgInvites.subOrganizationUuid, subOrganizationUuid.trim()))
      .limit(1)
    return invite?.qlegalSubOrgId ?? null
  }

  private async returnDoconchainSubOrgMembersToParent(
    subOrganizationUuid: string
  ): Promise<string | null> {
    const parentOrganizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
    if (!parentOrganizationId) {
      throw new Error("DOCONCHAIN_ORGANIZATION_ID is required to return members to the parent org")
    }
    const uuid = subOrganizationUuid.trim()
    const members = await this.dc.fetchSubOrganizationMembers(uuid)
    const qlegalSubOrgId = await this.qlegalSubOrgIdForDoconchainUuid(uuid)
    const parentOrgEmail = doconchainOrgEmailFallback()?.trim().toLowerCase() ?? ""

    for (const member of members) {
      const role = (member.role ?? "").trim().toLowerCase()
      const email = member.email.trim().toLowerCase()
      if (role === "owner") continue
      if (parentOrgEmail && email === parentOrgEmail) continue
      if (!member.id) {
        throw new Error(
          `Cannot remove DocOnChain sub-org member ${email || member.name}: missing member id`
        )
      }
      await this.dc.moveOrganizationMember({
        memberId: member.id,
        organizationId: parentOrganizationId,
        role: "Member",
      })
      if (qlegalSubOrgId && email) {
        await this.doconchainInvites.detachExistingEnpByEmail(email, qlegalSubOrgId)
      }
    }
    return qlegalSubOrgId
  }

  private async retireQlegalSubOrgAccounts(
    qlegalSubOrgId: string,
    actorUserId: string
  ): Promise<void> {
    // Placeholder firms stay owned by the inviting admin until the invitee accepts.
    const [firm] = await db
      .select({ ownerId: subOrgs.ownerId })
      .from(subOrgs)
      .innerJoin(users, eq(users.id, subOrgs.ownerId))
      .where(and(eq(subOrgs.id, qlegalSubOrgId), eq(users.platformRole, "sub_org_admin")))
      .limit(1)
    const secretaryRows = await db
      .select({ secretaryUserId: secretarySubOrgMemberships.secretaryUserId })
      .from(secretarySubOrgMemberships)
      .innerJoin(users, eq(users.id, secretarySubOrgMemberships.secretaryUserId))
      .where(
        and(
          eq(secretarySubOrgMemberships.subOrgId, qlegalSubOrgId),
          eq(users.platformRole, "secretary")
        )
      )
    const userIds = new Set<string>()
    if (firm?.ownerId) userIds.add(firm.ownerId)
    for (const row of secretaryRows) userIds.add(row.secretaryUserId)
    userIds.delete(actorUserId)
    for (const userId of userIds) {
      await softDeleteUserById(userId)
    }
    const now = new Date()
    await db
      .update(subOrgs)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(subOrgs.id, qlegalSubOrgId))
  }

  async listDoconchainSubOrgMembers(
    subOrganizationUuid: string,
    ctx?: QlegalSessionContext | null
  ) {
    await this.assertDoconchainUuidInTenant(subOrganizationUuid, ctx)
    const members = await this.dc.fetchSubOrganizationMembers(subOrganizationUuid)
    const parentOrgEmail = doconchainOrgEmailFallback()?.trim().toLowerCase() ?? ""
    const qlegal = await this.qlegalFirmMembersForDoconchainUuid(subOrganizationUuid)
    // Hide Owner + parent-org service account (they appear when DC nests the creator under the sub-org).
    const listed = members
      .filter(m => {
        const role = (m.role ?? "").trim().toLowerCase()
        if (role === "owner") return false
        const email = (m.email ?? "").trim().toLowerCase()
        if (parentOrgEmail && email === parentOrgEmail) return false
        return true
      })
      .map(m => ({
        ...m,
        qlegalMember: qlegal.emails.has((m.email ?? "").trim().toLowerCase()),
      }))
    const listedEmails = new Set(
      listed.map(m => (m.email ?? "").trim().toLowerCase()).filter(Boolean)
    )
    const leftovers = qlegal.members
      .filter(row => {
        if (listedEmails.has(row.email)) return false
        if (parentOrgEmail && row.email === parentOrgEmail) return false
        if (qlegal.ownerEmail && row.email === qlegal.ownerEmail) return false
        return true
      })
      .map(row => ({
        id: qlegalOnlyMemberId(row.email),
        name: row.name,
        email: row.email,
        role: "Member",
        status: "qlegal-only",
        qlegalMember: true,
      }))
    return [...listed, ...leftovers]
  }

  private async qlegalFirmMembersForDoconchainUuid(subOrganizationUuid: string): Promise<{
    emails: Set<string>
    members: Array<{ email: string; name: string }>
    ownerEmail: string | null
  }> {
    const empty: {
      emails: Set<string>
      members: Array<{ email: string; name: string }>
      ownerEmail: string | null
    } = { emails: new Set(), members: [], ownerEmail: null }
    try {
      const [invite] = await db
        .select({ qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId })
        .from(doconchainSubOrgInvites)
        .where(eq(doconchainSubOrgInvites.subOrganizationUuid, subOrganizationUuid.trim()))
        .limit(1)
      if (!invite?.qlegalSubOrgId) return empty
      const [firm] = await db
        .select({ ownerId: subOrgs.ownerId })
        .from(subOrgs)
        .where(eq(subOrgs.id, invite.qlegalSubOrgId))
        .limit(1)
      let ownerEmail: string | null = null
      if (firm?.ownerId) {
        const [owner] = await db
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, firm.ownerId))
          .limit(1)
        ownerEmail = owner?.email.trim().toLowerCase() || null
      }
      const rows = await db
        .select({
          email: users.email,
          firstName: enpProfiles.firstName,
          lastName: enpProfiles.lastName,
          userName: users.name,
        })
        .from(enpProfiles)
        .innerJoin(users, eq(enpProfiles.userId, users.id))
        .where(and(eq(enpProfiles.subOrgId, invite.qlegalSubOrgId), isNull(users.deletedAt)))
      const members = rows
        .map(row => {
          const email = row.email.trim().toLowerCase()
          const name = `${row.firstName} ${row.lastName}`.trim() || row.userName.trim()
          return { email, name: name || email }
        })
        .filter(row => row.email)
      return {
        emails: new Set(members.map(row => row.email)),
        members,
        ownerEmail,
      }
    } catch {
      return empty
    }
  }

  async deleteDoconchainSubOrgMember(
    input: { subOrganizationUuid: string; subOrgMemberId: string },
    actorUserId: string,
    ctx?: QlegalSessionContext | null
  ) {
    await this.assertDoconchainUuidInTenant(input.subOrganizationUuid, ctx)
    const parentOrganizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
    if (!parentOrganizationId) {
      throw new BadRequestException(
        "DOCONCHAIN_ORGANIZATION_ID is required to return members to the parent org"
      )
    }
    const leftoverEmail = emailFromQlegalOnlyMemberId(input.subOrgMemberId)
    let members: Awaited<ReturnType<DoconchainAdapterService["fetchSubOrganizationMembers"]>> = []
    try {
      members = await this.dc.fetchSubOrganizationMembers(input.subOrganizationUuid)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.log.error(
        `DocOnChain members list failed during delete for ${input.subOrganizationUuid}: ${message}`
      )
      // QLegal-only leftovers are listed precisely when DC is unavailable; still let admin detach them.
      if (!leftoverEmail) {
        throw new BadRequestException(`DocOnChain members unavailable: ${message.slice(0, 240)}`)
      }
    }
    const target = leftoverEmail
      ? members.find(m => (m.email ?? "").trim().toLowerCase() === leftoverEmail)
      : members.find(m => m.id === input.subOrgMemberId)
    if (target && (target.role ?? "").trim().toLowerCase() === "owner") {
      throw new BadRequestException("Cannot remove the Owner of a DocOnChain sub-organization")
    }
    const memberIdToMove = target?.id ?? (leftoverEmail ? null : input.subOrgMemberId)
    if (memberIdToMove) {
      try {
        // Prefer move-to-parent over hard delete so membership returns to Quanby parent org.
        await this.dc.moveOrganizationMember({
          memberId: memberIdToMove,
          organizationId: parentOrganizationId,
          role: "Member",
        })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        this.log.error(`DocOnChain move-to-parent failed for member ${memberIdToMove}: ${message}`)
        throw new BadRequestException(message.slice(0, 300))
      }
    }
    const email = target?.email?.trim().toLowerCase() || leftoverEmail || ""
    if (email) {
      const [invite] = await db
        .select({ qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId })
        .from(doconchainSubOrgInvites)
        .where(eq(doconchainSubOrgInvites.subOrganizationUuid, input.subOrganizationUuid.trim()))
        .limit(1)
      if (invite?.qlegalSubOrgId) {
        await this.doconchainInvites.detachExistingEnpByEmail(email, invite.qlegalSubOrgId)
      }
    }
    await this.insertAudit(
      actorUserId,
      "admin_doconchain_sub_org_member_returned_to_parent",
      "doconchain_org_members",
      input.subOrgMemberId,
      {
        subOrganizationUuid: input.subOrganizationUuid,
        parentOrganizationId,
        email: target?.email ?? null,
      }
    )
    return { ok: true as const }
  }

  async moveDoconchainOrgMember(
    input: { email: string; organizationId: string; role: string },
    actorUserId: string,
    ctx?: QlegalSessionContext | null
  ) {
    try {
      await this.assertDoconchainOrgIdInTenant(input.organizationId, ctx)
      const email = input.email.trim().toLowerCase()
      const role = input.role?.trim() || "Member"
      await this.doconchainInvites.assertEmailEligibleForEnpOrgInvite(email)
      const target = await this.resolveDoconchainSubOrgTarget(input.organizationId)
      if (!target) {
        throw new ORPCError("NOT_FOUND", {
          message: "DocOnChain sub-organization not found",
        })
      }

      try {
        const existing = await this.dc.fetchSubOrganizationMembers(target.uuid)
        const already = existing.find(m => m.email.trim().toLowerCase() === email)
        if (already?.id) {
          return {
            id: already.id,
            organizationId: target.id,
            role: already.role,
            email: already.email,
            name: already.name,
            status: already.status,
          }
        }
      } catch (err) {
        this.log.warn(
          `Could not list members of ${target.uuid} before transfer: ${err instanceof Error ? err.message : String(err)
          }`
        )
      }

      const { firstName, lastName } = namesFromEmail(email)
      await this.dc.joinMemberToDoconchainSubOrganization({
        email,
        firstName,
        lastName,
        role,
        doconchainOrganizationId: target.id,
        subOrganizationUuid: target.uuid,
      })

      const members = await this.dc.fetchSubOrganizationMembers(target.uuid).catch(() => [])
      const moved = members.find(m => m.email.trim().toLowerCase() === email)
      const [invite] = await db
        .select({ qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId })
        .from(doconchainSubOrgInvites)
        .where(eq(doconchainSubOrgInvites.subOrganizationUuid, target.uuid))
        .limit(1)
      if (invite?.qlegalSubOrgId) {
        await this.doconchainInvites.attachExistingEnpByEmail(email, invite.qlegalSubOrgId)
      }
      await this.insertAudit(
        actorUserId,
        "admin_doconchain_member_moved",
        "doconchain_org_members",
        moved?.id ?? email,
        {
          organizationId: target.id,
          subOrganizationUuid: target.uuid,
          role,
          email,
        }
      )
      return {
        id: moved?.id ?? email,
        organizationId: target.id,
        role: moved?.role ?? role,
        email: moved?.email ?? email,
        name: moved?.name ?? null,
        status: moved?.status ?? null,
      }
    } catch (error) {
      if (error instanceof ORPCError) throw error
      if (
        error instanceof BadRequestException ||
        error instanceof ForbiddenException ||
        error instanceof NotFoundException
      ) {
        throw error
      }
      const message = error instanceof Error ? error.message : String(error)
      this.log.error(`moveDoconchainOrgMember failed: ${message}`)
      throw new ORPCError("BAD_REQUEST", {
        message: message || "Failed to transfer member",
      })
    }
  }

  private async resolveDoconchainSubOrgTarget(
    organizationId: string
  ): Promise<{ id: string; uuid: string; name: string } | null> {
    const id = organizationId.trim()
    if (!id) return null
    try {
      const orgs = await this.dc.fetchSubOrganizations()
      const listed = orgs.find(org => org.id === id || org.uuid === id)
      if (listed) return { id: listed.id, uuid: listed.uuid, name: listed.name }
    } catch (err) {
      this.log.warn(
        `Failed to list DocOnChain sub-orgs while resolving ${id}: ${err instanceof Error ? err.message : String(err)
        }`
      )
    }
    const [invite] = await db
      .select({
        id: doconchainSubOrgInvites.doconchainOrganizationId,
        uuid: doconchainSubOrgInvites.subOrganizationUuid,
        name: doconchainSubOrgInvites.name,
      })
      .from(doconchainSubOrgInvites)
      .where(
        or(
          eq(doconchainSubOrgInvites.doconchainOrganizationId, id),
          eq(doconchainSubOrgInvites.subOrganizationUuid, id)
        )
      )
      .limit(1)
    return invite ?? null
  }

  async createSubOrg(
    input: { ownerUserId: string; name: string; kind: "personal" | "firm" },
    actorUserId: string
  ) {
    const [owner] = await db.select().from(users).where(eq(users.id, input.ownerUserId)).limit(1)
    if (!owner || owner.deletedAt) throw new NotFoundException("Owner user not found")

    const now = new Date()
    const [row] = await db
      .insert(subOrgs)
      .values({
        ownerId: input.ownerUserId,
        name: input.name,
        kind: input.kind,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
    if (!row) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create sub-org" })
    await this.insertAudit(actorUserId, "admin_sub_org_created", "sub_orgs", row.id, {
      ownerId: input.ownerUserId,
    })
    return this.toSubOrgDto(row)
  }

  async updateSubOrg(
    input: {
      id: string
      name?: string
      primaryColor?: string | null
      accentColor?: string | null
      logoFileObjectId?: string | null
    },
    actorUserId: string,
    ctx?: QlegalSessionContext | null
  ) {
    const scope = tenantSubOrgIds(ctx)
    if (scope && !scope.includes(input.id)) {
      throw new ForbiddenException("You can only update your own sub-organization")
    }
    const [existing] = await db.select().from(subOrgs).where(eq(subOrgs.id, input.id)).limit(1)
    if (!existing || existing.deletedAt) throw new NotFoundException("Sub-organization not found")
    const brandingPatch =
      input.primaryColor !== undefined ||
      input.accentColor !== undefined ||
      input.logoFileObjectId !== undefined
    if (brandingPatch && existing.kind !== "firm") {
      throw new ORPCError("BAD_REQUEST", { message: "Branding can only be set on a law firm" })
    }
    if (input.logoFileObjectId) {
      const [logo] = await db
        .select({
          id: fileObjects.id,
          purpose: fileObjects.purpose,
          subOrgId: fileObjects.subOrgId,
          deletedAt: fileObjects.deletedAt,
        })
        .from(fileObjects)
        .where(eq(fileObjects.id, input.logoFileObjectId))
        .limit(1)
      if (!logo || logo.deletedAt || logo.purpose !== "org_logo" || logo.subOrgId !== input.id) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Logo must be an org_logo file uploaded to this firm",
        })
      }
    }
    const now = new Date()
    const patch: Partial<typeof subOrgs.$inferInsert> = { updatedAt: now }
    if (input.name !== undefined) patch.name = input.name
    if (input.primaryColor !== undefined) patch.primaryColor = input.primaryColor
    if (input.accentColor !== undefined) patch.accentColor = input.accentColor
    if (input.logoFileObjectId !== undefined) patch.logoFileObjectId = input.logoFileObjectId
    const [row] = await db.update(subOrgs).set(patch).where(eq(subOrgs.id, input.id)).returning()
    if (!row) throw new NotFoundException("Sub-organization not found")
    await this.insertAudit(actorUserId, "admin_sub_org_updated", "sub_orgs", row.id, {
      name: input.name,
      primaryColor: input.primaryColor,
      accentColor: input.accentColor,
      logoFileObjectId: input.logoFileObjectId,
    })
    return this.toSubOrgDto(row)
  }

  async softDeleteSubOrg(subOrgId: string, actorUserId: string) {
    const [existing] = await db.select().from(subOrgs).where(eq(subOrgs.id, subOrgId)).limit(1)
    if (!existing || existing.deletedAt) throw new NotFoundException("Sub-organization not found")
    const now = new Date()
    await db.update(subOrgs).set({ deletedAt: now, updatedAt: now }).where(eq(subOrgs.id, subOrgId))
    await this.insertAudit(actorUserId, "admin_sub_org_soft_deleted", "sub_orgs", subOrgId, {})
    return { ok: true as const }
  }

  async registryOversight() {
    const acts = await db.select().from(registryActs)
    const byEnp = new Map<
      string,
      { total: number; pending: number; failed: number; lastActivity: Date | null }
    >()
    for (const a of acts) {
      const cur = byEnp.get(a.enpUserId) ?? {
        total: 0,
        pending: 0,
        failed: 0,
        lastActivity: null,
      }
      cur.total++
      if (!terminalSc.includes(a.scStatus)) cur.pending++
      if (a.scStatus === "sync_failed" || a.scStatus === "rejected") cur.failed++
      const activityAt = a.updatedAt ?? a.executedAt
      if (!cur.lastActivity || activityAt > cur.lastActivity) {
        cur.lastActivity = activityAt
      }
      byEnp.set(a.enpUserId, cur)
    }

    const enpUserIds = [...byEnp.keys()]
    const enpByUserId = new Map<string, typeof enpProfiles.$inferSelect>()
    if (enpUserIds.length > 0) {
      const enpRows = await db
        .select()
        .from(enpProfiles)
        .where(inArray(enpProfiles.userId, enpUserIds))
      for (const row of enpRows) {
        enpByUserId.set(row.userId, row)
      }
    }

    const out = []
    for (const [enpUserId, stats] of byEnp) {
      const [u] = await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, enpUserId))
        .limit(1)
      const enp = enpByUserId.get(enpUserId)
      out.push({
        enpUserId,
        enpName: u?.name ?? "Unknown",
        totalActs: stats.total,
        pendingScActs: stats.pending,
        failedScActs: stats.failed,
        lastActivityAt: stats.lastActivity?.toISOString() ?? null,
        commissionStatus: deriveEnpCommissionRecordStatus(enp),
      })
    }
    return out.sort((a, b) => b.totalActs - a.totalActs)
  }

  async listCtcRequests(input: AdminListCtcRequestsInput): Promise<AdminListCtcRequestsResult> {
    const filters: SQL[] = [eq(enbAccessRequests.certifiedTrueCopy, true)]
    if (input.outcome) {
      filters.push(eq(enbAccessRequests.outcome, input.outcome))
    }
    const where = and(...filters)

    const [totalRow, rows] = await Promise.all([
      db.select({ n: count() }).from(enbAccessRequests).where(where),
      db
        .select({
          id: enbAccessRequests.id,
          enpUserId: enbAccessRequests.enpUserId,
          requesterUserId: enbAccessRequests.requesterUserId,
          requesterName: enbAccessRequests.requesterName,
          registryActId: enbAccessRequests.registryActId,
          bookNo: enbAccessRequests.bookNo,
          appointmentId: enbAccessRequests.appointmentId,
          requestType: enbAccessRequests.requestType,
          lawfulPurpose: enbAccessRequests.lawfulPurpose,
          requesterPaymentMethod: enbAccessRequests.requesterPaymentMethod,
          paymentIntentId: enbAccessRequests.paymentIntentId,
          outcome: enbAccessRequests.outcome,
          refusalReason: enbAccessRequests.refusalReason,
          requestedAt: enbAccessRequests.requestedAt,
          decidedAt: enbAccessRequests.decidedAt,
          registryActTitle: registryActs.title,
          entryNumber: registryActs.entryNumber,
          actNumber: registryActs.actNumber,
          paymentStatus: paymentIntents.status,
        })
        .from(enbAccessRequests)
        .leftJoin(registryActs, eq(enbAccessRequests.registryActId, registryActs.id))
        .leftJoin(paymentIntents, eq(enbAccessRequests.paymentIntentId, paymentIntents.id))
        .where(where)
        .orderBy(desc(enbAccessRequests.requestedAt))
        .limit(input.limit)
        .offset(input.offset),
    ])

    const enpIds = [...new Set(rows.map(row => row.enpUserId))]
    const enpNameById = new Map<string, string>()
    if (enpIds.length > 0) {
      const [enpRows, userRows] = await Promise.all([
        db
          .select({
            userId: enpProfiles.userId,
            prefix: enpProfiles.prefix,
            firstName: enpProfiles.firstName,
            lastName: enpProfiles.lastName,
            suffix: enpProfiles.suffix,
          })
          .from(enpProfiles)
          .where(inArray(enpProfiles.userId, enpIds)),
        db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, enpIds)),
      ])
      for (const u of userRows) {
        enpNameById.set(u.id, u.name)
      }
      for (const e of enpRows) {
        const formatted = [e.prefix, e.firstName, e.lastName, e.suffix]
          .filter(Boolean)
          .join(" ")
          .trim()
        if (formatted) enpNameById.set(e.userId, formatted)
      }
    }

    const needsSucceededLookup = rows.filter(
      row =>
        row.requesterPaymentMethod === "online" &&
        row.paymentStatus !== "succeeded" &&
        Boolean(row.id)
    )
    const succeededByRequestId = new Set<string>()
    if (needsSucceededLookup.length > 0) {
      const requestIds = needsSucceededLookup.map(row => row.id)
      const succeededRows = await db
        .select({ enbAccessRequestId: paymentIntents.enbAccessRequestId })
        .from(paymentIntents)
        .where(
          and(
            inArray(paymentIntents.enbAccessRequestId, requestIds),
            eq(paymentIntents.provider, "tlpe"),
            eq(paymentIntents.status, "succeeded")
          )
        )
      for (const row of succeededRows) {
        if (row.enbAccessRequestId) succeededByRequestId.add(row.enbAccessRequestId)
      }
    }

    return {
      items: rows.map(row => ({
        id: row.id,
        enpUserId: row.enpUserId,
        enpName: enpNameById.get(row.enpUserId) ?? "ENP",
        requesterUserId: row.requesterUserId,
        requesterName: row.requesterName,
        registryActId: row.registryActId,
        registryActTitle: row.registryActTitle ?? null,
        entryNumber: row.entryNumber ?? row.actNumber ?? null,
        bookNo: row.bookNo,
        appointmentId: row.appointmentId,
        requestType: row.requestType,
        lawfulPurpose: row.lawfulPurpose,
        requesterPaymentMethod: row.requesterPaymentMethod ?? null,
        ctcPaymentStatus: succeededByRequestId.has(row.id)
          ? "succeeded"
          : (row.paymentStatus ?? null),
        outcome: row.outcome,
        refusalReason: row.refusalReason,
        requestedAt: row.requestedAt.toISOString(),
        decidedAt: row.decidedAt?.toISOString() ?? null,
      })),
      total: totalRow[0]?.n ?? 0,
      limit: input.limit,
      offset: input.offset,
    }
  }

  async cancellationAnalytics(
    input: AdminCancellationAnalyticsInput
  ): Promise<AdminCancellationAnalytics> {
    const from = new Date(input.from)
    const to = new Date(input.to)
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new ORPCError("BAD_REQUEST", { message: "Invalid from/to date range" })
    }
    if (from > to) {
      throw new ORPCError("BAD_REQUEST", { message: "`from` must be on or before `to`" })
    }

    const rangeEnd = new Date(to)
    rangeEnd.setHours(23, 59, 59, 999)

    const filters = [
      eq(appointments.status, "cancelled"),
      gte(appointments.updatedAt, from),
      lte(appointments.updatedAt, rangeEnd),
    ]
    if (input.cancelledBy === "client" || input.cancelledBy === "enp") {
      filters.push(eq(appointments.cancelledBy, input.cancelledBy))
    }

    const rows = await db
      .select({
        id: appointments.id,
        title: appointments.title,
        scheduledAt: appointments.scheduledAt,
        updatedAt: appointments.updatedAt,
        cancelledBy: appointments.cancelledBy,
        declineReason: appointments.declineReason,
        cancelReasonCode: appointments.cancelReasonCode,
        clientUserId: appointments.clientUserId,
        enpUserId: appointments.enpUserId,
      })
      .from(appointments)
      .where(and(...filters))
      .orderBy(desc(appointments.updatedAt))

    const totals = { all: 0, client: 0, enp: 0 }
    const breakdownMap = new Map<
      string,
      { code: string; cancelledBy: "client" | "enp"; count: number }
    >()
    const trendMap = new Map<string, { clientCount: number; enpCount: number }>()

    for (const row of rows) {
      const cancelledBy = row.cancelledBy === "enp" ? "enp" : "client"
      totals.all++
      if (cancelledBy === "client") totals.client++
      else totals.enp++

      const code = resolveCancelReasonCodeFromStored({
        cancelledBy,
        declineReason: row.declineReason,
        cancelReasonCode: row.cancelReasonCode,
      })
      const key = `${cancelledBy}:${code}`
      const cur = breakdownMap.get(key) ?? { code, cancelledBy, count: 0 }
      cur.count++
      breakdownMap.set(key, cur)

      const day = row.updatedAt.toISOString().slice(0, 10)
      const trend = trendMap.get(day) ?? { clientCount: 0, enpCount: 0 }
      if (cancelledBy === "client") trend.clientCount++
      else trend.enpCount++
      trendMap.set(day, trend)
    }

    const reasonBreakdown = [...breakdownMap.values()]
      .map(item => ({
        code: item.code,
        label: labelForCancelReasonCode(item.code, item.cancelledBy),
        cancelledBy: item.cancelledBy,
        count: item.count,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))

    const trend: AdminCancellationAnalytics["trend"] = []
    const cursor = new Date(from)
    cursor.setHours(0, 0, 0, 0)
    const endDay = new Date(to)
    endDay.setHours(0, 0, 0, 0)
    while (cursor <= endDay) {
      const date = cursor.toISOString().slice(0, 10)
      const point = trendMap.get(date) ?? { clientCount: 0, enpCount: 0 }
      trend.push({ date, ...point })
      cursor.setDate(cursor.getDate() + 1)
    }

    const recentRows = rows.slice(0, 25)
    const userIds = [
      ...new Set(recentRows.flatMap(r => [r.clientUserId, r.enpUserId].filter(Boolean))),
    ]
    const nameById = new Map<string, string>()
    if (userIds.length > 0) {
      const nameRows = await db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, userIds))
      for (const u of nameRows) {
        nameById.set(u.id, u.name)
      }
    }

    const recent = recentRows.map(row => {
      const cancelledBy: "client" | "enp" = row.cancelledBy === "enp" ? "enp" : "client"
      const reasonCode = resolveCancelReasonCodeFromStored({
        cancelledBy,
        declineReason: row.declineReason,
        cancelReasonCode: row.cancelReasonCode,
      })
      return {
        id: row.id,
        title: row.title,
        scheduledAt: row.scheduledAt.toISOString(),
        cancelledAt: row.updatedAt.toISOString(),
        cancelledBy,
        reasonCode,
        reasonLabel: labelForCancelReasonCode(reasonCode, cancelledBy),
        reasonText: row.declineReason ?? null,
        clientName: nameById.get(row.clientUserId) ?? null,
        enpName: nameById.get(row.enpUserId) ?? null,
      }
    })

    return { totals, reasonBreakdown, trend, recent }
  }

  private toChatbotKnowledgeItem(
    row: typeof chatbotKnowledgeItems.$inferSelect
  ): ChatbotKnowledgeItem {
    return {
      id: row.id,
      section: row.section,
      kind: row.kind,
      heading: row.heading,
      question: row.question,
      answerText: row.answerText,
      source: row.source,
      isFeatured: row.isFeatured,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  async listChatbotKnowledgeItems(input: AdminListChatbotKnowledgeInput) {
    const filters: SQL[] = []

    if (input.section) {
      filters.push(eq(chatbotKnowledgeItems.section, input.section))
    }
    if (input.kind) {
      filters.push(eq(chatbotKnowledgeItems.kind, input.kind))
    }
    const q = input.q?.trim()
    if (q) {
      const like = `%${q}%`
      filters.push(
        or(
          ilike(chatbotKnowledgeItems.heading, like),
          ilike(chatbotKnowledgeItems.answerText, like)
        )!
      )
    }

    const where = filters.length > 0 ? and(...filters) : undefined

    const [countRow] = await db.select({ n: count() }).from(chatbotKnowledgeItems).where(where)
    const rows = await db
      .select()
      .from(chatbotKnowledgeItems)
      .where(where)
      .orderBy(desc(chatbotKnowledgeItems.updatedAt))
      .limit(input.limit)
      .offset(input.offset)

    return {
      items: rows.map(row => this.toChatbotKnowledgeItem(row)),
      total: Number(countRow?.n ?? 0),
    }
  }

  async createChatbotKnowledgeItem(
    input: AdminCreateChatbotKnowledgeItemInput,
    actorUserId: string
  ) {
    const [row] = await db
      .insert(chatbotKnowledgeItems)
      .values({
        section: input.section,
        kind: input.kind,
        heading: input.heading,
        question: input.question,
        answerText: input.answerText,
        source: "manual",
        createdBy: actorUserId,
        updatedBy: actorUserId,
      })
      .returning()

    await this.chatbotKnowledgeIndex.reembedItem(row!.id)
    await this.insertAudit(
      actorUserId,
      "admin_chatbot_knowledge_created",
      "chatbot_knowledge_items",
      String(row!.id),
      { section: row!.section, kind: row!.kind, heading: row!.heading }
    )
    return this.toChatbotKnowledgeItem(row!)
  }

  async updateChatbotKnowledgeItem(
    input: AdminUpdateChatbotKnowledgeItemInput,
    actorUserId: string
  ) {
    const [existing] = await db
      .select()
      .from(chatbotKnowledgeItems)
      .where(eq(chatbotKnowledgeItems.id, input.id))
      .limit(1)
    if (!existing) {
      throw new NotFoundException(`Chatbot knowledge item ${input.id} not found`)
    }

    const [updated] = await db
      .update(chatbotKnowledgeItems)
      .set({
        section: input.section,
        kind: input.kind,
        heading: input.heading,
        question: input.question,
        answerText: input.answerText,
        updatedBy: actorUserId,
        updatedAt: new Date(),
      })
      .where(eq(chatbotKnowledgeItems.id, input.id))
      .returning()

    await this.chatbotKnowledgeIndex.reembedItem(input.id)
    await this.insertAudit(
      actorUserId,
      "admin_chatbot_knowledge_updated",
      "chatbot_knowledge_items",
      String(input.id),
      {
        section: { from: existing.section, to: updated!.section },
        answerText: { from: existing.answerText, to: updated!.answerText },
      }
    )
    return this.toChatbotKnowledgeItem(updated!)
  }

  async deleteChatbotKnowledgeItem(id: number, actorUserId: string): Promise<void> {
    const [existing] = await db
      .select({ id: chatbotKnowledgeItems.id })
      .from(chatbotKnowledgeItems)
      .where(eq(chatbotKnowledgeItems.id, id))
      .limit(1)
    if (!existing) {
      throw new NotFoundException(`Chatbot knowledge item ${id} not found`)
    }
    await db.delete(chatbotKnowledgeItems).where(eq(chatbotKnowledgeItems.id, id))
    this.chatbotKnowledgeIndex.removeItem(id)
    await this.insertAudit(
      actorUserId,
      "admin_chatbot_knowledge_deleted",
      "chatbot_knowledge_items",
      String(id),
      {}
    )
  }

  async setChatbotKnowledgeItemFeatured(
    input: AdminSetChatbotKnowledgeItemFeaturedInput,
    actorUserId: string
  ) {
    const [existing] = await db
      .select()
      .from(chatbotKnowledgeItems)
      .where(eq(chatbotKnowledgeItems.id, input.id))
      .limit(1)
    if (!existing) {
      throw new NotFoundException(`Chatbot knowledge item ${input.id} not found`)
    }

    if (input.isFeatured) {
      if (existing.kind !== "quick_answer") {
        throw new BadRequestException(
          "Only quick_answer items can be featured — they're the ones with a real question to show as a chip."
        )
      }
      if (!existing.isFeatured) {
        const [featuredCountRow] = await db
          .select({ n: count() })
          .from(chatbotKnowledgeItems)
          .where(eq(chatbotKnowledgeItems.isFeatured, true))
        if (Number(featuredCountRow?.n ?? 0) >= CHATBOT_FEATURED_QUESTION_LIMIT) {
          throw new BadRequestException(
            `Only ${CHATBOT_FEATURED_QUESTION_LIMIT} questions can be featured at once — unfeature one first.`
          )
        }
      }
    }

    const [updated] = await db
      .update(chatbotKnowledgeItems)
      .set({ isFeatured: input.isFeatured, updatedBy: actorUserId, updatedAt: new Date() })
      .where(eq(chatbotKnowledgeItems.id, input.id))
      .returning()

    await this.chatbotKnowledgeIndex.reembedItem(input.id)
    await this.insertAudit(
      actorUserId,
      input.isFeatured ? "admin_chatbot_knowledge_featured" : "admin_chatbot_knowledge_unfeatured",
      "chatbot_knowledge_items",
      String(input.id),
      {}
    )
    return this.toChatbotKnowledgeItem(updated!)
  }

  async listChatbotConversations(input: AdminListChatbotConversationsInput) {
    const [countRow] = await db.select({ n: count() }).from(chatbotConversations)
    const rows = await db
      .select({
        id: chatbotConversations.id,
        sessionId: chatbotConversations.sessionId,
        ip: chatbotConversations.ip,
        startedAt: chatbotConversations.startedAt,
        lastMessageAt: chatbotConversations.lastMessageAt,
        messageCount: count(chatbotMessages.id),
      })
      .from(chatbotConversations)
      .leftJoin(chatbotMessages, eq(chatbotMessages.conversationId, chatbotConversations.id))
      .groupBy(chatbotConversations.id)
      .orderBy(desc(chatbotConversations.lastMessageAt))
      .limit(input.limit)
      .offset(input.offset)

    return {
      items: rows.map(row => ({
        id: row.id,
        sessionId: row.sessionId,
        ip: row.ip,
        startedAt: row.startedAt.toISOString(),
        lastMessageAt: row.lastMessageAt.toISOString(),
        messageCount: Number(row.messageCount),
      })),
      total: Number(countRow?.n ?? 0),
    }
  }

  async getChatbotConversation(id: number): Promise<ChatbotConversationDetail> {
    const [conversation] = await db
      .select()
      .from(chatbotConversations)
      .where(eq(chatbotConversations.id, id))
      .limit(1)
    if (!conversation) {
      throw new NotFoundException(`Chatbot conversation ${id} not found`)
    }

    const messages = await db
      .select()
      .from(chatbotMessages)
      .where(eq(chatbotMessages.conversationId, id))
      .orderBy(chatbotMessages.createdAt)

    return {
      id: conversation.id,
      sessionId: conversation.sessionId,
      ip: conversation.ip,
      startedAt: conversation.startedAt.toISOString(),
      lastMessageAt: conversation.lastMessageAt.toISOString(),
      messageCount: messages.length,
      messages: messages.map(m => ({
        id: m.id,
        role: m.role,
        content: m.content,
        section: m.section as ChatbotConversationDetail["messages"][number]["section"],
        matchedVia: m.matchedVia,
        createdAt: m.createdAt.toISOString(),
      })),
    }
  }

  private toChatbotOcrUpload(
    row: Pick<
      typeof chatbotOcrUploads.$inferSelect,
      "id" | "extractedText" | "status" | "createdAt"
    >
  ): ChatbotOcrUpload {
    return {
      id: row.id,
      extractedText: row.extractedText,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    }
  }

  async extractChatbotOcrText(input: AdminChatbotOcrExtractInput): Promise<ChatbotOcrUpload> {
    if (!this.chatbotOpenai.isConfigured()) {
      throw new BadRequestException(
        "OCR extraction is unavailable — CHATBOT_OPENAI_API_KEY is not configured."
      )
    }

    let extractedText: string
    try {
      extractedText = await this.chatbotOpenai.extractTextFromImage(
        input.imageBase64,
        input.mimeType
      )
    } catch (error) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: `Could not extract text from image: ${error instanceof Error ? error.message : String(error)}`,
      })
    }

    const [row] = await db
      .insert(chatbotOcrUploads)
      .values({
        imageData: input.imageBase64,
        mimeType: input.mimeType,
        extractedText,
        status: "pending",
      })
      .returning()
    return this.toChatbotOcrUpload(row!)
  }

  async listPendingChatbotOcrUploads(): Promise<ChatbotOcrUpload[]> {
    // Explicit columns only — must NOT select imageData/mimeType here. This query is
    // polled by the admin review UI and must not pull multi-MB image blobs out of
    // Postgres on every request; toChatbotOcrUpload never reads those fields anyway.
    const rows = await db
      .select({
        id: chatbotOcrUploads.id,
        extractedText: chatbotOcrUploads.extractedText,
        status: chatbotOcrUploads.status,
        createdAt: chatbotOcrUploads.createdAt,
      })
      .from(chatbotOcrUploads)
      .where(eq(chatbotOcrUploads.status, "pending"))
      .orderBy(desc(chatbotOcrUploads.createdAt))
    return rows.map(row => this.toChatbotOcrUpload(row))
  }

  async approveChatbotOcrUpload(input: AdminApproveChatbotOcrUploadInput, actorUserId: string) {
    const [upload] = await db
      .select()
      .from(chatbotOcrUploads)
      .where(eq(chatbotOcrUploads.id, input.id))
      .limit(1)
    if (!upload) {
      throw new NotFoundException(`OCR upload ${input.id} not found`)
    }
    if (upload.status !== "pending") {
      throw new BadRequestException(`OCR upload ${input.id} is already ${upload.status}`)
    }

    // Transactional: if the upload-status update fails after the knowledge item
    // insert, a retry would re-pass the pending-status guard above and create a
    // duplicate knowledge item.
    const knowledgeItem = await db.transaction(async tx => {
      const [inserted] = await tx
        .insert(chatbotKnowledgeItems)
        .values({
          section: input.section,
          kind: input.kind,
          heading: input.heading,
          question: input.question,
          answerText: input.editedText,
          source: "ocr",
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()

      await tx
        .update(chatbotOcrUploads)
        .set({
          status: "approved",
          reviewedBy: actorUserId,
          knowledgeItemId: inserted!.id,
          // Source image no longer needed once review is done — only the
          // extracted text and the new knowledge item persist.
          imageData: null,
        })
        .where(eq(chatbotOcrUploads.id, input.id))

      return inserted!
    })

    // Kept outside the transaction — it does its own DB read plus a network call to
    // OpenAI for embeddings, and there's no reason to hold the knowledge-item
    // transaction open across that.
    await this.chatbotKnowledgeIndex.reembedItem(knowledgeItem.id)
    await this.insertAudit(
      actorUserId,
      "admin_chatbot_ocr_approved",
      "chatbot_ocr_uploads",
      String(input.id),
      { knowledgeItemId: knowledgeItem.id, section: knowledgeItem.section }
    )
    return this.toChatbotKnowledgeItem(knowledgeItem)
  }

  async discardChatbotOcrUpload(id: number, actorUserId: string): Promise<void> {
    const [upload] = await db
      .select({ id: chatbotOcrUploads.id })
      .from(chatbotOcrUploads)
      .where(eq(chatbotOcrUploads.id, id))
      .limit(1)
    if (!upload) {
      throw new NotFoundException(`OCR upload ${id} not found`)
    }
    await db
      .update(chatbotOcrUploads)
      .set({ status: "discarded", reviewedBy: actorUserId, imageData: null })
      .where(eq(chatbotOcrUploads.id, id))
    await this.insertAudit(
      actorUserId,
      "admin_chatbot_ocr_discarded",
      "chatbot_ocr_uploads",
      String(id),
      {}
    )
  }

  private toChatbotDocumentUpload(
    row: Pick<
      typeof chatbotDocumentUploads.$inferSelect,
      "id" | "sourceType" | "fileName" | "extractedText" | "status" | "createdAt"
    >
  ): ChatbotDocumentUpload {
    return {
      id: row.id,
      sourceType: row.sourceType,
      fileName: row.fileName,
      extractedText: row.extractedText,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    }
  }

  async extractChatbotDocumentText(
    input: AdminChatbotDocumentExtractInput
  ): Promise<ChatbotDocumentUpload> {
    const sourceType = resolveDocumentSourceType(input.mimeType)
    if (!sourceType) {
      throw new BadRequestException(`Unsupported document MIME type "${input.mimeType}"`)
    }

    let extractedText: string
    try {
      const buffer = Buffer.from(input.fileBase64, "base64")
      extractedText = await extractDocumentText(buffer, sourceType)
    } catch (error) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: `Could not extract text from document: ${error instanceof Error ? error.message : String(error)}`,
      })
    }

    const [row] = await db
      .insert(chatbotDocumentUploads)
      .values({
        sourceType,
        fileName: input.fileName ?? null,
        extractedText,
        status: "pending",
      })
      .returning()
    return this.toChatbotDocumentUpload(row!)
  }

  async listPendingChatbotDocumentUploads(): Promise<ChatbotDocumentUpload[]> {
    const rows = await db
      .select({
        id: chatbotDocumentUploads.id,
        sourceType: chatbotDocumentUploads.sourceType,
        fileName: chatbotDocumentUploads.fileName,
        extractedText: chatbotDocumentUploads.extractedText,
        status: chatbotDocumentUploads.status,
        createdAt: chatbotDocumentUploads.createdAt,
      })
      .from(chatbotDocumentUploads)
      .where(eq(chatbotDocumentUploads.status, "pending"))
      .orderBy(desc(chatbotDocumentUploads.createdAt))
    return rows.map(row => this.toChatbotDocumentUpload(row))
  }

  async approveChatbotDocumentUpload(
    input: AdminApproveChatbotDocumentUploadInput,
    actorUserId: string
  ) {
    const [upload] = await db
      .select({ id: chatbotDocumentUploads.id, status: chatbotDocumentUploads.status })
      .from(chatbotDocumentUploads)
      .where(eq(chatbotDocumentUploads.id, input.id))
      .limit(1)
    if (!upload) {
      throw new NotFoundException(`Document upload ${input.id} not found`)
    }
    if (upload.status !== "pending") {
      throw new BadRequestException(`Document upload ${input.id} is already ${upload.status}`)
    }

    const knowledgeItem = await db.transaction(async tx => {
      const [inserted] = await tx
        .insert(chatbotKnowledgeItems)
        .values({
          section: input.section,
          kind: input.kind,
          heading: input.heading,
          question: input.question,
          answerText: input.editedText,
          source: "manual",
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()

      await tx
        .update(chatbotDocumentUploads)
        .set({ status: "approved", reviewedBy: actorUserId, knowledgeItemId: inserted!.id })
        .where(eq(chatbotDocumentUploads.id, input.id))

      return inserted!
    })

    await this.chatbotKnowledgeIndex.reembedItem(knowledgeItem.id)
    await this.insertAudit(
      actorUserId,
      "admin_chatbot_document_approved",
      "chatbot_document_uploads",
      String(input.id),
      { knowledgeItemId: knowledgeItem.id, section: knowledgeItem.section }
    )
    return this.toChatbotKnowledgeItem(knowledgeItem)
  }

  async discardChatbotDocumentUpload(id: number, actorUserId: string): Promise<void> {
    const [upload] = await db
      .select({ id: chatbotDocumentUploads.id })
      .from(chatbotDocumentUploads)
      .where(eq(chatbotDocumentUploads.id, id))
      .limit(1)
    if (!upload) {
      throw new NotFoundException(`Document upload ${id} not found`)
    }
    await db
      .update(chatbotDocumentUploads)
      .set({ status: "discarded", reviewedBy: actorUserId })
      .where(eq(chatbotDocumentUploads.id, id))
    await this.insertAudit(
      actorUserId,
      "admin_chatbot_document_discarded",
      "chatbot_document_uploads",
      String(id),
      {}
    )
  }

  async listIntegrationApiKeys(): Promise<{ items: AdminIntegrationApiKey[] }> {
    const rows = await db
      .select()
      .from(integrationApiKeys)
      .orderBy(desc(integrationApiKeys.createdAt))
    return { items: rows.map(row => this.toIntegrationApiKey(row)) }
  }

  async createIntegrationApiKey(
    input: AdminCreateIntegrationApiKeyInput,
    actorUserId: string
  ): Promise<AdminCreateIntegrationApiKeyResult> {
    const name = input.name.trim()
    if (!name) throw new BadRequestException("API key name is required")

    const plaintext = generateIntegrationApiKeyPlaintext()
    const now = new Date()
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new BadRequestException("Invalid expiresAt")
    }
    if (expiresAt && expiresAt.getTime() <= now.getTime()) {
      throw new BadRequestException("expiresAt must be in the future")
    }

    const webhookUrl = input.webhookUrl?.trim() || null
    const webhookSecret = webhookUrl ? generatePartnerWebhookSecret() : null

    const [created] = await db
      .insert(integrationApiKeys)
      .values({
        name,
        keyPrefix: integrationApiKeyPrefix(plaintext),
        keyHash: hashIntegrationApiKey(plaintext),
        keyEncrypted: encryptEnvelopeString(plaintext, env.DATA_ENCRYPTION_KEY),
        scopes: input.scopes ?? ["enps:read"],
        redirectUris: [...new Set(input.redirectUris ?? [])],
        webhookUrl,
        webhookSecretEncrypted: webhookSecret
          ? encryptEnvelopeString(webhookSecret, env.DATA_ENCRYPTION_KEY)
          : null,
        createdByUserId: actorUserId,
        expiresAt,
        createdAt: now,
        updatedAt: now,
      })
      .returning()

    if (!created) {
      throw new BadRequestException("Failed to create integration API key")
    }

    await this.insertAudit(
      actorUserId,
      "admin_integration_api_key_created",
      "integration_api_keys",
      created.id,
      {
        name: created.name,
        keyPrefix: created.keyPrefix,
        scopes: created.scopes,
        redirectUris: created.redirectUris,
        webhookUrl: created.webhookUrl,
      }
    )

    return {
      ...this.toIntegrationApiKey(created),
      apiKey: plaintext,
      webhookSecret,
    }
  }

  async updateIntegrationApiKey(
    input: AdminUpdateIntegrationApiKeyInput,
    actorUserId: string
  ): Promise<AdminIntegrationApiKey> {
    const [existing] = await db
      .select()
      .from(integrationApiKeys)
      .where(eq(integrationApiKeys.id, input.id))
      .limit(1)
    if (!existing) {
      throw new NotFoundException(`Integration API key ${input.id} not found`)
    }
    if (existing.revokedAt) {
      throw new BadRequestException("Cannot update a revoked API key")
    }

    const patch: Partial<typeof integrationApiKeys.$inferInsert> = { updatedAt: new Date() }
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.scopes !== undefined) patch.scopes = [...new Set(input.scopes)]
    if (input.redirectUris !== undefined) patch.redirectUris = [...new Set(input.redirectUris)]
    if (input.webhookUrl !== undefined) {
      const webhookUrl = input.webhookUrl?.trim() || null
      patch.webhookUrl = webhookUrl
      if (!webhookUrl) patch.webhookSecretEncrypted = null
    }
    if (input.documentReturnUrl !== undefined) {
      patch.documentReturnUrl = input.documentReturnUrl?.trim() || null
    }
    if (input.documentReturnApiKey !== undefined) {
      const returnKey = input.documentReturnApiKey?.trim() || null
      patch.documentReturnApiKeyEncrypted = returnKey
        ? encryptEnvelopeString(returnKey, env.DATA_ENCRYPTION_KEY)
        : null
    }

    const [updated] = await db
      .update(integrationApiKeys)
      .set(patch)
      .where(eq(integrationApiKeys.id, input.id))
      .returning()
    if (!updated) {
      throw new NotFoundException(`Integration API key ${input.id} not found`)
    }

    await this.insertAudit(
      actorUserId,
      "admin_integration_api_key_updated",
      "integration_api_keys",
      updated.id,
      {
        name: updated.name,
        scopes: updated.scopes,
        redirectUris: updated.redirectUris,
        webhookUrl: updated.webhookUrl,
        documentReturnUrl: updated.documentReturnUrl,
        documentReturnApiKeyChanged: input.documentReturnApiKey !== undefined,
      }
    )
    return this.toIntegrationApiKey(updated)
  }

  async rotateIntegrationWebhookSecret(
    id: string,
    actorUserId: string
  ): Promise<AdminRotateIntegrationWebhookSecretResult> {
    const [existing] = await db
      .select()
      .from(integrationApiKeys)
      .where(eq(integrationApiKeys.id, id))
      .limit(1)
    if (!existing) {
      throw new NotFoundException(`Integration API key ${id} not found`)
    }
    if (existing.revokedAt) {
      throw new BadRequestException("Cannot rotate the webhook secret of a revoked API key")
    }
    if (!existing.webhookUrl) {
      throw new BadRequestException("Set a webhook URL before generating a signing secret")
    }

    const webhookSecret = generatePartnerWebhookSecret()
    await db
      .update(integrationApiKeys)
      .set({
        webhookSecretEncrypted: encryptEnvelopeString(webhookSecret, env.DATA_ENCRYPTION_KEY),
        updatedAt: new Date(),
      })
      .where(eq(integrationApiKeys.id, id))

    await this.insertAudit(
      actorUserId,
      "admin_integration_webhook_secret_rotated",
      "integration_api_keys",
      id,
      { name: existing.name }
    )
    return { id, webhookSecret }
  }

  async revealIntegrationApiKey(
    id: string,
    actorUserId: string
  ): Promise<AdminRevealIntegrationApiKeyResult> {
    const [row] = await db
      .select()
      .from(integrationApiKeys)
      .where(eq(integrationApiKeys.id, id))
      .limit(1)
    if (!row) {
      throw new NotFoundException(`Integration API key ${id} not found`)
    }
    if (row.revokedAt) {
      throw new BadRequestException("Cannot reveal a revoked API key")
    }
    if (!row.keyEncrypted?.trim()) {
      throw new BadRequestException(
        "This key was created before reveal support. Revoke it and create a new key."
      )
    }

    const apiKey = decryptEnvelopeString(row.keyEncrypted, env.DATA_ENCRYPTION_KEY)
    await this.insertAudit(
      actorUserId,
      "admin_integration_api_key_revealed",
      "integration_api_keys",
      id,
      { name: row.name, keyPrefix: row.keyPrefix }
    )

    return {
      id: row.id,
      name: row.name,
      apiKey,
    }
  }

  async revokeIntegrationApiKey(id: string, actorUserId: string): Promise<AdminIntegrationApiKey> {
    const [existing] = await db
      .select()
      .from(integrationApiKeys)
      .where(eq(integrationApiKeys.id, id))
      .limit(1)
    if (!existing) {
      throw new NotFoundException(`Integration API key ${id} not found`)
    }
    if (existing.revokedAt) {
      return this.toIntegrationApiKey(existing)
    }

    const now = new Date()
    const [updated] = await db
      .update(integrationApiKeys)
      .set({ revokedAt: now, updatedAt: now })
      .where(eq(integrationApiKeys.id, id))
      .returning()

    if (!updated) {
      throw new NotFoundException(`Integration API key ${id} not found`)
    }

    const activeLinks = and(
      eq(integrationUserLinks.apiKeyId, id),
      isNull(integrationUserLinks.revokedAt)
    )
    const linkedSessionIds = (
      await db
        .select({ sessionId: integrationUserLinks.sessionId })
        .from(integrationUserLinks)
        .where(activeLinks)
    )
      .map(link => link.sessionId)
      .filter((sessionId): sessionId is string => Boolean(sessionId))
    await db
      .update(integrationUserLinks)
      .set({ revokedAt: now, sessionId: null, updatedAt: now })
      .where(activeLinks)
    if (linkedSessionIds.length > 0) {
      await db.delete(sessions).where(inArray(sessions.id, linkedSessionIds))
    }

    await this.insertAudit(
      actorUserId,
      "admin_integration_api_key_revoked",
      "integration_api_keys",
      id,
      { name: updated.name, keyPrefix: updated.keyPrefix }
    )

    return this.toIntegrationApiKey(updated)
  }

  private toIntegrationApiKey(row: typeof integrationApiKeys.$inferSelect): AdminIntegrationApiKey {
    return {
      id: row.id,
      name: row.name,
      keyPrefix: row.keyPrefix,
      scopes: row.scopes as AdminIntegrationApiKey["scopes"],
      redirectUris: row.redirectUris ?? [],
      webhookUrl: row.webhookUrl,
      hasWebhookSecret: Boolean(row.webhookSecretEncrypted?.trim()),
      documentReturnUrl: row.documentReturnUrl,
      hasDocumentReturnApiKey: Boolean(row.documentReturnApiKeyEncrypted?.trim()),
      hasRevealableKey: Boolean(row.keyEncrypted?.trim()),
      createdByUserId: row.createdByUserId,
      lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}
