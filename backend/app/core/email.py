import logging
import httpx
from typing import Dict, Any, Tuple
from app.core.config import settings

logger = logging.getLogger("skillgen.email")

RESEND_API_URL = "https://api.resend.com/emails"

async def send_otp_email(recipient_email: str, otp: str, full_name: str = "Student") -> Tuple[bool, str, Dict[str, Any]]:
    """
    Sends an OTP verification email using the Resend API.
    Returns (success: bool, message: str, meta: dict).
    """
    email_html = f"""
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #090a0f; color: #f8fafc; margin: 0; padding: 0; }}
        .container {{ max-width: 580px; margin: 30px auto; background-color: #12141d; border: 1px solid #232738; border-radius: 16px; overflow: hidden; }}
        .header {{ background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); padding: 36px 30px; text-align: center; }}
        .header h1 {{ margin: 0; color: #ffffff; font-size: 26px; font-weight: 800; letter-spacing: -0.5px; }}
        .header p {{ margin: 8px 0 0; color: #e0e7ff; font-size: 14px; }}
        .content {{ padding: 36px 30px; }}
        .greeting {{ font-size: 16px; color: #cbd5e1; margin-bottom: 20px; }}
        .otp-box {{ background-color: #1a1e2e; border: 2px dashed #6366f1; border-radius: 12px; padding: 24px; text-align: center; margin: 28px 0; }}
        .otp-code {{ font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 800; letter-spacing: 10px; color: #38bdf8; text-shadow: 0 0 12px rgba(56, 189, 248, 0.4); }}
        .expiry-note {{ font-size: 13px; color: #94a3b8; margin-top: 12px; }}
        .security-rules {{ background-color: #0d0f17; border-left: 4px solid #f59e0b; padding: 14px 18px; border-radius: 4px; margin: 24px 0; font-size: 13px; color: #cbd5e1; }}
        .footer {{ padding: 20px 30px; border-top: 1px solid #1e2235; text-align: center; font-size: 12px; color: #64748b; }}
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>SkillGen Verification</h1>
          <p>Discover Your Potential • Build Your Future</p>
        </div>
        <div class="content">
          <div class="greeting">Hello <strong>{full_name}</strong>,</div>
          <p style="color: #94a3b8; line-height: 1.6;">
            Welcome to SkillGen! Please use the 6-digit verification code below to verify your email address and activate your account.
          </p>
          <div class="otp-box">
            <div class="otp-code">{otp}</div>
            <div class="expiry-note">⏱ This code expires in <strong>{settings.OTP_EXPIRE_MINUTES} minutes</strong> and can only be used once.</div>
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
    """

    if not settings.RESEND_API_KEY:
        logger.warning(
            "RESEND_API_KEY is not configured in .env. "
            f"Developer OTP for {recipient_email}: [{otp}]"
        )
        return (
            True,
            "OTP generated successfully (Developer Mode: check backend console or verify directly).",
            {"dev_mode": True, "otp": otp if settings.APP_ENV == "development" else None}
        )

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                RESEND_API_URL,
                headers={
                    "Authorization": f"Bearer {settings.RESEND_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": settings.RESEND_FROM_EMAIL,
                    "to": [recipient_email],
                    "subject": f"SkillGen Verification Code: {otp}",
                    "html": email_html,
                },
            )

            if response.status_code in [200, 201]:
                return True, "Verification code sent to your email.", {"resend_id": response.json().get("id")}
            else:
                error_msg = response.text
                logger.error(f"Resend API error: {response.status_code} - {error_msg}")
                return False, f"Email delivery failed via Resend ({response.status_code}). Please retry.", {"error": error_msg}

    except Exception as e:
        logger.error(f"Exception sending email via Resend: {str(e)}")
        return False, f"Could not connect to email service: {str(e)}", {"error": str(e)}
