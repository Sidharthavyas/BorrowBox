import "server-only";
import { Resend } from "resend";
import { env } from "./env";

interface EmailInput {
  to: string;
  subject: string;
  text: string;
}

export async function sendEmail(input: EmailInput): Promise<void> {
  const apiKey = env.resendApiKey;
  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is required to send authentication email in production.");
    }
    console.info("[borrowbox:email:dev] Email delivery skipped because RESEND_API_KEY is not configured.");
    return;
  }

  const resend = new Resend(apiKey);
  const result = await resend.emails.send({
    from: env.emailFrom,
    to: input.to,
    subject: input.subject,
    text: input.text,
  });

  if (result.error) throw new Error(`Email provider error: ${result.error.message}`);
}
