import { env, getMailTransporter } from '../config';

interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

class EmailService {
  private async sendMail(options: SendMailOptions): Promise<void> {
    const transporter = getMailTransporter();

    if (!transporter) {
      if (env.NODE_ENV !== 'test') {
        console.log(`📧 [DEV EMAIL] To: ${options.to} | Subject: ${options.subject}\n${options.text}`);
      }
      return;
    }

    await transporter.sendMail({
      from: env.EMAIL_FROM,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    });
  }

  async sendVerificationOtp(email: string, fullName: string, otp: string): Promise<void> {
    await this.sendMail({
      to: email,
      subject: 'Verify your Social App email',
      text: `Hi ${fullName}, your verification code is ${otp}. It expires in 15 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>Email Verification</h2>
          <p>Hi ${fullName},</p>
          <p>Use the following OTP code to verify your email address:</p>
          <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${otp}</p>
          <p>This code expires in 15 minutes.</p>
        </div>
      `,
    });
  }

  async sendPasswordResetOtp(
    email: string,
    fullName: string,
    otp: string,
    resetUrl: string
  ): Promise<void> {
    await this.sendMail({
      to: email,
      subject: 'Reset your Social App password',
      text: `Hi ${fullName}, your password reset OTP is ${otp}. Or open: ${resetUrl} (valid for 15 minutes).`,
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>Password Reset</h2>
          <p>Hi ${fullName},</p>
          <p>Use this OTP code to reset your password:</p>
          <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${otp}</p>
          <p>Or click the link below:</p>
          <p><a href="${resetUrl}">${resetUrl}</a></p>
          <p>This code expires in 15 minutes.</p>
        </div>
      `,
    });
  }
}

export const emailService = new EmailService();
