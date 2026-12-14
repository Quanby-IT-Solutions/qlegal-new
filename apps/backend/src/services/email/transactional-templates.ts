import { DEFAULT_BRAND_ID, emailPalette, type Brand, type EmailPalette } from "@/common/brand/brand"
import { currentBrand } from "@/common/brand/brand-context"
import { privacyPolicyUrl, publicAppUrl, termsUrl } from "@/config/env.config"
import { isNotarialRecordEmailTemplate } from "@/modules/v1/notarial-record-requests/lib/notarial-record-step-emails"

import {
	renderCtcLetterEmail,
	renderCtcReleaseNoticeEmail,
	renderCtcStepEmail,
} from "./ctc-notice-templates"
import type { TransactionalEmailTemplate } from "./email-adapter"
import { renderNotarialRecordEmail } from "./notarial-record-notice-templates"

export type RenderedEmail = { subject: string; text: string; html?: string }

type Vars = Record<string, string>

/**
 * The colours this mail is drawn in (`SET-3`).
 *
 * Every renderer resolves its own from the brand it is rendering for; this is the shape
 * they all read. The palette used to be a module constant — one brand's purple and pink,
 * on every email both front doors send.
 */
type Palette = EmailPalette

function escapeHtml(input: string): string {
	return input
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;")
}

function otpEmailCopy(template: "email_verification_otp" | "login_mfa_otp", brand: Brand) {
	// The short name, not the lockup: these read inside sentences, where "Notario.PH by
	// Qlegal account" would be said three times in one paragraph.
	const label = brand.shortName
	if (template === "login_mfa_otp") {
		return {
			title: "Verify Your Login",
			tagline: `Secure sign-in to your ${label} account`,
			subject: `Your ${label} login code`,
			intro: `We received a request to sign in to your ${label} account. To continue, enter the 6-digit verification code below. For your security, this code is required to complete your sign-in.`,
			security: `This code is confidential. ${label} will never ask you to share it. If you didn't request this code, you can safely ignore this email.`,
			securityHtml: `This code is confidential. ${label} will never ask you to share it over the phone, email, or chat. If you didn't request this code, you can safely ignore this email.`,
		}
	}
	return {
		title: "Verify Your Email",
		tagline: `Thank you for registering with ${label}`,
		subject: `Verify your email — ${label}`,
		intro: `Welcome to ${brand.name}! To complete your registration and secure your account, please verify your email address using the 6-digit code below.`,
		security: `This code is confidential. ${label} will never ask you to share it. If you didn't request this code, you can safely ignore this email.`,
		securityHtml: `This code is confidential. ${label} will never ask you to share it over the phone, email, or chat. If you didn't request this code, you can safely ignore this email.`,
	}
}

/**
 * The brand an email is being rendered for (`SET-3`).
 *
 * **Explicit vars first, then the request.** A caller that knows whose mail this is — the
 * welcome, which has already resolved the recipient's brand — passes it; everything else is
 * rendered inside the request that triggered it, where the async store already holds the
 * door the user came through. Neither is available for a queued send, and then it falls
 * back to the brand the product shipped as.
 *
 * This is why no sender had to change to get the right wordmark: every template that draws
 * one reads it from here.
 */
function brandForRender(vars: Vars): Brand {
	const live = currentBrand()
	const explicit = {
		name: String(vars.brandName ?? "").trim(),
		shortName: String(vars.brandShortName ?? "").trim(),
		operator: String(vars.brandOperator ?? "").trim(),
		appUrl: String(vars.appUrl ?? "").trim(),
		emailLogoPath: String(vars.logoPath ?? "").trim(),
	}
	// **The deployment's env describes the deployment's own brand.** `PUBLIC_APP_URL` is one
	// value and this process serves both front doors: right for the default brand — and what
	// keeps local mail pointing at localhost — silently wrong for the white label, which
	// carries its own. That is also what serves its logo from the origin its sender domain
	// matches, which Gmail weighs.
	const appUrl = explicit.appUrl || (live.id === DEFAULT_BRAND_ID ? publicAppUrl() : live.appUrl)
	return {
		...live,
		appUrl,
		...(explicit.name ? { name: explicit.name, shortName: explicit.name } : {}),
		// The lockup introduces the brand; mid-sentence it is the short name, so a caller that
		// knows both says both. Without this the welcome reads "Notario.PH by Qlegal" five times.
		...(explicit.shortName ? { shortName: explicit.shortName } : {}),
		...(explicit.operator ? { operator: explicit.operator } : {}),
		...(explicit.emailLogoPath ? { emailLogoPath: explicit.emailLogoPath } : {}),
	}
}

/** The origin a brand's mail points at: its links and its wordmark. */
function brandOrigin(brand: Brand): string {
	return (brand.appUrl || publicAppUrl()).replace(/\/$/, "")
}

function brandLogoUrl(brand: Brand): string {
	return `${brandOrigin(brand)}${brand.emailLogoPath}`
}

function firstName(raw: string): string {
	const trimmed = raw.trim()
	if (!trimmed) return "there"
	return trimmed.split(/\s+/)[0] ?? "there"
}

function renderOtpEmail(
	template: "email_verification_otp" | "login_mfa_otp",
	vars: Vars
): RenderedEmail {
	const otp = String(vars.otp ?? "").trim()
	const expiresMinutes = String(vars.expiresMinutes ?? "5").trim()
	// Continuous digits only — a mid-code space breaks copy/paste in email clients.
	const safeOtp = otp.replace(/\D+/g, "")
	const brand = brandForRender(vars)
	const palette = emailPalette(brand)
	const copy = otpEmailCopy(template, brand)
	const name = firstName(String(vars.name ?? ""))
	const logoUrl = brandLogoUrl(brand)
	const year = new Date().getFullYear()

	const text = [
		copy.title,
		copy.tagline,
		"",
		`Hello ${name},`,
		"",
		copy.intro,
		"",
		`Your verification code: ${safeOtp}`,
		`This code expires in ${expiresMinutes} minutes.`,
		"",
		"Security Notice:",
		copy.security,
		"",
		`© ${year} ${brand.operator}. All rights reserved.`,
	].join("\n")

	// Table-based layout + inline styles for broad email client compatibility.
	const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>${escapeHtml(copy.subject)}</title>
  </head>
  <body style="margin:0; padding:0; background:${palette.bg}; color:${palette.text}; font-family: ui-sans-serif, -apple-system, Segoe UI, Roboto, Arial, sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${palette.bg}; margin:0; padding:0;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="width:560px; max-width:560px;">
            <tr>
              <td style="background:${palette.card}; border:1px solid ${palette.border}; border-radius:18px; overflow:hidden; box-shadow:0 8px 24px rgba(20,12,32,0.06);">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                  <tr>
                    <td style="height:5px; background: linear-gradient(90deg, ${palette.primary} 0%, ${palette.accent} 33%, ${palette.secondary} 66%, ${palette.hot} 100%);">&nbsp;</td>
                  </tr>

                  <tr>
                    <td align="center" style="padding:30px 32px 6px 32px;">
                      <img src="${escapeHtml(logoUrl)}" width="200" alt="${escapeHtml(brand.name)}" style="display:block; border:0; outline:none; text-decoration:none; max-width:200px; height:auto;">
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:14px 32px 0 32px;">
                      <div style="font-size:22px; line-height:1.3; font-weight:700; color:${palette.text}; letter-spacing:-0.01em;">
                        ${escapeHtml(copy.title)}
                      </div>
                      <div style="margin-top:6px; font-size:13px; line-height:1.6; color:${palette.muted};">
                        ${escapeHtml(copy.tagline)}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:24px 32px 0 32px;">
                      <div style="font-size:15px; line-height:1.6; color:${palette.text}; font-weight:600;">
                        Hello ${escapeHtml(name)},
                      </div>
                      <div style="margin-top:10px; font-size:14px; line-height:1.7; color:${palette.muted};">
                        ${escapeHtml(copy.intro)}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:22px 32px 4px 32px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${palette.surface}; border:1px solid ${palette.border}; border-radius:14px;">
                        <tr>
                          <td align="center" style="padding:22px 16px 10px 16px;">
                            <div style="font-size:11px; letter-spacing:0.14em; text-transform:uppercase; color:${palette.muted}; font-weight:700;">
                              Your verification code
                            </div>
                            <div style="margin-top:12px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace; font-size:34px; line-height:1.1; font-weight:800; color:${palette.text}; letter-spacing:0.2em;">
                              ${escapeHtml(safeOtp)}
                            </div>
                          </td>
                        </tr>
                        <tr>
                          <td align="center" style="padding:0 16px 18px 16px;">
                            <div style="font-size:12px; line-height:1.6; color:${palette.muted};">
                              This code expires in <span style="color:${palette.hot}; font-weight:700;">${escapeHtml(expiresMinutes)} minutes</span>.
                            </div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:14px 32px 0 32px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid ${palette.border}; border-radius:12px; background: rgba(255,94,126,0.06);">
                        <tr>
                          <td style="padding:14px 16px;">
                            <div style="font-size:13px; font-weight:700; color:${palette.text};">
                              🔒 Security Notice
                            </div>
                            <div style="margin-top:6px; font-size:12px; line-height:1.6; color:${palette.muted};">
                              ${escapeHtml(copy.securityHtml)}
                            </div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:22px 32px 0 32px;">
                      <div style="height:1px; background:${palette.border}; line-height:1px; font-size:0;">&nbsp;</div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:24px 32px 28px 32px;">
                      <div style="height:1px; background:${palette.border}; line-height:1px; font-size:0;">&nbsp;</div>
                      <div style="margin-top:16px; text-align:center; font-size:12px; line-height:1.7; color:${palette.muted};">
                        © ${year} ${escapeHtml(brandForRender(vars).operator)}. All rights reserved.<br>
                        <a href="${escapeHtml(privacyPolicyUrl())}" style="color:${palette.muted}; text-decoration:underline;">Privacy Policy</a>
                        &nbsp;&nbsp;|&nbsp;&nbsp;
                        <a href="${escapeHtml(termsUrl())}" style="color:${palette.muted}; text-decoration:underline;">Terms of Use</a>
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

	return { subject: copy.subject, text, html }
}

function renderWelcomeEmail(vars: Vars): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	// **The door this user came through, not the one the process was started with**
	// (`SET-3`). One backend serves both brands, so `publicAppUrl()` and the QLegal wordmark
	// were sending NotarioPH users mail that named the wrong product and linked to the wrong
	// site. The caller passes what it knows; the old values remain the fallback.
	const brand = brandForRender(vars)
	const palette = emailPalette(brand)
	const brandName = brand.name
	const brandOperator = brand.operator
	const appUrl = brandOrigin(brand)
	const logoUrl = brandLogoUrl(brand)
	const year = new Date().getFullYear()
	const subject = `Welcome to ${brandName}`
	const title = `Welcome to ${brandName}`
	const tagline = "Thank you for signing up"
	const intro = `Thanks for joining ${brand.shortName}. Your account is ready — you can sign in anytime to book notarization sessions, manage documents, and more.`
	const enpCertificationNotice = "Official Certification for ENPs will commence on August 10, 2026."

	const text = [
		title,
		tagline,
		"",
		`Hello ${name},`,
		"",
		intro,
		"",
		enpCertificationNotice,
		"",
		`Get started: ${appUrl}`,
		"",
		`© ${year} ${brandOperator}. All rights reserved.`,
	].join("\n")

	const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0; padding:0; background:${palette.bg}; color:${palette.text}; font-family: ui-sans-serif, -apple-system, Segoe UI, Roboto, Arial, sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${palette.bg}; margin:0; padding:0;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="width:560px; max-width:560px;">
            <tr>
              <td style="background:${palette.card}; border:1px solid ${palette.border}; border-radius:18px; overflow:hidden; box-shadow:0 8px 24px rgba(20,12,32,0.06);">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                  <tr>
                    <td style="height:5px; background: linear-gradient(90deg, ${palette.primary} 0%, ${palette.accent} 33%, ${palette.secondary} 66%, ${palette.hot} 100%);">&nbsp;</td>
                  </tr>

                  <tr>
                    <td align="center" style="padding:30px 32px 6px 32px;">
                      <img src="${escapeHtml(logoUrl)}" width="200" alt="${escapeHtml(brandName)}" style="display:block; border:0; outline:none; text-decoration:none; max-width:200px; height:auto;">
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:14px 32px 0 32px;">
                      <div style="font-size:22px; line-height:1.3; font-weight:700; color:${palette.text}; letter-spacing:-0.01em;">
                        ${escapeHtml(title)}
                      </div>
                      <div style="margin-top:6px; font-size:13px; line-height:1.6; color:${palette.muted};">
                        ${escapeHtml(tagline)}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:24px 32px 0 32px;">
                      <div style="font-size:15px; line-height:1.6; color:${palette.text}; font-weight:600;">
                        Hello ${escapeHtml(name)},
                      </div>
                      <div style="margin-top:10px; font-size:14px; line-height:1.7; color:${palette.muted};">
                        ${escapeHtml(intro)}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:18px 32px 0 32px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid ${palette.primary}; border-radius:12px; background:rgba(139,48,236,0.08);">
                        <tr>
                          <td style="padding:14px 16px;">
                            <div style="font-size:13px; font-weight:700; color:${palette.primary};">
                              Important update for ENPs
                            </div>
                            <div style="margin-top:6px; font-size:14px; line-height:1.6; color:${palette.text}; font-weight:600;">
                              Official Certification for ENPs will commence on <span style="color:${palette.primary}; font-weight:700;">August 10, 2026</span>.
                            </div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <tr>
                    <td align="center" style="padding:28px 32px 4px 32px;">
                      <a href="${escapeHtml(appUrl)}" style="display:inline-block; background:${palette.primary}; color:#ffffff; font-size:14px; font-weight:700; text-decoration:none; padding:14px 28px; border-radius:12px;">
                        Open ${escapeHtml(brandName)}
                      </a>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:22px 32px 0 32px;">
                      <div style="height:1px; background:${palette.border}; line-height:1px; font-size:0;">&nbsp;</div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:24px 32px 28px 32px;">
                      <div style="height:1px; background:${palette.border}; line-height:1px; font-size:0;">&nbsp;</div>
                      <div style="margin-top:16px; text-align:center; font-size:12px; line-height:1.7; color:${palette.muted};">
                        © ${year} ${escapeHtml(brandOperator)}. All rights reserved.<br>
                        <a href="${escapeHtml(privacyPolicyUrl())}" style="color:${palette.muted}; text-decoration:underline;">Privacy Policy</a>
                        &nbsp;&nbsp;|&nbsp;&nbsp;
                        <a href="${escapeHtml(termsUrl())}" style="color:${palette.muted}; text-decoration:underline;">Terms of Use</a>
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

	return { subject, text, html }
}

function renderSubOrgAdminInviteEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const palette = emailPalette(brandForRender(vars))
	const name = vars.name?.trim() || "there"
	const orgName = vars.orgName?.trim() || "your sub-organization"
	const registerUrl =
		vars.registerUrl?.trim() ||
		`${publicAppUrl()}/register?email=${encodeURIComponent(vars.email?.trim() || "")}`
	const inviteUrl = vars.inviteUrl?.trim() || registerUrl
	const subject = subjectFallback ?? `Your ${brandForRender(vars).shortName} firm admin invite`
	const text = [
		`Hello ${name},`,
		"",
		`You have been invited to administer ${orgName} on ${brandForRender(vars).shortName}.`,
		"Create your admin account with this link:",
		inviteUrl,
		"",
		"Use the invited email address. This invite expires in 7 days.",
	].join("\n")
	const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:${palette.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${palette.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${palette.bg};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:${palette.card};border:1px solid ${palette.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 8px 32px;">
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${palette.primary};">${escapeHtml(brandForRender(vars).name)}</div>
                <h1 style="margin:12px 0 0 0;font-size:22px;line-height:1.3;">Create your admin account</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 0 32px;font-size:15px;line-height:1.6;color:${palette.muted};">
                Hello ${escapeHtml(name)}, you have been invited to administer
                <strong style="color:${palette.text};">${escapeHtml(orgName)}</strong>.
                Open the link below to create your admin account with this email. This invite expires in 7 days.
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 32px;">
                <a href="${escapeHtml(inviteUrl)}" style="display:inline-block;background:${palette.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">
                  Create account
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
	return { subject, text, html }
}

function renderSecretaryInviteEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const palette = emailPalette(brandForRender(vars))
	const name = vars.name?.trim() || "there"
	const orgName = vars.orgName?.trim() || "your sub-organization"
	const roleLabel = vars.roleLabel?.trim() || "Secretary"
	const registerUrl =
		vars.registerUrl?.trim() ||
		`${publicAppUrl()}/register?email=${encodeURIComponent(vars.email?.trim() || "")}`
	const subject =
		subjectFallback ?? `Create your ${brandForRender(vars).shortName} secretary account`
	const text = [
		`Hello ${name},`,
		"",
		`You have been invited as ${roleLabel} for ${orgName} on ${brandForRender(vars).shortName}.`,
		"Create your account with this email, or continue with Google using the same address:",
		registerUrl,
		"",
		"This invite expires in 7 days. After you sign up, you will land in the secretary console.",
	].join("\n")
	const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:${palette.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${palette.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${palette.bg};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:${palette.card};border:1px solid ${palette.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 8px 32px;">
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${palette.primary};">${escapeHtml(brandForRender(vars).name)}</div>
                <h1 style="margin:12px 0 0 0;font-size:22px;line-height:1.3;">Create your secretary account</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 0 32px;font-size:15px;line-height:1.6;color:${palette.muted};">
                Hello ${escapeHtml(name)}, you have been invited as
                <strong style="color:${palette.text};">${escapeHtml(roleLabel)}</strong> for
                <strong style="color:${palette.text};">${escapeHtml(orgName)}</strong>.
                Sign up with this email, or continue with Google using the same address. This invite expires in 7 days.
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 32px;">
                <a href="${escapeHtml(registerUrl)}" style="display:inline-block;background:${palette.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">
                  Create account
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
	return { subject, text, html }
}

function renderFirmClientInviteEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const orgName = vars.orgName?.trim() || "your law firm"
	const inviteUrl = vars.inviteUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? `Join your law firm on ${brandForRender(vars).shortName}`
	const text = [
		`Hello ${name},`,
		"",
		`You have been invited to join ${orgName} on ${brandForRender(vars).shortName}.`,
		"Accept the invite using this link (expires in 7 days):",
		inviteUrl,
		"",
		"After you join, sign in to book notarization with the firm's notaries.",
		"Already have an account? Sign in with this email address to accept. Nobody is added until you accept.",
	].join("\n")
	return { subject, text }
}

function renderFirmClientRemovedEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const orgName = vars.orgName?.trim() || "your enterprise"
	const subject =
		subjectFallback ?? `You were removed from an enterprise on ${brandForRender(vars).shortName}`
	const text = [
		`Hello ${name},`,
		"",
		`You are no longer a client of ${orgName}. Your account now uses your personal workspace.`,
		"In-progress bookings can still finish. You will no longer see this enterprise's notaries for new requests.",
	].join("\n")
	return { subject, text }
}

function renderEnterpriseLinkInviteEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const parentName = vars.parentName?.trim() || "An enterprise"
	const inviteUrl = vars.inviteUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? `Link your enterprise on ${brandForRender(vars).shortName}`
	const text = [
		"Hello,",
		"",
		`${parentName} invited your enterprise to join it as a department on ${brandForRender(vars).shortName}.`,
		`If you accept, ${parentName}'s clients will be able to book your notaries and ${parentName}'s admin will be able to manage your enterprise.`,
		"Sign in with this email address, then review the invite (expires in 7 days):",
		inviteUrl,
		"",
		"Nothing changes unless you accept.",
	].join("\n")
	return { subject, text }
}

function renderEnterpriseEnpTransferConsentEmail(
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const orgName = vars.orgName?.trim() || "An enterprise"
	const currentName = vars.currentName?.trim()
	const inviteUrl = vars.inviteUrl?.trim() || publicAppUrl()
	const subject =
		subjectFallback ?? `An enterprise invited you to join on ${brandForRender(vars).shortName}`
	const text = [
		`Hello ${name},`,
		"",
		`${orgName} invited you to join as a notary.`,
		...(currentName
			? [
					`You're currently in ${currentName}. Joining ${orgName} will move you out of ${currentName}. Your open jobs there can still finish.`,
				]
			: []),
		"Sign in and review the invite:",
		inviteUrl,
		"",
		"Nothing changes unless you accept.",
	].join("\n")
	return { subject, text }
}

function renderEnterpriseEnpMovedEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const enpName = vars.enpName?.trim() || "A notary"
	const targetName = vars.targetName?.trim() || "another enterprise"
	const orgName = vars.orgName?.trim() || "your enterprise"
	const subject = subjectFallback ?? "A notary moved to another enterprise"
	const text = [
		"Hello,",
		"",
		`${enpName} has moved from ${orgName} to ${targetName}.`,
		"Their open jobs with your clients can still finish.",
	].join("\n")
	return { subject, text }
}

function renderEnpApprovedClientUploadEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const enpName = vars.enpName?.trim() || "A notary"
	const title = vars.title?.trim() || "your upload"
	const roleLabel = vars.roleLabel?.trim() || "notary"
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? "A notary approved your upload"
	const text = [
		`Hello ${name},`,
		"",
		`${enpName} approved "${title}".`,
		`That approval is final. Your ${roleLabel} will send a quote next:`,
		reviewUrl,
	].join("\n")
	return { subject, text }
}

function renderClientEnpDecisionEmail(
	template: "client_accepted_assigned_enp" | "client_denied_assigned_enp",
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const clientName = vars.clientName?.trim() || "The client"
	const title = vars.title?.trim() || "their upload"
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const accepted = template === "client_accepted_assigned_enp"
	const reason = vars.reason?.trim()
	const subject =
		subjectFallback ??
		(accepted ? "Send a quote for an approved upload" : "The client chose a different notary")
	const text = accepted
		? [
				`Hello ${name},`,
				"",
				`Your approval of "${title}" for ${clientName} is final.`,
				"You can send the quote now:",
				reviewUrl,
			].join("\n")
		: [
				`Hello ${name},`,
				"",
				`${clientName} denied you for "${title}". The upload is back in the open pool.`,
				"You can approve it again in 30 minutes.",
				reason ? `Their note: ${reason}` : "",
				reviewUrl,
			]
				.filter(line => line !== "")
				.join("\n")
	return { subject, text }
}

function renderEnpDocumentReadyToPayEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const enpName = vars.enpName?.trim() || "Your notary"
	const title = vars.title?.trim() || "your document"
	const total = vars.totalPhp?.trim()
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? "Your notary prepared a document for notarization"
	const text = [
		`Hello ${name},`,
		"",
		`${enpName} uploaded "${title}" for notarization and sent you a quote${total ? ` of ₱${total}` : ""}.`,
		"Review the document and pay the quote to confirm your session:",
		reviewUrl,
	].join("\n")
	return { subject, text }
}

function renderUploadNeedsQuoteEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const enpName = vars.enpName?.trim() || "your notary"
	const title = vars.title?.trim() || "your upload"
	const roleLabel = vars.roleLabel?.trim() || "notary"
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? "Your upload is waiting for a quote"
	const text = [
		`Hello ${name},`,
		"",
		`We received "${title}". ${enpName} has been notified to send a quote.`,
		`You will get another email when the ${roleLabel} sends pricing:`,
		reviewUrl,
	].join("\n")
	return { subject, text }
}

function renderUploadNotAcceptedEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const enpName = vars.enpName?.trim() || "A notary"
	const title = vars.title?.trim() || "your upload"
	const roleLabel = vars.roleLabel?.trim() || "notary"
	const reason = vars.reason?.trim()
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? "A notary did not accept your upload"
	const text = [
		`Hello ${name},`,
		"",
		`${enpName} did not accept "${title}".`,
		reason ? `Reason: ${reason}` : "",
		`Your upload is still open and will be offered to another ${roleLabel}.`,
		reviewUrl,
	]
		.filter(line => line !== "")
		.join("\n")
	return { subject, text }
}

function renderOpenPoolUploadCompletenessReminderEmail(
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const title = vars.title?.trim() || "your document"
	const hoursLeft = vars.hoursLeft?.trim() || "12"
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? "Please review your uploaded document"
	const text = [
		`Hello ${name},`,
		"",
		`This is a follow-up about "${title}", which is still waiting for a notary in Available Documents.`,
		"Kindly update your information in the file. Make sure that all necessary information in this document for notarization is in place so that an ENP will be able to view your completed document properly.",
		`If anything is missing or outdated, re-upload or replace the file now. Unclaimed uploads leave the Available Documents list after 24 hours (about ${hoursLeft} hours remaining).`,
		"Review or update your upload:",
		reviewUrl,
	].join("\n")
	return { subject, text }
}

function renderOpenPoolUploadExpiredEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const title = vars.title?.trim() || "your document"
	const uploadUrl = vars.uploadUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? "Your upload expired — please upload again"
	const text = [
		`Hello ${name},`,
		"",
		`Your upload "${title}" was removed from Available Documents because it was not claimed by a notary within 24 hours.`,
		"Please upload a new document (or an updated version) so an ENP can review a complete file for notarization.",
		"Upload a new document:",
		uploadUrl,
	].join("\n")
	return { subject, text }
}

function renderUploadNeedsQuoteEnpEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const clientName = vars.clientName?.trim() || "A client"
	const title = vars.title?.trim() || "an upload"
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const viaQrInvite = vars.viaQrInvite === "yes"
	const subject = viaQrInvite
		? "A client booked you via your QR code"
		: (subjectFallback ?? "An upload needs a quote from you")
	const text = viaQrInvite
		? [
				`Hello ${name},`,
				"",
				`${clientName} booked you directly using your QR code and submitted "${title}".`,
				"Open the upload to review the documents and send your quote:",
				reviewUrl,
			].join("\n")
		: [
				`Hello ${name},`,
				"",
				`${clientName} submitted "${title}" and it is waiting for your quote.`,
				"Open the upload to review the documents and send pricing:",
				reviewUrl,
			].join("\n")
	return { subject, text }
}

function renderFailedClientUploadAttemptEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const clientName = vars.clientName?.trim() || "A client"
	const clientEmail = vars.clientEmail?.trim()
	const title = vars.title?.trim() || "an upload"
	const reason = vars.reason?.trim() || "The upload could not be completed."
	const proposedSlot = vars.proposedSlot?.trim()
	const viaQrInvite = vars.viaQrInvite === "yes"
	const subject = subjectFallback ?? "A client tried to upload but it did not go through"
	const source = viaQrInvite ? "using your QR code" : "from your directory / profile"
	const text = [
		`Hello ${name},`,
		"",
		`${clientName}${clientEmail ? ` (${clientEmail})` : ""} tried to submit "${title}" ${source}, but it did not go through.`,
		`Reason: ${reason}`,
		proposedSlot ? `Requested schedule: ${proposedSlot}` : null,
		"",
		"You can follow up with the client, or upload documents for them from your account.",
	]
		.filter((line): line is string => line !== null)
		.join("\n")
	return { subject, text }
}

function renderQuotePaymentDeadlineEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const replaced = vars.replaced === "yes"
	const name = vars.name?.trim() || "there"
	const enpName = vars.enpName?.trim() || "Your notary"
	const title = vars.title?.trim() || "your quote"
	const windowLabel = vars.windowLabel?.trim() || "the time they chose"
	const deadlineAt = vars.deadlineAt?.trim()
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const subject = replaced
		? "Your notary updated the payment deadline"
		: (subjectFallback ?? "Your notary sent a payment notice")
	const lead = replaced
		? `${enpName} replaced the payment window for "${title}". You have ${windowLabel} from now.`
		: `${enpName} sent a payment notice for "${title}". You have ${windowLabel} to pay.`
	const text = [
		`Hello ${name},`,
		"",
		lead,
		deadlineAt
			? `Pay by ${deadlineAt}. The quote can be cancelled if it is still unpaid when that time passes.`
			: "The quote can be cancelled if it is still unpaid when the deadline passes.",
		"Review and pay:",
		reviewUrl,
	].join("\n")
	return { subject, text }
}

function renderQuoteSentEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const enpName = vars.enpName?.trim() || "Your notary"
	const title = vars.title?.trim() || "your upload"
	const total = vars.totalPhp?.trim()
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? "Your notary sent a quote"
	const text = [
		`Hello ${name},`,
		"",
		`${enpName} sent a quote for "${title}"${total ? ` of ₱${total}` : ""}.`,
		"Review the quote and continue when you are ready:",
		reviewUrl,
	].join("\n")
	return { subject, text }
}

function renderQuoteSentEnpEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const clientName = vars.clientName?.trim() || "the client"
	const title = vars.title?.trim() || "their upload"
	const total = vars.totalPhp?.trim()
	const reviewUrl = vars.reviewUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? "Your quote was sent to the client"
	const text = [
		`Hello ${name},`,
		"",
		`Your quote for "${title}"${total ? ` (₱${total})` : ""} was sent to ${clientName}.`,
		"You will be notified when they accept or pay:",
		reviewUrl,
	].join("\n")
	return { subject, text }
}

function renderSubOrgTokenAllocationApprovedEmail(
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const orgName = vars.orgName?.trim() || "your sub-organization"
	const requestedTokens = vars.requestedTokens?.trim() || "0"
	const inventoryUrl = vars.inventoryUrl?.trim() || `${publicAppUrl()}/admin/tokens`
	const subject = subjectFallback ?? "Tokens were added to your sub-organization inventory"
	const text = [
		`Hello ${name},`,
		"",
		`${requestedTokens} tokens were credited to ${orgName} after your bank transfer was confirmed.`,
		"They have been added to your organization inventory.",
		inventoryUrl,
	].join("\n")
	return { subject, text }
}

function renderEnpTokenGrantDecisionEmail(
	template: "enp_token_grant_approved" | "enp_token_grant_rejected",
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = vars.name?.trim() || "there"
	const tokens = vars.tokens?.trim() || "0"
	const approved = template === "enp_token_grant_approved"
	const subject =
		subjectFallback ??
		(approved ? "Your token request was approved" : "Your token request was not approved")
	const text = approved
		? [
				`Hello ${name},`,
				"",
				`Your sub-organization admin granted you ${tokens} tokens.`,
				"They are now in your token balance and can be used for sessions.",
			].join("\n")
		: [
				`Hello ${name},`,
				"",
				`Your request for ${tokens} tokens was not approved. Contact your sub-organization admin if you need more information.`,
			].join("\n")
	return { subject, text }
}

type PostpaidStatementTemplate =
	| "postpaid_statement_issued"
	| "postpaid_statement_reminder"
	| "postpaid_statement_overdue"
	| "postpaid_statement_settled"

/** Subjects name the billing month, so the adapters' generic fallback is not used. */
function renderPostpaidStatementEmail(
	template: PostpaidStatementTemplate,
	vars: Vars
): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const period = vars.period?.trim() || "last month"
	const tokens = vars.tokens?.trim() || "0"
	const amountPhp = vars.amountPhp?.trim() || "0"
	const dueDate = vars.dueDate?.trim() || ""
	const usageUrl = vars.usageUrl?.trim() || `${publicAppUrl()}/tokens/usage`
	const breakdown = vars.breakdown?.trim() || ""
	const total = `${tokens} Qredits (PHP ${amountPhp})`

	const copy: Record<PostpaidStatementTemplate, { subject: string; lines: (string | null)[] }> = {
		postpaid_statement_issued: {
			subject: `Your ${currentBrand().name} Qredit statement for ${period}`,
			lines: [
				`Your postpaid Qredit usage for ${period} comes to ${total}.`,
				...(breakdown ? ["", "Breakdown:", breakdown] : []),
				"",
				vars.invoiceReference?.trim()
					? `A Billeroo invoice (reference ${vars.invoiceReference.trim()}) has been sent to this email address. You can also pay by bank transfer from your Profile.`
					: "Pay this statement from your Profile by bank transfer to Quanby.",
				dueDate ? `Please pay by ${dueDate} to keep postpaid billing active.` : null,
			],
		},
		postpaid_statement_reminder: {
			subject: `Reminder: your ${period} Qredit statement is due soon`,
			lines: [
				`Your ${period} statement of ${total} is still unpaid.`,
				dueDate ? `It is due on ${dueDate}.` : null,
				"If it stays unpaid past the due date, postpaid billing is paused and sessions will need prepaid Qredits.",
			],
		},
		postpaid_statement_overdue: {
			subject: `Your ${period} Qredit statement is overdue`,
			lines: [
				`Your ${period} statement of ${total} is past due.`,
				"Postpaid billing is paused: new spends now need Qredits in your balance.",
				"Paying the statement from your Profile restores postpaid billing.",
			],
		},
		postpaid_statement_settled: {
			subject: `Payment received for your ${period} Qredit statement`,
			lines: [
				`Thanks — we received payment for your ${period} statement of ${total}.`,
				"Postpaid billing remains active on your account.",
			],
		},
	}

	const { subject, lines } = copy[template]
	const text = [
		`Hello ${name},`,
		"",
		...lines.filter((line): line is string => line !== null),
		"",
		`See your Qredit usage: ${usageUrl}`,
	].join("\n")
	return { subject, text }
}

function renderPostpaidLimitWarningEmail(vars: Vars): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const limitTokens = vars.limitTokens?.trim() || "0"
	const outstandingTokens = vars.outstandingTokens?.trim() || "0"
	const remainingTokens = vars.remainingTokens?.trim() || "0"
	const usageUrl = vars.usageUrl?.trim() || `${publicAppUrl()}/tokens/usage`
	const text = [
		`Hello ${name},`,
		"",
		`You owe ${outstandingTokens} postpaid Qredits out of your ${limitTokens}-Qredit limit (${remainingTokens} left).`,
		"Once the limit is reached, new sessions are blocked until your statement is paid or your limit is raised.",
		"Request a reload on Profile or pay your open statement to keep working without interruption.",
		"",
		`See your Qredit usage: ${usageUrl}`,
	].join("\n")
	return { subject: "You're close to your postpaid Qredit limit", text }
}

function renderPostpaidReloadDecidedEmail(vars: Vars): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const tokens = vars.tokens?.trim() || "0"
	const usageUrl = vars.usageUrl?.trim() || `${publicAppUrl()}/tokens/usage`
	if (vars.approved === "true") {
		const limitTokens = vars.limitTokens?.trim() || "0"
		const text = [
			`Hello ${name},`,
			"",
			`Your postpaid reload was approved: ${tokens} Qredits were added to your postpaid limit, which is now ${limitTokens} Qredits.`,
			"Usage is still billed on your monthly statement.",
			"",
			`See your Qredit usage: ${usageUrl}`,
		].join("\n")
		return { subject: "Your postpaid reload was approved", text }
	}
	const reason = vars.reason?.trim()
	const text = [
		`Hello ${name},`,
		"",
		`Your request to reload ${tokens} postpaid Qredits was not approved.`,
		reason ? `Reason: ${reason}` : null,
		"Contact Quanby support if you need more information.",
	]
		.filter((line): line is string => line !== null)
		.join("\n")
	return { subject: "Your postpaid reload request was not approved", text }
}

function renderPostpaidWaiveDecidedEmail(vars: Vars): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const tokens = vars.tokens?.trim() || "0"
	const usageUrl = vars.usageUrl?.trim() || `${publicAppUrl()}/tokens/usage`
	if (vars.approved === "true") {
		const text = [
			`Hello ${name},`,
			"",
			`Your request to waive ${tokens} postpaid Qredits was approved. Those Qredits were removed from your open bill.`,
			"",
			`See your Qredit usage: ${usageUrl}`,
		].join("\n")
		return { subject: "Your Qredit waive request was approved", text }
	}
	const reason = vars.reason?.trim()
	const text = [
		`Hello ${name},`,
		"",
		`Your request to waive ${tokens} postpaid Qredits was not approved.`,
		reason ? `Reason: ${reason}` : null,
		"Contact Quanby support if you need more information.",
	]
		.filter((line): line is string => line !== null)
		.join("\n")
	return { subject: "Your Qredit waive request was not approved", text }
}

function renderPasswordResetEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const resetUrl = vars.resetUrl?.trim() || publicAppUrl()
	const brand = brandForRender(vars)
	const palette = emailPalette(brand)
	const subject = subjectFallback ?? `Reset your ${brand.shortName} password`
	const text = [
		`Reset your ${brand.shortName} password`,
		"",
		`Hello ${name},`,
		"",
		`We received a request to reset the password for your ${brand.shortName} account.`,
		"This works whether you sign in with email or Google.",
		"",
		"Set a new password using this link (expires in 1 hour):",
		resetUrl,
		"",
		"If you did not request this, you can ignore this email. Your password will stay the same.",
	].join("\n")
	const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:${palette.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${palette.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${palette.bg};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:${palette.card};border:1px solid ${palette.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="height:5px; background: linear-gradient(90deg, ${palette.primary} 0%, ${palette.accent} 33%, ${palette.secondary} 66%, ${palette.hot} 100%);">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 32px 8px 32px;">
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${palette.primary};">${escapeHtml(brandForRender(vars).name)}</div>
                <h1 style="margin:12px 0 0 0;font-size:22px;line-height:1.3;">Reset your password</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 0 32px;font-size:15px;line-height:1.6;color:${palette.muted};">
                Hello ${escapeHtml(name)}, we received a request to reset the password for your ${escapeHtml(brand.shortName)} account.
                This works whether you sign in with email or Google. The link expires in 1 hour.
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 32px;">
                <a href="${escapeHtml(resetUrl)}" style="display:inline-block;background:${palette.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">
                  Set a new password
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 28px 32px;font-size:13px;line-height:1.6;color:${palette.muted};">
                If you did not request this, you can ignore this email. Your password will stay the same.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
	return { subject, text, html }
}

function renderTicketStatusUpdatedEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const palette = emailPalette(brandForRender(vars))
	const ticketId = vars.ticketId?.trim() || ""
	const ticketCode = vars.ticketCode?.trim() || "your support ticket"
	const ticketSubject = vars.subject?.trim() || "Support request"
	const category = vars.category?.trim() || "Other"
	const previousStatus = vars.previousStatus?.trim() || "Unknown"
	const newStatus = vars.newStatus?.trim() || "Updated"
	const ticketUrl = `${publicAppUrl().replace(/\/$/, "")}/submit-ticket?ticketId=${encodeURIComponent(ticketId)}`
	const subject = subjectFallback ?? "Your support ticket status was updated"
	const text = [
		"Your support ticket status was updated",
		"",
		`Ticket: ${ticketCode}`,
		`Subject: ${ticketSubject}`,
		`Category: ${category}`,
		`Previous status: ${previousStatus}`,
		`New status: ${newStatus}`,
		"",
		`View ticket: ${ticketUrl}`,
	].join("\n")
	const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:${palette.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${palette.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${palette.bg};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:${palette.card};border:1px solid ${palette.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="height:5px;background:linear-gradient(90deg,${palette.primary} 0%,${palette.accent} 33%,${palette.secondary} 66%,${palette.hot} 100%);">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 32px 8px 32px;">
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${palette.primary};">${escapeHtml(brandForRender(vars).name)}</div>
                <h1 style="margin:12px 0 0;font-size:22px;line-height:1.3;">Your support ticket status was updated</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 0;font-size:14px;line-height:1.7;color:${palette.muted};">
                <div><strong style="color:${palette.text};">Ticket:</strong> ${escapeHtml(ticketCode)}</div>
                <div><strong style="color:${palette.text};">Subject:</strong> ${escapeHtml(ticketSubject)}</div>
                <div><strong style="color:${palette.text};">Category:</strong> ${escapeHtml(category)}</div>
                <div><strong style="color:${palette.text};">Previous status:</strong> ${escapeHtml(previousStatus)}</div>
                <div><strong style="color:${palette.text};">New status:</strong> ${escapeHtml(newStatus)}</div>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 32px;">
                <a href="${escapeHtml(ticketUrl)}" style="display:inline-block;background:${palette.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">View ticket</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

	return { subject, text, html }
}

/**
 * Render an appointment timestamp for humans, in Philippine time.
 *
 * The caller passes an ISO-8601 string. The zone is pinned rather than taken from the host so
 * output is identical in every container and asserted deterministically in tests. Falls back to
 * the raw input if it is not parseable, which beats printing "Invalid Date" to a client.
 */
export function formatAppointmentDateTime(iso: string): string {
	const value = new Date(iso)
	if (Number.isNaN(value.getTime())) return iso
	const formatted = new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		weekday: "long",
		day: "numeric",
		month: "long",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
		hour12: true,
	}).format(value)
	return `${formatted} (PHT)`
}

/**
 * Shared shell for short notice emails: heading, optional intro, labelled detail rows, an
 * optional highlighted reason, and an optional call to action.
 *
 * Every other renderer in this file inlines its own copy of this table markup. New notices use
 * this instead so the lifecycle emails cannot drift apart from one another.
 */
function renderNoticeEmail(args: {
	subject: string
	heading: string
	intro?: string
	rows?: Array<{ label: string; value: string }>
	callout?: { label: string; value: string }
	cta?: { label: string; url: string }
	footerNote?: string
}): RenderedEmail {
	const palette = emailPalette(currentBrand())
	const rows = (args.rows ?? []).filter(r => r.value.trim().length > 0)
	const year = new Date().getFullYear()

	const text = [
		args.heading,
		"",
		...(args.intro ? [args.intro, ""] : []),
		...rows.map(r => `${r.label}: ${r.value}`),
		...(args.callout?.value.trim() ? ["", `${args.callout.label}: ${args.callout.value}`] : []),
		...(args.cta ? ["", `${args.cta.label}: ${args.cta.url}`] : []),
		...(args.footerNote ? ["", args.footerNote] : []),
		"",
		`© ${year} ${escapeHtml(currentBrand().operator)}. All rights reserved.`,
	].join("\n")

	const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(args.subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:${palette.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${palette.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${palette.bg};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:${palette.card};border:1px solid ${palette.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="height:5px;background:linear-gradient(90deg,${palette.primary} 0%,${palette.accent} 33%,${palette.secondary} 66%,${palette.hot} 100%);">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 32px 8px 32px;">
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${palette.primary};">${escapeHtml(currentBrand().name)}</div>
                <h1 style="margin:12px 0 0;font-size:22px;line-height:1.3;">${escapeHtml(args.heading)}</h1>
              </td>
            </tr>
            ${
							args.intro
								? `<tr>
              <td style="padding:14px 32px 0;font-size:14px;line-height:1.7;color:${palette.muted};">${escapeHtml(args.intro)}</td>
            </tr>`
								: ""
						}
            ${
							rows.length > 0
								? `<tr>
              <td style="padding:16px 32px 0;font-size:14px;line-height:1.9;color:${palette.muted};">
                ${rows
									.map(
										r =>
											`<div><strong style="color:${palette.text};">${escapeHtml(r.label)}:</strong> ${escapeHtml(r.value)}</div>`
									)
									.join("\n                ")}
              </td>
            </tr>`
								: ""
						}
            ${
							args.callout?.value.trim()
								? `<tr>
              <td style="padding:18px 32px 0;">
                <div style="background:${palette.surface};border:1px solid ${palette.border};border-radius:12px;padding:14px 16px;font-size:14px;line-height:1.7;color:${palette.muted};">
                  <strong style="color:${palette.text};">${escapeHtml(args.callout.label)}</strong><br>${escapeHtml(args.callout.value)}
                </div>
              </td>
            </tr>`
								: ""
						}
            ${
							args.cta
								? `<tr>
              <td align="center" style="padding:28px 32px 8px;">
                <a href="${escapeHtml(args.cta.url)}" style="display:inline-block;background:${palette.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">${escapeHtml(args.cta.label)}</a>
              </td>
            </tr>`
								: ""
						}
            ${
							args.footerNote
								? `<tr>
              <td style="padding:16px 32px 0;font-size:13px;line-height:1.7;color:${palette.muted};">${escapeHtml(args.footerNote)}</td>
            </tr>`
								: ""
						}
            <tr>
              <td style="padding:24px 32px 28px 32px;">
                <div style="height:1px;background:${palette.border};line-height:1px;font-size:0;">&nbsp;</div>
                <div style="margin-top:16px;text-align:center;font-size:12px;line-height:1.7;color:${palette.muted};">
                  &copy; ${year} ${escapeHtml(currentBrand().operator)}. All rights reserved.<br>
                  <a href="${escapeHtml(privacyPolicyUrl())}" style="color:${palette.muted};text-decoration:underline;">Privacy Policy</a>
                  &nbsp;&nbsp;|&nbsp;&nbsp;
                  <a href="${escapeHtml(termsUrl())}" style="color:${palette.muted};text-decoration:underline;">Terms of Use</a>
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

	return { subject: args.subject, text, html }
}

type AppointmentLifecycleTemplate =
	| "appointment_requested"
	| "appointment_confirmed"
	| "appointment_declined"
	| "appointment_cancelled"
	| "appointment_signing_slot_rescheduled"

const APPOINTMENT_LIFECYCLE_COPY: Record<
	AppointmentLifecycleTemplate,
	{ heading: string; intro: string; calloutLabel?: string; footerNote?: string }
> = {
	appointment_requested: {
		heading: "We received your appointment request",
		intro:
			"Your request has been sent to the notary public. You will get another email as soon as it is confirmed or declined.",
	},
	appointment_confirmed: {
		heading: "Your appointment is confirmed",
		intro: "Your notarization appointment is scheduled. The details are below.",
		footerNote:
			"A calendar file is attached to this email so you can add the appointment to Outlook, Apple Calendar or any other calendar app.",
	},
	appointment_declined: {
		heading: "Your appointment request was declined",
		intro: "The notary public could not take this appointment.",
		calloutLabel: "Reason given",
	},
	appointment_cancelled: {
		heading: "Your appointment was cancelled",
		intro: "This notarization appointment is no longer scheduled.",
		calloutLabel: "Reason given",
	},
	appointment_signing_slot_rescheduled: {
		heading: "Your signing time was changed",
		intro: "The notary public moved your signing window for this appointment.",
	},
}

function appointmentLifecycleCopy(
	template: AppointmentLifecycleTemplate,
	vars: Vars
): (typeof APPOINTMENT_LIFECYCLE_COPY)[AppointmentLifecycleTemplate] {
	const base = APPOINTMENT_LIFECYCLE_COPY[template]
	if (template !== "appointment_cancelled") return base
	if ((vars.appointmentPurpose?.trim() || "notarization") !== "consultation") return base
	return {
		heading: "Your consultation was cancelled",
		intro: "This consultation booking is no longer scheduled.",
		calloutLabel: "Reason given",
	}
}

function renderAppointmentLifecycleEmail(
	template: AppointmentLifecycleTemplate,
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const copy = appointmentLifecycleCopy(template, vars)
	const isConsultation = (vars.appointmentPurpose?.trim() || "notarization") === "consultation"
	const scheduledAt = vars.scheduledAt?.trim() ?? ""
	const rows = [
		{
			label: isConsultation ? "Consultation" : "Appointment",
			value:
				vars.appointmentTitle?.trim() ||
				(isConsultation ? "Consultation booking" : "Notarization appointment"),
		},
		{ label: "Date and time", value: scheduledAt ? formatAppointmentDateTime(scheduledAt) : "" },
		{ label: isConsultation ? "Lawyer" : "Notary public", value: vars.enpName?.trim() || "" },
		{ label: "Location", value: vars.location?.trim() || "" },
	]
	const appointmentUrl = vars.appointmentUrl?.trim()
	const reason = vars.declineReason?.trim() || vars.reason?.trim() || ""

	return renderNoticeEmail({
		// Consultation cancel must not keep the generic notarization subject.
		subject:
			isConsultation && template === "appointment_cancelled"
				? copy.heading
				: (subjectFallback ?? copy.heading),
		heading: copy.heading,
		intro: copy.intro,
		rows,
		...(copy.calloutLabel && reason
			? { callout: { label: copy.calloutLabel, value: reason } }
			: {}),
		...(appointmentUrl
			? {
					cta: {
						label:
							vars.ctaLabel?.trim() || (isConsultation ? "View consultation" : "View appointment"),
						url: appointmentUrl,
					},
				}
			: {}),
		...(copy.footerNote ? { footerNote: copy.footerNote } : {}),
	})
}

function renderDocumentVoidedEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const rows = [
		{ label: "Document", value: vars.documentTitle?.trim() || "Notarized document" },
		{
			label: "Voided on",
			value: vars.voidedAt?.trim() ? formatAppointmentDateTime(vars.voidedAt.trim()) : "",
		},
		{ label: "Requested by", value: vars.requestedBy?.trim() || "" },
	]
	const reason = vars.reason?.trim() || ""
	const documentUrl = vars.documentUrl?.trim()

	return renderNoticeEmail({
		subject: subjectFallback ?? "A notarized document was voided",
		heading: "A notarized document was voided",
		intro:
			"This document has been marked void and is no longer valid for use. Any copy already downloaded should be treated as void.",
		rows,
		...(reason ? { callout: { label: "Reason given", value: reason } } : {}),
		...(documentUrl ? { cta: { label: "View document", url: documentUrl } } : {}),
	})
}

function renderMonthlyNotarialBookSubmittedEmail(
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const bookLabel = vars.bookLabel?.trim() || "your monthly notarial book"
	const entryCountRaw = vars.entryCount?.trim()
	const entryCount = entryCountRaw ? Number.parseInt(entryCountRaw, 10) : NaN
	const entryLabel = Number.isFinite(entryCount)
		? `${entryCount} ${entryCount === 1 ? "entry" : "entries"}`
		: ""
	const registryUrl = vars.registryUrl?.trim() || `${publicAppUrl()}/registry`
	const brand = currentBrand().name
	const subject = subjectFallback ?? `Your monthly notarial book was submitted — ${bookLabel}`

	return renderNoticeEmail({
		subject,
		heading: "Your monthly notarial book was submitted",
		intro: name
			? `Hello ${name}, this confirms that ${brand} recorded your monthly Electronic Notarial Book submission.`
			: `This confirms that ${brand} recorded your monthly Electronic Notarial Book submission.`,
		rows: [
			{ label: "Book", value: bookLabel },
			...(entryLabel ? [{ label: "Entries", value: entryLabel }] : []),
			...(vars.submittedAt?.trim()
				? [
						{
							label: "Submitted on",
							value: formatAppointmentDateTime(vars.submittedAt.trim()),
						},
					]
				: []),
		],
		cta: { label: "Open notarial book", url: registryUrl },
		footerNote:
			"Keep this email for your records. Each monthly book is submitted only once to the Supreme Court.",
	})
}

/**
 * One notice per committed revocation (T-007). The reason is the superadmin's own words, so it is
 * escaped like every value here; the revoker is never named. No attachment.
 */
function renderKycIncompleteOutreachEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const brand = brandForRender(vars)
	const name = firstName(String(vars.name ?? ""))
	const supportUrl =
		vars.supportUrl?.trim() ||
		(brand.id === "notarioph" ? "https://support.notario.ph/" : `mailto:${brand.supportEmail}`)
	const supportEmail = vars.supportEmail?.trim() || brand.supportEmail
	const profileUrl = vars.profileUrl?.trim() || `${brandOrigin(brand)}/profile?focus=kyc`

	return renderNoticeEmail({
		subject: subjectFallback ?? `Help with your identity verification — ${brand.shortName}`,
		heading: "We can help finish your identity verification",
		intro: `Good day ${name}, this is Technical Support from ${brand.name}. We noticed you signed up on our platform, but your identity verification did not complete. If anything blocked you during KYC — camera access, an unclear ID scan, or a stuck review — please reach out and we will help you finish verification.`,
		rows: [
			{ label: "Support Center", value: supportUrl },
			{ label: "Support email", value: supportEmail },
		],
		cta: { label: "Retry identity verification", url: profileUrl },
		footerNote: `You can reply to this email or contact us at ${supportEmail}. Our team is glad to help.`,
	})
}

function renderKycDecisionNoticeEmail(
	template: "kyc_declined" | "kyc_under_review",
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const brand = brandForRender(vars)
	const declined = template === "kyc_declined"
	const body = String(vars.body ?? "").trim()
	const ticketUrl = String(vars.ticketUrl ?? "").trim()
	return renderNoticeEmail({
		subject:
			subjectFallback ??
			(declined
				? `We couldn't verify your identity — ${brand.shortName}`
				: `Your identity verification is under review — ${brand.shortName}`),
		heading: declined
			? "We couldn't verify your identity"
			: "Your identity verification is under review",
		intro: body,
		...(ticketUrl ? { cta: { label: "File a ticket", url: ticketUrl } } : {}),
		footerNote: "This notice is sent once for this verification.",
	})
}

function renderEnpCommissionCertificateRevokedEmail(
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const reason = vars.reason?.trim() || ""
	const revokedAt = vars.revokedAtIso?.trim()
	const profileUrl =
		vars.profileUrl?.trim() || `${brandOrigin(currentBrand())}/profile?focus=commission-certificate`

	return renderNoticeEmail({
		subject: subjectFallback ?? "Your ENP commission certificate approval was revoked",
		heading: "Your commission certificate approval was revoked",
		intro: `Hello ${name}, your platform approval for notarization was revoked. You can still hold consultations. To notarize again, submit a replacement certificate from your Profile for review by the QLegal team.`,
		rows: [
			{ label: "Effective", value: revokedAt ? formatAppointmentDateTime(revokedAt) : "" },
			{ label: "Notarization", value: "Unavailable. No new notarial steps or room admission." },
			{ label: "Consultations", value: "Available as usual." },
			{
				label: "Existing records",
				value: "Kept. Bookings are not cancelled or refunded automatically.",
			},
		],
		...(reason ? { callout: { label: "Reason", value: reason } } : {}),
		cta: { label: "Submit replacement certificate", url: profileUrl },
		footerNote:
			"This is a one-time notice. Your dashboard and Profile show this status until the QLegal team approves a replacement.",
	})
}

/**
 * A superadmin uploaded the user's commission certificate for them and approved it (T-007 upload
 * on behalf). Same notice style as the revocation email. `missing` lists what still pauses
 * notarization (Roll number, NPN number, …), or is empty.
 */
function renderEnpCommissionCertificateUploadedForYouEmail(
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const approvedAt = vars.approvedAtIso?.trim()
	const missing = vars.missing?.trim() || ""
	const profileUrl =
		vars.profileUrl?.trim() || `${brandOrigin(currentBrand())}/profile?focus=commission-certificate`

	return renderNoticeEmail({
		subject: subjectFallback ?? "Your ENP commission certificate was uploaded and approved",
		heading: "Your commission certificate was uploaded and approved",
		intro: `Hello ${name}, the QLegal team uploaded your commission status certificate for you and approved it. You don't need to upload it yourself.`,
		rows: [
			{ label: "Approved", value: approvedAt ? formatAppointmentDateTime(approvedAt) : "" },
			{
				label: "Notarization",
				value: missing
					? `Paused until you add: ${missing}.`
					: "Available once your other notarial credentials are complete.",
			},
			{ label: "Consultations", value: "Available as usual." },
		],
		cta: {
			label: missing ? "Complete your credentials" : "Review your certificate",
			url: profileUrl,
		},
		footerNote:
			"This is a one-time notice. If you didn't expect this, contact support. Your Profile shows the certificate and what's still missing.",
	})
}

function renderNotarioBillingInvoiceEmail(
	template: "notario_billing_invoice_issued" | "notario_billing_invoice_reminder",
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const invoiceNumber = vars.invoiceNumber?.trim() || "your invoice"
	const amountPhp = vars.amountPhp?.trim() || "0"
	const dueDate = vars.dueDate?.trim() || ""
	const payUrl =
		vars.payUrl?.trim() || vars.invoiceUrl?.trim() || `${publicAppUrl()}/profile?focus=tokens`
	const brand = currentBrand().name
	if (template === "notario_billing_invoice_reminder") {
		const subject = subjectFallback ?? `Reminder: unpaid invoice ${invoiceNumber}`
		const text = [
			`Hello ${name},`,
			"",
			`This is a reminder that invoice ${invoiceNumber} (PHP ${amountPhp}) is still unpaid on ${brand}.`,
			dueDate ? `It is due on ${dueDate}.` : null,
			"",
			`Pay here: ${payUrl}`,
		]
			.filter(line => line !== null)
			.join("\n")
		return { subject, text }
	}
	const subject = subjectFallback ?? `Invoice ${invoiceNumber} is ready`
	const text = [
		`Hello ${name},`,
		"",
		`Notario Billing issued invoice ${invoiceNumber} for PHP ${amountPhp}.`,
		dueDate ? `Please pay by ${dueDate}.` : null,
		"",
		`View and pay: ${payUrl}`,
	]
		.filter(line => line !== null)
		.join("\n")
	return { subject, text }
}

function renderClientBillingEmail(
	template: "client_billing_account_opened" | "client_billing_statement_issued",
	vars: Vars,
	subjectFallback?: string
): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const enpName = vars.enpName?.trim() || "Your notary"
	const url = vars.url?.trim() || `${publicAppUrl()}/billing-statements`
	const brand = currentBrand().name
	if (template === "client_billing_account_opened") {
		const subject = subjectFallback ?? "Your notary opened a billing account"
		const text = [
			`Hello ${name},`,
			"",
			`${enpName} opened a billing account for you on ${brand}.`,
			"Quotes on this account are billing arrangements. You pay ₱0 on the platform because the arrangement is paid outside.",
			"",
			`View statements: ${url}`,
		].join("\n")
		return { subject, text }
	}
	const period = vars.period?.trim() || "last month"
	const arrangement = vars.arrangementPhp?.trim() || "0"
	const subject = subjectFallback ?? "Your billing statement is ready"
	const text = [
		`Hello ${name},`,
		"",
		`${enpName} issued your billing statement for ${period}.`,
		`Arrangement paid outside ${brand}: PHP ${arrangement}.`,
		`Amount due on ${brand}: PHP 0.`,
		"",
		`View the statement: ${url}`,
	].join("\n")
	return { subject, text }
}

export function renderTransactionalEmail(
	template: TransactionalEmailTemplate,
	vars: Vars,
	opts?: { subjectFallback?: string }
): RenderedEmail {
	if (template === "email_verification_otp" || template === "login_mfa_otp") {
		return renderOtpEmail(template, vars)
	}

	if (template === "welcome") {
		return renderWelcomeEmail(vars)
	}

	if (template === "ctc_request_approved" || template === "ctc_request_denied") {
		return renderCtcLetterEmail(vars)
	}

	if (template === "ctc_release_notice") {
		return renderCtcReleaseNoticeEmail(vars)
	}

	if (
		template === "ctc_request_received_enp" ||
		template === "ctc_request_received_principal" ||
		template === "ctc_quote_sent" ||
		template === "ctc_paid_ready_enp"
	) {
		return renderCtcStepEmail(template, vars)
	}

	if (isNotarialRecordEmailTemplate(template)) {
		return renderNotarialRecordEmail(template, vars)
	}

	if (template === "password_reset") {
		return renderPasswordResetEmail(vars, opts?.subjectFallback)
	}

	if (template === "ticket_status_updated") {
		return renderTicketStatusUpdatedEmail(vars, opts?.subjectFallback)
	}

	if (template === "sub_org_admin_invite") {
		return renderSubOrgAdminInviteEmail(vars, opts?.subjectFallback)
	}

	if (template === "secretary_invite") {
		return renderSecretaryInviteEmail(vars, opts?.subjectFallback)
	}

	if (template === "firm_client_invite") {
		return renderFirmClientInviteEmail(vars, opts?.subjectFallback)
	}

	if (template === "firm_client_removed") {
		return renderFirmClientRemovedEmail(vars, opts?.subjectFallback)
	}

	if (template === "enterprise_link_invite") {
		return renderEnterpriseLinkInviteEmail(vars, opts?.subjectFallback)
	}

	if (template === "enterprise_enp_transfer_consent") {
		return renderEnterpriseEnpTransferConsentEmail(vars, opts?.subjectFallback)
	}

	if (template === "enterprise_enp_moved") {
		return renderEnterpriseEnpMovedEmail(vars, opts?.subjectFallback)
	}

	if (template === "sub_org_token_allocation_approved") {
		return renderSubOrgTokenAllocationApprovedEmail(vars, opts?.subjectFallback)
	}

	if (template === "enp_document_ready_to_pay") {
		return renderEnpDocumentReadyToPayEmail(vars, opts?.subjectFallback)
	}

	if (template === "enp_approved_client_upload") {
		return renderEnpApprovedClientUploadEmail(vars, opts?.subjectFallback)
	}

	if (template === "client_accepted_assigned_enp" || template === "client_denied_assigned_enp") {
		return renderClientEnpDecisionEmail(template, vars, opts?.subjectFallback)
	}

	if (template === "upload_needs_quote") {
		return renderUploadNeedsQuoteEmail(vars, opts?.subjectFallback)
	}

	if (template === "upload_needs_quote_enp") {
		return renderUploadNeedsQuoteEnpEmail(vars, opts?.subjectFallback)
	}

	if (template === "failed_client_upload_attempt") {
		return renderFailedClientUploadAttemptEmail(vars, opts?.subjectFallback)
	}

	if (template === "quote_payment_deadline") {
		return renderQuotePaymentDeadlineEmail(vars, opts?.subjectFallback)
	}

	if (template === "upload_not_accepted") {
		return renderUploadNotAcceptedEmail(vars, opts?.subjectFallback)
	}

	if (template === "open_pool_upload_completeness_reminder") {
		return renderOpenPoolUploadCompletenessReminderEmail(vars, opts?.subjectFallback)
	}

	if (template === "open_pool_upload_expired") {
		return renderOpenPoolUploadExpiredEmail(vars, opts?.subjectFallback)
	}

	if (template === "quote_sent") {
		return renderQuoteSentEmail(vars, opts?.subjectFallback)
	}

	if (template === "quote_sent_enp") {
		return renderQuoteSentEnpEmail(vars, opts?.subjectFallback)
	}

	if (
		template === "postpaid_statement_issued" ||
		template === "postpaid_statement_reminder" ||
		template === "postpaid_statement_overdue" ||
		template === "postpaid_statement_settled"
	) {
		return renderPostpaidStatementEmail(template, vars)
	}

	if (template === "postpaid_limit_warning") {
		return renderPostpaidLimitWarningEmail(vars)
	}

	if (template === "postpaid_reload_decided") {
		return renderPostpaidReloadDecidedEmail(vars)
	}

	if (template === "postpaid_waive_decided") {
		return renderPostpaidWaiveDecidedEmail(vars)
	}

	if (template === "enp_token_grant_approved" || template === "enp_token_grant_rejected") {
		return renderEnpTokenGrantDecisionEmail(template, vars, opts?.subjectFallback)
	}

	if (
		template === "appointment_requested" ||
		template === "appointment_confirmed" ||
		template === "appointment_declined" ||
		template === "appointment_cancelled" ||
		template === "appointment_signing_slot_rescheduled"
	) {
		return renderAppointmentLifecycleEmail(template, vars, opts?.subjectFallback)
	}

	if (template === "document_voided") {
		return renderDocumentVoidedEmail(vars, opts?.subjectFallback)
	}

	if (template === "monthly_notarial_book_submitted") {
		return renderMonthlyNotarialBookSubmittedEmail(vars, opts?.subjectFallback)
	}

	if (template === "enp_commission_certificate_revoked") {
		return renderEnpCommissionCertificateRevokedEmail(vars, opts?.subjectFallback)
	}

	if (template === "enp_commission_certificate_uploaded_for_you") {
		return renderEnpCommissionCertificateUploadedForYouEmail(vars, opts?.subjectFallback)
	}

	if (template === "kyc_incomplete_outreach") {
		return renderKycIncompleteOutreachEmail(vars, opts?.subjectFallback)
	}

	if (template === "kyc_declined") {
		return renderKycDecisionNoticeEmail("kyc_declined", vars, opts?.subjectFallback)
	}

	if (template === "kyc_under_review") {
		return renderKycDecisionNoticeEmail("kyc_under_review", vars, opts?.subjectFallback)
	}

	if (
		template === "client_billing_account_opened" ||
		template === "client_billing_statement_issued"
	) {
		return renderClientBillingEmail(template, vars, opts?.subjectFallback)
	}

	if (
		template === "notario_billing_invoice_issued" ||
		template === "notario_billing_invoice_reminder"
	) {
		return renderNotarioBillingInvoiceEmail(template, vars, opts?.subjectFallback)
	}

	// Default fallback for other templates (keeps existing behavior).
	const subject = opts?.subjectFallback ?? template
	const text = `${template}\n\n${Object.entries(vars)
		.map(([k, v]) => `${k}: ${v}`)
		.join("\n")}`
	return { subject, text }
}
