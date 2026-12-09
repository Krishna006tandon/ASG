import nodemailer from 'nodemailer';

function createMailTransporter() {
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = (process.env.SMTP_USER || '').trim();
  const rawPass = (process.env.SMTP_PASS || '').trim();
  // Gmail App Passwords are often copied with spaces (e.g. "abcd efgh ijkl mnop")
  const pass = host.includes('gmail.com') ? rawPass.replace(/\s+/g, '') : rawPass;

  if (!user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export const ADMIN_EMAIL_ADDRESS = (process.env.ADMIN_EMAIL || 'avinashsgore@gmail.com').trim();

export const sendEmail = async ({ to, subject, html, text }) => {
  try {
    const transporter = createMailTransporter();
    if (!transporter) {
      return {
        success: false,
        error: 'SMTP_USER or SMTP_PASS is not configured in environment variables.',
      };
    }

    const recipient = to === 'admin' || !to ? ADMIN_EMAIL_ADDRESS : to;
    const info = await transporter.sendMail({
      from: process.env.FROM_EMAIL || `"Avinash Gore" <${process.env.SMTP_USER || 'no-reply@avinashsgore.com'}>`,
      to: recipient,
      subject,
      text: text || '',
      html,
    });
    console.log('Email sent: %s', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    if (error?.code === 'EAUTH' || error?.responseCode === 535) {
      console.error(
        'SMTP Authentication failed (535 BadCredentials). Check SMTP_USER and regenerate a valid Google App Password for SMTP_PASS.'
      );
    }
    console.error('Error sending email: ', error);
    return { success: false, error: error.message };
  }
};
