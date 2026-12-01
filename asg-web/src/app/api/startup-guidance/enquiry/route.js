import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import Consultation from '@/models/Consultation';
import { sendEmail } from '@/lib/mailer';
import { adminNotificationTemplate } from '@/lib/emailTemplates';
import { authenticateApi } from '@/lib/auth';
import { verifyEmailOtpStatus } from '@/lib/otpVerification';

function validateMentorshipAgreement(agreement) {
  if (!agreement || typeof agreement !== 'object') {
    return { valid: false, error: 'You must read and digitally sign the Entrepreneurship Mentorship Agreement before booking a session.' };
  }
  const menteeName = String(agreement.menteeName || '').trim();
  const businessName = String(agreement.businessName || '').trim();
  const signatureData = String(agreement.signatureData || '').trim();
  const signatureType = agreement.signatureType === 'typed' ? 'typed' : 'draw';
  const registrationDate = String(agreement.registrationDate || '').trim() || new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  if (!agreement.signed || !agreement.acceptedTerms) {
    return { valid: false, error: 'Please accept and sign the Entrepreneurship Mentorship Agreement before booking.' };
  }
  if (!menteeName || !businessName) {
    return { valid: false, error: 'Please enter your Name and Business / Proposed Venture in the Mentorship Agreement.' };
  }
  if (!signatureData) {
    return { valid: false, error: 'A valid digital signature on the Entrepreneurship Mentorship Agreement is required.' };
  }

  return {
    valid: true,
    data: {
      signed: true,
      menteeName,
      businessName,
      registrationDate,
      signatureType,
      signatureData,
      signedAt: agreement.signedAt ? new Date(agreement.signedAt) : new Date(),
      acceptedTerms: true
    }
  };
}

export async function POST(req) {
  try {
    await connectToDatabase();
    
    const decoded = await authenticateApi(req);

    const body = await req.json();
    const { 
      name, 
      email, 
      phone, 
      currentStage, 
      businessIdea, 
      challenges = [], 
      message, 
      sessionMode = 'Virtual (Google Meet/Zoom)',
      preferredDate,
      mentorshipAgreement
    } = body;

    if (!name || !email) {
      return NextResponse.json({ error: 'Name and email are required.' }, { status: 400 });
    }

    const agreementCheck = validateMentorshipAgreement(mentorshipAgreement);
    if (!agreementCheck.valid) {
      return NextResponse.json({ error: agreementCheck.error }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Verify Email OTP before accepting startup mentorship booking
    const otpCheck = await verifyEmailOtpStatus(cleanEmail, 'consultation');
    if (!otpCheck.verified) {
      return NextResponse.json({ error: otpCheck.error }, { status: 403 });
    }

    const compiledMessage = `
[START-UP GUIDANCE APPOINTMENT ENQUIRY]
Current Status / Stage: ${currentStage || 'Not specified'}
Preferred Mode: ${sessionMode}
Selected Discussion Areas: ${Array.isArray(challenges) && challenges.length > 0 ? challenges.join(', ') : 'General Discussion'}
Mentorship Agreement: Digitally Signed by ${agreementCheck.data.menteeName} (${agreementCheck.data.businessName}) on ${agreementCheck.data.registrationDate}

Business Idea / Venture Overview:
${businessIdea || 'N/A'}

Specific Challenge / Goal for Session:
${message || 'N/A'}
`.trim();

    // Create Consultation record in DB
    const newBooking = await Consultation.create({
      userId: decoded?.userId || null,
      type: 'startup',
      customerDetails: { 
        name, 
        email: email.trim().toLowerCase(), 
        phone: phone || '' 
      },
      date: preferredDate ? new Date(preferredDate) : new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // Default 2 days ahead
      time: 'Flexible / By Mutual Agreement',
      message: compiledMessage,
      requirements: {
        text: compiledMessage,
        goals: message || businessIdea || '',
        specificQuestions: Array.isArray(challenges) ? challenges : [],
        updatedAt: new Date()
      },
      mentorshipAgreement: agreementCheck.data,
      status: 'Pending',
      paymentStatus: 'Unpaid'
    });

    // 1. Send Acknowledgement to User
    const userConfirmationHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
        <div style="border-bottom: 2px solid #059669; padding-bottom: 12px; margin-bottom: 16px;">
          <h2 style="color: #111827; margin: 0; font-size: 22px;">Start-up Guidance Enquiry Received</h2>
          <p style="color: #059669; font-weight: 600; margin: 4px 0 0;">Avinash S. Gore Personal Mentoring</p>
        </div>
        
        <p>Dear ${name},</p>
        
        <p>Thank you for reaching out for <strong>Personal Start-up Guidance</strong>. I have received your enquiry and your digitally signed <strong>Entrepreneurship Mentorship Agreement</strong>.</p>

        <p><strong>Next Steps:</strong></p>
        <p style="color: #4b5563; line-height: 1.6;">
          I or my team will review your business background and reach out via WhatsApp/email at <strong>${email}</strong> ${phone ? `(${phone})` : ''} with session details, charges/payment confirmation, and agreeable slot scheduling.
        </p>

        <p>You can also track your session status anytime in your <strong><a href="${process.env.NEXT_PUBLIC_SITE_URL || 'https://avinashsgore.com'}/dashboard?tab=startup" style="color: #059669; font-weight: bold;">User Dashboard &rarr;</a></strong>.</p>

        <p style="margin-top: 24px; color: #111827; font-weight: 600;">
          Best Regards,<br/>
          <span style="font-size: 16px;">Avinash S. Gore</span><br/>
          <span style="font-size: 13px; color: #6b7280; font-weight: normal;">Entrepreneur, Mentor &amp; MD, Perpetual Solutions</span>
        </p>
      </div>
    `;

    try {
      await sendEmail({
        to: email,
        subject: 'Start-up Guidance Session Request Received | Avinash S. Gore',
        html: userConfirmationHtml
      });
    } catch (mailErr) {
      console.error('Failed to send user confirmation email:', mailErr);
    }

    // 2. Alert Admin
    const adminEmail = process.env.ADMIN_EMAIL || process.env.FROM_EMAIL || 'avinashsgore@gmail.com';
    if (adminEmail) {
      const detailsHtml = `
        <p><strong>Applicant Name:</strong> ${name}</p>
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Phone:</strong> ${phone || 'Not provided'}</p>
        <p><strong>Current Stage:</strong> ${currentStage || 'N/A'}</p>
        <p><strong>Preferred Mode:</strong> ${sessionMode}</p>
        <p><strong>Preferred Date:</strong> ${preferredDate || 'Flexible'}</p>
        <p><strong>Mentorship Agreement:</strong> ✅ Digitally Signed by ${agreementCheck.data.menteeName} (${agreementCheck.data.businessName}) on ${agreementCheck.data.registrationDate}</p>
        <p><strong>Discussion Pillars:</strong> ${Array.isArray(challenges) ? challenges.join(', ') : 'N/A'}</p>
        <p><strong>Business Idea / Overview:</strong></p>
        <blockquote style="background:#f3f4f6; padding: 10px; border-left: 3px solid #059669; margin: 0;">${businessIdea || 'N/A'}</blockquote>
        <p><strong>Specific Challenge / Goal:</strong></p>
        <blockquote style="background:#f3f4f6; padding: 10px; border-left: 3px solid #3b82f6; margin: 0;">${message || 'N/A'}</blockquote>
      `;

      try {
        await sendEmail({
          to: adminEmail,
          subject: `🚀 New Start-up Guidance Booking Request: ${name}`,
          html: adminNotificationTemplate('New Start-up Guidance Booking Enquiry', detailsHtml)
        });
      } catch (adminMailErr) {
        console.error('Failed to send admin notification email:', adminMailErr);
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Your Start-up Guidance appointment enquiry has been submitted successfully.',
      bookingId: newBooking._id 
    }, { status: 201 });

  } catch (error) {
    console.error('Startup Guidance API Error:', error);
    return NextResponse.json({ error: 'Failed to process enquiry. Please try again.' }, { status: 500 });
  }
}
