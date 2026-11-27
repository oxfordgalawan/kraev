'use server';

import { Resend } from 'resend';
import { isEmailOutboundEnabled } from '@/lib/email-feature';

interface MailAttachment {
  filename: string;
  content: string;
  contentType: string;
}

interface MailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: MailAttachment[];
}

function getResendClient(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  return new Resend(key);
}

export async function sendEmail(options: MailOptions) {
  if (!isEmailOutboundEnabled()) {
    return;
  }

  const resend = getResendClient();
  if (!resend) {
    throw new Error('RESEND_API_KEY is not configured.');
  }

  const from = process.env.RESEND_FROM?.trim() || 'KRAEV <onboarding@resend.dev>';

  try {
    const { error } = await resend.emails.send({
      from,
      to: options.to,
      subject: options.subject,
      html: options.html,
      attachments: options.attachments?.map((att) => ({
        filename: att.filename,
        content: Buffer.from(att.content, 'base64'),
        contentType: att.contentType,
      })),
    });

    if (error) {
      throw new Error(error.message);
    }
  } catch (error) {
    console.error('Error sending email via Resend:', error);
    if (error instanceof Error) {
      throw new Error(`Failed to send email: ${error.message}`);
    }
    throw new Error('Failed to send email due to an unknown error.');
  }
}