export const ZOOM_HOST_EMAIL = (process.env.ZOOM_HOST_EMAIL || 'avinashsgore@gmail.com').trim();

export function hasZoomApiCredentials() {
  return Boolean(
    process.env.ZOOM_ACCOUNT_ID &&
    process.env.ZOOM_CLIENT_ID &&
    process.env.ZOOM_CLIENT_SECRET
  );
}

export function normalizeParticipantZoomLink(link) {
  if (!link || typeof link !== 'string') return '';
  const trimmed = link.trim();
  if (trimmed.includes('zoom.us/s/')) {
    return trimmed.replace('zoom.us/s/', 'zoom.us/j/');
  }
  return trimmed;
}

export async function getZoomAccessToken() {
  const accountId = process.env.ZOOM_ACCOUNT_ID;
  const clientId = process.env.ZOOM_CLIENT_ID;
  const clientSecret = process.env.ZOOM_CLIENT_SECRET;

  if (!accountId || !clientId || !clientSecret) {
    throw new Error('Zoom API credentials are not configured in environment variables.');
  }

  const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const response = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${accountId}`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    }
  });

  if (!response.ok) {
    const errorData = await response.text();
    console.error('Zoom Auth Error:', errorData);
    throw new Error('Failed to obtain Zoom access token');
  }

  const data = await response.json();
  return data.access_token;
}

export async function createZoomMeeting(
  topic,
  startTimeStr,
  durationMinutes = 60,
  hostEmail = ZOOM_HOST_EMAIL
) {
  try {
    const token = await getZoomAccessToken();
    const targetHost = (hostEmail || ZOOM_HOST_EMAIL || 'avinashsgore@gmail.com').trim();

    const response = await fetch(
      `https://api.zoom.us/v2/users/${encodeURIComponent(targetHost)}/meetings`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          topic: topic,
          type: 2, // Scheduled meeting
          start_time: startTimeStr, // ISO 8601 string
          duration: durationMinutes,
          schedule_for: targetHost,
          settings: {
            host_video: true,
            participant_video: true,
            join_before_host: false,
            mute_upon_entry: true,
            watermark: false,
            use_pmi: false,
            approval_type: 0,
            audio: 'both',
            auto_recording: 'none'
          }
        })
      }
    );

    if (!response.ok) {
      const errorData = await response.text();
      console.error(`Zoom Create Meeting Error (host: ${targetHost}):`, errorData);
      throw new Error('Failed to create Zoom meeting');
    }

    const meetingData = await response.json();
    return meetingData.join_url;
  } catch (error) {
    console.error('Zoom Integration Error:', error.message);
    return null; // Return null gracefully so the payment process doesn't fail if Zoom fails
  }
}

export async function resolveSessionMeetingLink({
  topic = '1-on-1 Consultation with Avinash S. Gore',
  date,
  durationMinutes = 60,
  existingLink = '',
} = {}) {
  if (existingLink && existingLink.trim()) {
    return normalizeParticipantZoomLink(existingLink);
  }

  if (hasZoomApiCredentials()) {
    const startIso = date ? new Date(date).toISOString() : new Date().toISOString();
    const generatedUrl = await createZoomMeeting(topic, startIso, durationMinutes, ZOOM_HOST_EMAIL);
    if (generatedUrl) {
      return normalizeParticipantZoomLink(generatedUrl);
    }
  }

  const configuredDefault = (
    process.env.ADMIN_MEETING_LINK ||
    process.env.DEFAULT_MEETING_LINK ||
    'https://us05web.zoom.us/j/3410667455?pwd=ZXJyWUFTZW91N2lyekQ5NDJLVk1DQT09'
  ).trim();

  return normalizeParticipantZoomLink(configuredDefault);
}
