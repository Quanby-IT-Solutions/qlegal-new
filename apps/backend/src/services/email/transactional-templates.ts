import { privacyPolicyUrl, publicAppUrl, termsUrl } from "@/config/env.config"

import type { TransactionalEmailTemplate } from "./email-adapter"

export type RenderedEmail = { subject: string; text: string; html?: string }

type Vars = Record<string, string>

const BRAND = {
	bg: "#f4f2f8",
	card: "#ffffff",
	surface: "#faf8fd",
	border: "#e5dff0",
	text: "#140c20",
	muted: "#5c526b",
	primary: "#8b30ec",
	accent: "#c300b0",
	secondary: "#e22c9a",
	hot: "#ff5e7e",
} as const

/** Support contact shown in the "Need help?" block. Adjust to your real values. */
const SUPPORT = {
	email: "support@quanby.legal",
	phone: "+63 (2) 8000-0000",
	hours: "Monday – Friday, 9:00 AM – 6:00 PM (PHT)",
} as const

function escapeHtml(input: string): string {
	return input
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;")
}

function otpEmailCopy(template: "email_verification_otp" | "login_mfa_otp") {
	if (template === "login_mfa_otp") {
		return {
			title: "Verify Your Login",
			tagline: "Secure sign-in to your QLegal account",
			subject: "Your QLegal login code",
			intro:
				"We received a request to sign in to your QLegal account. To continue, enter the 6-digit verification code below. For your security, this code is required to complete your sign-in.",
		}
	}
	return {
		title: "Verify Your Email Address",
		tagline: "Thank you for registering with QLegal",
		subject: "Verify your email — QLegal",
		intro:
			"Welcome to QLegal! To complete your registration and secure your account, please verify your email address using the 6-digit code below.",
	}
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
	const copy = otpEmailCopy(template)
	const name = firstName(String(vars.name ?? ""))
	const logoUrl = `https://pcic-insurance-app-s3-prod.s3.ap-southeast-1.amazonaws.com/qlegal_long.png`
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
		"This code is confidential. QLegal will never ask you to share it. If you didn't request this code, you can safely ignore this email.",
		"",
		"Need help?",
		`Email: ${SUPPORT.email}`,
		`Phone: ${SUPPORT.phone}`,
		`Hours: ${SUPPORT.hours}`,
		"",
		`© ${year} Quanby Legal. All rights reserved.`,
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
  <body style="margin:0; padding:0; background:${BRAND.bg}; color:${BRAND.text}; font-family: ui-sans-serif, -apple-system, Segoe UI, Roboto, Arial, sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${BRAND.bg}; margin:0; padding:0;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="width:560px; max-width:560px;">
            <tr>
              <td style="background:${BRAND.card}; border:1px solid ${BRAND.border}; border-radius:18px; overflow:hidden; box-shadow:0 8px 24px rgba(20,12,32,0.06);">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                  <tr>
                    <td style="height:5px; background: linear-gradient(90deg, ${BRAND.primary} 0%, ${BRAND.accent} 33%, ${BRAND.secondary} 66%, ${BRAND.hot} 100%);">&nbsp;</td>
                  </tr>

                  <tr>
                    <td align="center" style="padding:30px 32px 6px 32px;">
                      <img src="${escapeHtml(logoUrl)}" width="200" alt="QLegal" style="display:block; border:0; outline:none; text-decoration:none; max-width:200px; height:auto;">
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:14px 32px 0 32px;">
                      <div style="font-size:22px; line-height:1.3; font-weight:700; color:${BRAND.text}; letter-spacing:-0.01em;">
                        ${escapeHtml(copy.title)}
                      </div>
                      <div style="margin-top:6px; font-size:13px; line-height:1.6; color:${BRAND.muted};">
                        ${escapeHtml(copy.tagline)}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:24px 32px 0 32px;">
                      <div style="font-size:15px; line-height:1.6; color:${BRAND.text}; font-weight:600;">
                        Hello ${escapeHtml(name)},
                      </div>
                      <div style="margin-top:10px; font-size:14px; line-height:1.7; color:${BRAND.muted};">
                        ${escapeHtml(copy.intro)}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:22px 32px 4px 32px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${BRAND.surface}; border:1px solid ${BRAND.border}; border-radius:14px;">
                        <tr>
                          <td align="center" style="padding:22px 16px 10px 16px;">
                            <div style="font-size:11px; letter-spacing:0.14em; text-transform:uppercase; color:${BRAND.muted}; font-weight:700;">
                              Your verification code
                            </div>
                            <div style="margin-top:12px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace; font-size:34px; line-height:1.1; font-weight:800; color:${BRAND.text}; letter-spacing:0.2em;">
                              ${escapeHtml(safeOtp)}
                            </div>
                          </td>
                        </tr>
                        <tr>
                          <td align="center" style="padding:0 16px 18px 16px;">
                            <div style="font-size:12px; line-height:1.6; color:${BRAND.muted};">
                              This code expires in <span style="color:${BRAND.hot}; font-weight:700;">${escapeHtml(expiresMinutes)} minutes</span>.
                            </div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:14px 32px 0 32px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid ${BRAND.border}; border-radius:12px; background: rgba(255,94,126,0.06);">
                        <tr>
                          <td style="padding:14px 16px;">
                            <div style="font-size:13px; font-weight:700; color:${BRAND.text};">
                              🔒 Security Notice
                            </div>
                            <div style="margin-top:6px; font-size:12px; line-height:1.6; color:${BRAND.muted};">
                              This code is confidential. QLegal will never ask you to share it over the phone, email, or chat. If you didn't request this code, you can safely ignore this email.
                            </div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:22px 32px 0 32px;">
                      <div style="height:1px; background:${BRAND.border}; line-height:1px; font-size:0;">&nbsp;</div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:18px 32px 0 32px;">
                      <div style="font-size:15px; font-weight:700; color:${BRAND.text};">Need help?</div>
                      <div style="margin-top:6px; font-size:13px; line-height:1.6; color:${BRAND.muted};">
                        Our support team is here to assist you:
                      </div>
                      <div style="margin-top:10px; font-size:13px; line-height:1.9; color:${BRAND.muted};">
                        <div>✉&nbsp;&nbsp;<a href="mailto:${escapeHtml(SUPPORT.email)}" style="color:${BRAND.secondary}; text-decoration:none;">${escapeHtml(SUPPORT.email)}</a></div>
                        <div>☎&nbsp;&nbsp;${escapeHtml(SUPPORT.phone)}</div>
                        <div>🕒&nbsp;&nbsp;${escapeHtml(SUPPORT.hours)}</div>
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:24px 32px 28px 32px;">
                      <div style="height:1px; background:${BRAND.border}; line-height:1px; font-size:0;">&nbsp;</div>
                      <div style="margin-top:16px; text-align:center; font-size:12px; line-height:1.7; color:${BRAND.muted};">
                        © ${year} Quanby Legal. All rights reserved.<br>
                        <a href="${escapeHtml(privacyPolicyUrl())}" style="color:${BRAND.muted}; text-decoration:underline;">Privacy Policy</a>
                        &nbsp;&nbsp;|&nbsp;&nbsp;
                        <a href="${escapeHtml(termsUrl())}" style="color:${BRAND.muted}; text-decoration:underline;">Terms of Service</a>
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
	const appUrl = publicAppUrl()
	const logoUrl = `https://pcic-insurance-app-s3-prod.s3.ap-southeast-1.amazonaws.com/qlegal_long.png`
	const year = new Date().getFullYear()
	const subject = "Welcome to Quanby Legal"
	const title = "Welcome to Quanby Legal"
	const tagline = "Thank you for signing up"
	const intro =
		"Thanks for joining Quanby Legal. Your account is ready — you can sign in anytime to book notarization sessions, manage documents, and more."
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
		"Need help?",
		`Email: ${SUPPORT.email}`,
		`Phone: ${SUPPORT.phone}`,
		`Hours: ${SUPPORT.hours}`,
		"",
		`© ${year} Quanby Legal. All rights reserved.`,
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
  <body style="margin:0; padding:0; background:${BRAND.bg}; color:${BRAND.text}; font-family: ui-sans-serif, -apple-system, Segoe UI, Roboto, Arial, sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${BRAND.bg}; margin:0; padding:0;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="width:560px; max-width:560px;">
            <tr>
              <td style="background:${BRAND.card}; border:1px solid ${BRAND.border}; border-radius:18px; overflow:hidden; box-shadow:0 8px 24px rgba(20,12,32,0.06);">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                  <tr>
                    <td style="height:5px; background: linear-gradient(90deg, ${BRAND.primary} 0%, ${BRAND.accent} 33%, ${BRAND.secondary} 66%, ${BRAND.hot} 100%);">&nbsp;</td>
                  </tr>

                  <tr>
                    <td align="center" style="padding:30px 32px 6px 32px;">
                      <img src="${escapeHtml(logoUrl)}" width="200" alt="QLegal" style="display:block; border:0; outline:none; text-decoration:none; max-width:200px; height:auto;">
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:14px 32px 0 32px;">
                      <div style="font-size:22px; line-height:1.3; font-weight:700; color:${BRAND.text}; letter-spacing:-0.01em;">
                        ${escapeHtml(title)}
                      </div>
                      <div style="margin-top:6px; font-size:13px; line-height:1.6; color:${BRAND.muted};">
                        ${escapeHtml(tagline)}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:24px 32px 0 32px;">
                      <div style="font-size:15px; line-height:1.6; color:${BRAND.text}; font-weight:600;">
                        Hello ${escapeHtml(name)},
                      </div>
                      <div style="margin-top:10px; font-size:14px; line-height:1.7; color:${BRAND.muted};">
                        ${escapeHtml(intro)}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:18px 32px 0 32px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid ${BRAND.primary}; border-radius:12px; background:rgba(139,48,236,0.08);">
                        <tr>
                          <td style="padding:14px 16px;">
                            <div style="font-size:13px; font-weight:700; color:${BRAND.primary};">
                              Important update for ENPs
                            </div>
                            <div style="margin-top:6px; font-size:14px; line-height:1.6; color:${BRAND.text}; font-weight:600;">
                              Official Certification for ENPs will commence on <span style="color:${BRAND.primary}; font-weight:700;">August 10, 2026</span>.
                            </div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <tr>
                    <td align="center" style="padding:28px 32px 4px 32px;">
                      <a href="${escapeHtml(appUrl)}" style="display:inline-block; background:${BRAND.primary}; color:#ffffff; font-size:14px; font-weight:700; text-decoration:none; padding:14px 28px; border-radius:12px;">
                        Open Quanby Legal
                      </a>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:22px 32px 0 32px;">
                      <div style="height:1px; background:${BRAND.border}; line-height:1px; font-size:0;">&nbsp;</div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:18px 32px 0 32px;">
                      <div style="font-size:15px; font-weight:700; color:${BRAND.text};">Need help?</div>
                      <div style="margin-top:6px; font-size:13px; line-height:1.6; color:${BRAND.muted};">
                        Our support team is here to assist you:
                      </div>
                      <div style="margin-top:10px; font-size:13px; line-height:1.9; color:${BRAND.muted};">
                        <div>✉&nbsp;&nbsp;<a href="mailto:${escapeHtml(SUPPORT.email)}" style="color:${BRAND.secondary}; text-decoration:none;">${escapeHtml(SUPPORT.email)}</a></div>
                        <div>☎&nbsp;&nbsp;${escapeHtml(SUPPORT.phone)}</div>
                        <div>🕒&nbsp;&nbsp;${escapeHtml(SUPPORT.hours)}</div>
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:24px 32px 28px 32px;">
                      <div style="height:1px; background:${BRAND.border}; line-height:1px; font-size:0;">&nbsp;</div>
                      <div style="margin-top:16px; text-align:center; font-size:12px; line-height:1.7; color:${BRAND.muted};">
                        © ${year} Quanby Legal. All rights reserved.<br>
                        <a href="${escapeHtml(privacyPolicyUrl())}" style="color:${BRAND.muted}; text-decoration:underline;">Privacy Policy</a>
                        &nbsp;&nbsp;|&nbsp;&nbsp;
                        <a href="${escapeHtml(termsUrl())}" style="color:${BRAND.muted}; text-decoration:underline;">Terms of Service</a>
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
	const name = vars.name?.trim() || "there"
	const orgName = vars.orgName?.trim() || "your sub-organization"
	const registerUrl =
		vars.registerUrl?.trim() ||
		`${publicAppUrl()}/register?email=${encodeURIComponent(vars.email?.trim() || "")}`
	const inviteUrl = vars.inviteUrl?.trim() || registerUrl
	const subject = subjectFallback ?? "Create your Quanby Legal sub-organization admin account"
	const text = [
		`Hello ${name},`,
		"",
		`You have been invited to administer ${orgName} on Quanby Legal.`,
		"Create your account with this email (or open the invite link):",
		registerUrl,
		"",
		`Invite link: ${inviteUrl}`,
		"",
		"After you create your account, sign in at /login or /admin/signin with this email.",
	].join("\n")
	const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:${BRAND.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${BRAND.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.bg};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:${BRAND.card};border:1px solid ${BRAND.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 8px 32px;">
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${BRAND.primary};">Quanby Legal</div>
                <h1 style="margin:12px 0 0 0;font-size:22px;line-height:1.3;">Create your admin account</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 0 32px;font-size:15px;line-height:1.6;color:${BRAND.muted};">
                Hello ${escapeHtml(name)}, you have been invited to administer
                <strong style="color:${BRAND.text};">${escapeHtml(orgName)}</strong>.
                Sign up with this email to become the sub-organization admin. This invite expires in 7 days.
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 32px;">
                <a href="${escapeHtml(registerUrl)}" style="display:inline-block;background:${BRAND.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">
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
	const name = vars.name?.trim() || "there"
	const orgName = vars.orgName?.trim() || "your sub-organization"
	const roleLabel = vars.roleLabel?.trim() || "Secretary"
	const registerUrl =
		vars.registerUrl?.trim() ||
		`${publicAppUrl()}/register?email=${encodeURIComponent(vars.email?.trim() || "")}`
	const subject = subjectFallback ?? "Create your Quanby Legal secretary account"
	const text = [
		`Hello ${name},`,
		"",
		`You have been invited as ${roleLabel} for ${orgName} on Quanby Legal.`,
		"Create your account with this email, or continue with Google using the same address:",
		registerUrl,
		"",
		"This invite expires in 7 days. After you sign up, you will land in the secretary console.",
	].join("\n")
	const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:${BRAND.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${BRAND.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.bg};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:${BRAND.card};border:1px solid ${BRAND.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 8px 32px;">
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${BRAND.primary};">Quanby Legal</div>
                <h1 style="margin:12px 0 0 0;font-size:22px;line-height:1.3;">Create your secretary account</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 0 32px;font-size:15px;line-height:1.6;color:${BRAND.muted};">
                Hello ${escapeHtml(name)}, you have been invited as
                <strong style="color:${BRAND.text};">${escapeHtml(roleLabel)}</strong> for
                <strong style="color:${BRAND.text};">${escapeHtml(orgName)}</strong>.
                Sign up with this email, or continue with Google using the same address. This invite expires in 7 days.
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 32px;">
                <a href="${escapeHtml(registerUrl)}" style="display:inline-block;background:${BRAND.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">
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
	const subject = subjectFallback ?? "Join your law firm on Quanby Legal"
	const text = [
		`Hello ${name},`,
		"",
		`You have been invited to join ${orgName} on Quanby Legal.`,
		"Accept the invite using this link (expires in 7 days):",
		inviteUrl,
		"",
		"After you join, sign in to book notarization with the firm's notaries.",
	].join("\n")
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
function renderPostpaidStatementEmail(template: PostpaidStatementTemplate, vars: Vars): RenderedEmail {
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
			subject: `Your QLegal Qredit statement for ${period}`,
			lines: [
				`Your postpaid Qredit usage for ${period} comes to ${total}.`,
				...(breakdown ? ["", "Breakdown:", breakdown] : []),
				"",
				vars.invoiceReference?.trim()
					? `A Billeroo invoice (reference ${vars.invoiceReference.trim()}) has been sent to this email address.`
					: "Our team will contact you about payment for this statement.",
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
				"Paying the Billeroo invoice restores postpaid billing automatically.",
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

type ClientBillingTemplate =
	| "client_billing_account_granted"
	| "client_billing_statement_issued"
	| "client_billing_statement_reminder"
	| "client_billing_statement_overdue"
	| "client_billing_payment_submitted"
	| "client_billing_payment_confirmed"
	| "client_billing_payment_rejected"

const CLIENT_BILLING_TEMPLATES = new Set<string>([
	"client_billing_account_granted",
	"client_billing_statement_issued",
	"client_billing_statement_reminder",
	"client_billing_statement_overdue",
	"client_billing_payment_submitted",
	"client_billing_payment_confirmed",
	"client_billing_payment_rejected",
])

function renderClientBillingEmail(template: ClientBillingTemplate, vars: Vars): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const enpName = vars.enpName?.trim() || "your notary"
	const clientName = vars.clientName?.trim() || "A client"
	const period = vars.period?.trim() || "last month"
	const amountPhp = `PHP ${vars.amountPhp?.trim() || "0"}`
	const dueDate = vars.dueDate?.trim() || ""
	const termsDays = vars.termsDays?.trim() || "30"
	const reason = vars.reason?.trim() || ""
	const url = vars.url?.trim() || publicAppUrl()

	const copy: Record<ClientBillingTemplate, { subject: string; lines: (string | null)[] }> = {
		client_billing_account_granted: {
			subject: `${enpName} opened a billing account for you on QLegal`,
			lines: [
				`${enpName} can now send you quotes billed to your account instead of paying upfront.`,
				`Billed quotes are listed on a monthly statement of account, due ${termsDays} days after it is issued.`,
			],
		},
		client_billing_statement_issued: {
			subject: `Your ${period} statement of account from ${enpName}`,
			lines: [
				`Your statement of account from ${enpName} for ${period} comes to ${amountPhp}.`,
				dueDate ? `Please pay by ${dueDate}.` : null,
				"You can pay by GCash, Maya, or bank transfer and upload your proof of payment on QLegal.",
			],
		},
		client_billing_statement_reminder: {
			subject: `Reminder: your ${period} statement from ${enpName} is due soon`,
			lines: [
				`Your ${period} statement from ${enpName} still has ${amountPhp} unpaid.`,
				dueDate ? `It is due on ${dueDate}.` : null,
			],
		},
		client_billing_statement_overdue: {
			subject: `Your ${period} statement from ${enpName} is overdue`,
			lines: [
				`Your ${period} statement from ${enpName} is past due with ${amountPhp} unpaid.`,
				"New quotes can't be billed to your account until it is paid.",
			],
		},
		client_billing_payment_submitted: {
			subject: `${clientName} submitted a payment for their ${period} statement`,
			lines: [
				`${clientName} submitted proof of a ${amountPhp} payment for their ${period} statement.`,
				"Review the proof and confirm or reject the payment.",
			],
		},
		client_billing_payment_confirmed: {
			subject: `${enpName} confirmed your statement payment`,
			lines: [`${enpName} confirmed your ${amountPhp} payment for your ${period} statement.`],
		},
		client_billing_payment_rejected: {
			subject: `${enpName} could not confirm your statement payment`,
			lines: [
				`${enpName} could not confirm your ${amountPhp} payment for your ${period} statement.`,
				reason ? `Reason: ${reason}` : null,
				"Please check the details and submit your payment again.",
			],
		},
	}

	const { subject, lines } = copy[template]
	const text = [
		`Hello ${name},`,
		"",
		...lines.filter((line): line is string => line !== null),
		"",
		`Open QLegal: ${url}`,
	].join("\n")
	return { subject, text }
}

function renderPasswordResetEmail(vars: Vars, subjectFallback?: string): RenderedEmail {
	const name = firstName(String(vars.name ?? ""))
	const resetUrl = vars.resetUrl?.trim() || publicAppUrl()
	const subject = subjectFallback ?? "Reset your QLegal password"
	const text = [
		"Reset your QLegal password",
		"",
		`Hello ${name},`,
		"",
		"We received a request to reset the password for your QLegal account.",
		"This works whether you sign in with email or Google.",
		"",
		"Set a new password using this link (expires in 1 hour):",
		resetUrl,
		"",
		"If you did not request this, you can ignore this email. Your password will stay the same.",
		"",
		"Need help?",
		`Email: ${SUPPORT.email}`,
		`Phone: ${SUPPORT.phone}`,
		`Hours: ${SUPPORT.hours}`,
	].join("\n")
	const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:${BRAND.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${BRAND.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.bg};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:${BRAND.card};border:1px solid ${BRAND.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="height:5px; background: linear-gradient(90deg, ${BRAND.primary} 0%, ${BRAND.accent} 33%, ${BRAND.secondary} 66%, ${BRAND.hot} 100%);">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 32px 8px 32px;">
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${BRAND.primary};">Quanby Legal</div>
                <h1 style="margin:12px 0 0 0;font-size:22px;line-height:1.3;">Reset your password</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 0 32px;font-size:15px;line-height:1.6;color:${BRAND.muted};">
                Hello ${escapeHtml(name)}, we received a request to reset the password for your QLegal account.
                This works whether you sign in with email or Google. The link expires in 1 hour.
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 32px;">
                <a href="${escapeHtml(resetUrl)}" style="display:inline-block;background:${BRAND.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">
                  Set a new password
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 28px 32px;font-size:13px;line-height:1.6;color:${BRAND.muted};">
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
  <body style="margin:0;padding:0;background:${BRAND.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${BRAND.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.bg};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:${BRAND.card};border:1px solid ${BRAND.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="height:5px;background:linear-gradient(90deg,${BRAND.primary} 0%,${BRAND.accent} 33%,${BRAND.secondary} 66%,${BRAND.hot} 100%);">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 32px 8px 32px;">
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${BRAND.primary};">Quanby Legal</div>
                <h1 style="margin:12px 0 0;font-size:22px;line-height:1.3;">Your support ticket status was updated</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 0;font-size:14px;line-height:1.7;color:${BRAND.muted};">
                <div><strong style="color:${BRAND.text};">Ticket:</strong> ${escapeHtml(ticketCode)}</div>
                <div><strong style="color:${BRAND.text};">Subject:</strong> ${escapeHtml(ticketSubject)}</div>
                <div><strong style="color:${BRAND.text};">Category:</strong> ${escapeHtml(category)}</div>
                <div><strong style="color:${BRAND.text};">Previous status:</strong> ${escapeHtml(previousStatus)}</div>
                <div><strong style="color:${BRAND.text};">New status:</strong> ${escapeHtml(newStatus)}</div>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 32px;">
                <a href="${escapeHtml(ticketUrl)}" style="display:inline-block;background:${BRAND.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">View ticket</a>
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

	if (template === "sub_org_token_allocation_approved") {
		return renderSubOrgTokenAllocationApprovedEmail(vars, opts?.subjectFallback)
	}

	if (template === "enp_document_ready_to_pay") {
		return renderEnpDocumentReadyToPayEmail(vars, opts?.subjectFallback)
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

	if (CLIENT_BILLING_TEMPLATES.has(template)) {
		return renderClientBillingEmail(template as ClientBillingTemplate, vars)
	}

	if (template === "enp_token_grant_approved" || template === "enp_token_grant_rejected") {
		return renderEnpTokenGrantDecisionEmail(template, vars, opts?.subjectFallback)
	}

	// Default fallback for other templates (keeps existing behavior).
	const subject = opts?.subjectFallback ?? template
	const text = `${template}\n\n${Object.entries(vars)
		.map(([k, v]) => `${k}: ${v}`)
		.join("\n")}`
	return { subject, text }
}
