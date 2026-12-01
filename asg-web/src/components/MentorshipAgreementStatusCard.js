"use client";

export default function MentorshipAgreementStatusCard({
  signedAgreement,
  onOpenSignModal,
  accentColor = '#059669',
}) {
  const isSigned = Boolean(signedAgreement?.signed && signedAgreement?.signatureData);

  return (
    <div
      style={{
        marginTop: '1.25rem',
        marginBottom: '1rem',
        padding: '1.15rem 1.25rem',
        borderRadius: '12px',
        border: isSigned ? '1.5px solid #86EFAC' : '1.5px solid #FCD34D',
        background: isSigned ? '#F0FDF4' : '#FFFBEB',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.75rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: isSigned ? '#166534' : '#B45309',
              marginBottom: '0.25rem',
            }}
          >
            {isSigned ? '✓ Agreement Signed & Verified' : '⚠️ Mandatory Before Booking'}
          </div>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0F172A' }}>
            Entrepreneurship Mentorship Agreement
          </h4>
        </div>

        <button
          type="button"
          onClick={onOpenSignModal}
          style={{
            background: isSigned ? '#FFFFFF' : accentColor,
            color: isSigned ? '#065F46' : '#FFFFFF',
            border: isSigned ? '1px solid #86EFAC' : 'none',
            padding: '0.6rem 1.15rem',
            borderRadius: '8px',
            fontSize: '0.88rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            boxShadow: isSigned ? 'none' : '0 4px 12px rgba(5, 150, 105, 0.25)',
          }}
        >
          {isSigned ? '✏️ View / Re-sign Agreement' : '✍️ Read & Sign Agreement'}
        </button>
      </div>

      {isSigned ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
            padding: '0.75rem 0.9rem',
            background: '#FFFFFF',
            borderRadius: '8px',
            border: '1px solid #BBF7D0',
            fontSize: '0.84rem',
            color: '#334155',
          }}
        >
          <div>
            <div>
              <strong>Mentee:</strong> {signedAgreement.menteeName} &middot;{' '}
              <strong>Venture:</strong> {signedAgreement.businessName}
            </div>
            <div style={{ color: '#64748B', fontSize: '0.78rem', marginTop: '0.2rem' }}>
              Signed on {signedAgreement.registrationDate}
            </div>
          </div>

          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '6px',
              padding: '0.25rem 0.65rem',
              minWidth: '120px',
              height: '44px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {signedAgreement.signatureType === 'draw' ? (
              <img
                src={signedAgreement.signatureData}
                alt="Customer signature"
                style={{ maxHeight: '36px', maxWidth: '130px', objectFit: 'contain' }}
              />
            ) : (
              <span
                style={{
                  fontFamily: '"Brush Script MT", Georgia, cursive, serif',
                  fontStyle: 'italic',
                  fontSize: '1.15rem',
                  color: '#0F172A',
                }}
              >
                {signedAgreement.signatureData}
              </span>
            )}
          </div>
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: '0.86rem', color: '#78350F', lineHeight: 1.5 }}>
          Every participant must read and digitally sign the <strong>Entrepreneurship Mentorship Agreement</strong> with Mr. Avinash S. Gore before submitting a session request.
        </p>
      )}
    </div>
  );
}
