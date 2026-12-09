import { NextResponse } from 'next/server';
import crypto from 'crypto';
import connectToDatabase from '@/lib/mongodb';
import Consultation from '@/models/Consultation';
import { resolveSessionMeetingLink } from '@/lib/zoom';

export async function POST(req) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, appointmentId } = await req.json();

    const secret = process.env.RAZORPAY_KEY_SECRET || 'YourTestSecretHere';

    // Verify signature
    const generated_signature = crypto
      .createHmac('sha256', secret)
      .update(razorpay_order_id + "|" + razorpay_payment_id)
      .digest('hex');

    if (generated_signature !== razorpay_signature) {
      return NextResponse.json({ error: 'Payment verification failed' }, { status: 400 });
    }

    // Payment verified successfully.
    await connectToDatabase();
    
    // Check if appointment already has a custom meeting link set by admin
    const existingAppt = await Consultation.findById(appointmentId);
    const assignedLink = await resolveSessionMeetingLink({
      topic: `Consultation: ${existingAppt?.customerDetails?.name || 'Client'}`,
      date: existingAppt?.date,
      existingLink: existingAppt?.meetingLink || '',
    });

    await Consultation.findByIdAndUpdate(appointmentId, { 
      paymentStatus: 'Paid',
      meetingLink: assignedLink
    });

    return NextResponse.json({ message: 'Payment verified successfully', meetingLink: assignedLink }, { status: 200 });

  } catch (error) {
    console.error('Razorpay Verify Error:', error);
    return NextResponse.json({ error: 'Failed to verify payment' }, { status: 500 });
  }
}
