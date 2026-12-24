import { settings } from "../config/env.js";

const RESEND_API_URL = "https://api.resend.com/emails";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface EmailSendResult {
  success: boolean;
  message: string;
  meta: Record<string, unknown>;
}

export async function sendOtpEmail(
  recipientEmail: string,
  otp: string,
  fullName = "Student"
): Promise<EmailSendResult> {
  const emailHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #090a0f; color: #f8fafc; margin: 0; padding: 0; }
        .container { max-width: 580px; margin: 30px auto; background-color: #12141d; border: 1px solid #232738; border-radius: 16px; overflow: hidden; }
        .header { background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); padding: 36px 30px; text-align: center; }
        .header h1 { margin: 0; color: #ffffff; font-size: 26px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 8px 0 0; color: #e0e7ff; font-size: 14px; }
        .content { padding: 36px 30px; }
        .greeting { font-size: 16px; color: #cbd5e1; margin-bottom: 20px; }
        .otp-box { background-color: #1a1e2e; border: 2px dashed #6366f1; border-radius: 12px; padding: 24px; text-align: center; margin: 28px 0; }
        .otp-code { font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 800; letter-spacing: 10px; color: #38bdf8; }
        .expiry-note { font-size: 13px; color: #94a3b8; margin-top: 12px; }
        .security-rules { background-color: #0d0f17; border-left: 4px solid #f59e0b; padding: 14px 18px; border-radius: 4px; margin: 24px 0; font-size: 13px; color: #cbd5e1; }
        .footer { padding: 20px 30px; border-top: 1px solid #1e2235; text-align: center; font-size: 12px; color: #64748b; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>SkillGen Verification</h1>
          <p>Discover Your Potential • Build Your Future</p>
        </div>
        <div class="content">
          <div class="greeting">Hello <strong>${escapeHtml(fullName)}</strong>,</div>
          <p style="color: #94a3b8; line-height: 1.6;">
            Welcome to SkillGen! Please use the 6-digit verification code below to verify your email address and activate your account.
          </p>
          <div class="otp-box">
            <div class="otp-code">${otp}</div>
            <div class="expiry-note">This code expires in <strong>${settings.OTP_EXPIRE_MINUTES} minutes</strong> and can only be used once.</div>
          </div>
          <div class="security-rules">
            <strong>Security Notice:</strong> Never share this verification code with anyone. SkillGen support team will never ask for your code.
          </div>
        </div>
        <div class="footer">
          &copy; SkillGen Platform • If you did not request this verification, please safely ignore this email.
        </div>
      </div>
    </body>
    </html>
  `;

  if (!settings.RESEND_API_KEY) {
    if (settings.APP_ENV.toLowerCase() === "production") {
      console.error(
        `[SkillGen Email] RESEND_API_KEY is missing in production; failed to send OTP to ${recipientEmail}.`
      );
      return {
        success: false,
        message:
          "Email delivery service is unavailable. Please configure RESEND_API_KEY in production.",
        meta: { dev_mode: false },
      };
    }

    console.warn(
      `[SkillGen Email] Developer OTP for ${recipientEmail}: [${otp}]`
    );
    return {
      success: true,
      message:
        "OTP generated successfully (Developer Mode: check backend console or verify directly).",
      meta: {
        dev_mode: true,
        otp: settings.APP_ENV.toLowerCase() === "development" ? otp : null,
      },
    };
  }

  try {
    const resp = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: settings.RESEND_FROM_EMAIL,
        to: [recipientEmail],
        subject: `SkillGen Verification Code: ${otp}`,
        html: emailHtml,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (resp.ok) {
      const data = (await resp.json()) as { id?: string };
      return {
        success: true,
        message: "Verification code sent to your email.",
        meta: { resend_id: data.id },
      };
    }

    const errText = await resp.text();
    console.error(`Resend API error: ${resp.status} - ${errText}`);
    return {
      success: false,
      message: `Email delivery failed via Resend (${resp.status}). Please retry.`,
      meta: { error: errText },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Exception sending email via Resend: ${msg}`);
    return {
      success: false,
      message: `Could not connect to email service: ${msg}`,
      meta: { error: msg },
    };
  }
}
