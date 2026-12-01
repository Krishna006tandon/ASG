"use client";

import { useState, useRef, useEffect } from 'react';
import styles from './MentorshipAgreementModal.module.css';

function formatTodayIndian() {
  return new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function MentorshipAgreementModal({
  isOpen,
  onClose,
  mode = 'sign', // 'sign' | 'view'
  initialName = '',
  initialBusiness = '',
  agreementData = null,
  onSign = null,
}) {
  const [prevOpenKey, setPrevOpenKey] = useState('');
  const currentOpenKey = isOpen
    ? `${mode}::${initialName}::${initialBusiness}::${agreementData?.signedAt || ''}`
    : '';

  const [menteeName, setMenteeName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [registrationDate, setRegistrationDate] = useState('');
  const [signatureType, setSignatureType] = useState('draw');
  const [typedSignature, setTypedSignature] = useState('');
  const [hasDrawn, setHasDrawn] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);

  if (currentOpenKey !== prevOpenKey) {
    setPrevOpenKey(currentOpenKey);
    if (isOpen) {
      const today = formatTodayIndian();
      setMenteeName(agreementData?.menteeName || initialName || '');
      setBusinessName(agreementData?.businessName || initialBusiness || '');
      setRegistrationDate(agreementData?.registrationDate || today);
      setSignatureType(agreementData?.signatureType || 'draw');
      setTypedSignature(
        agreementData?.signatureType === 'typed'
          ? agreementData.signatureData || ''
          : agreementData?.menteeName || initialName || ''
      );
      setHasDrawn(Boolean(agreementData?.signatureType === 'draw' && agreementData?.signatureData));
      setAcceptedTerms(Boolean(agreementData?.acceptedTerms));
      setErrorMsg('');
    }
  }

  // Initialize high-DPI signature canvas when in draw mode
  useEffect(() => {
    if (!isOpen || mode !== 'sign' || signatureType !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;

    if (agreementData?.signatureType === 'draw' && agreementData?.signatureData) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, rect.width, rect.height);
      };
      img.src = agreementData.signatureData;
    }
  }, [isOpen, mode, signatureType, agreementData]);

  // Prevent background page scrolling while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const getPointerPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(e.pointerId);
    const ctx = canvas.getContext('2d');
    const pos = getPointerPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    isDrawingRef.current = true;
    setHasDrawn(true);
    if (errorMsg) setErrorMsg('');
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pos = getPointerPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleConfirmSign = () => {
    const cleanMentee = menteeName.trim();
    const cleanBusiness = businessName.trim();
    const cleanDate = registrationDate.trim() || formatTodayIndian();

    if (!cleanMentee) {
      setErrorMsg('Please enter Mentee / Participant full name.');
      return;
    }
    if (!cleanBusiness) {
      setErrorMsg('Please enter your Business / Proposed Venture (or Career / Purpose).');
      return;
    }

    let finalSignatureData = '';
    if (signatureType === 'draw') {
      if (!hasDrawn || !canvasRef.current) {
        setErrorMsg('Please draw your signature in the signature box (or switch to Type Signature).');
        return;
      }
      finalSignatureData = canvasRef.current.toDataURL('image/png');
    } else {
      const cleanTyped = typedSignature.trim();
      if (!cleanTyped) {
        setErrorMsg('Please type your full name as your digital signature.');
        return;
      }
      finalSignatureData = cleanTyped;
    }

    if (!acceptedTerms) {
      setErrorMsg('Please check the declaration box confirming that you agree to all terms.');
      return;
    }

    if (onSign) {
      onSign({
        signed: true,
        menteeName: cleanMentee,
        businessName: cleanBusiness,
        registrationDate: cleanDate,
        signatureType,
        signatureData: finalSignatureData,
        signedAt: new Date().toISOString(),
        acceptedTerms: true,
      });
    }
    onClose();
  };

  const isViewMode = mode === 'view';
  const displayMentee = isViewMode ? agreementData?.menteeName || menteeName : menteeName;
  const displayBusiness = isViewMode ? agreementData?.businessName || businessName : businessName;
  const displayDate = isViewMode
    ? agreementData?.registrationDate || formatTodayIndian()
    : registrationDate;

  return (
    <div className={styles.overlay} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {/* Top Bar */}
        <div className={styles.topBar}>
          <div className={styles.topBarTitle}>
            <span>📜 Entrepreneurship Mentorship Agreement</span>
            {isViewMode ? (
              <span className={styles.signedStamp}>✓ Digitally Signed</span>
            ) : (
              <span className={styles.requiredStamp}>Required Before Booking</span>
            )}
          </div>
          <div className={styles.topBarActions}>
            {isViewMode && (
              <button
                type="button"
                onClick={() => window.print()}
                className={styles.printBtn}
              >
                <span>🖨️</span> Print / Save PDF
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={styles.closeBtn}
              aria-label="Close agreement modal"
            >
              &times;
            </button>
          </div>
        </div>

        {/* Document Body */}
        <div className={styles.scrollBody}>
          <header className={styles.docHeader}>
            <div className={styles.docHeaderBadge}>Official Mentorship Agreement</div>
            <h2 className={styles.docTitle}>ENTREPRENEURSHIP MENTORSHIP AGREEMENT</h2>
            <div className={styles.docMeta}>
              <span>
                <strong>Mentor:</strong> Mr. Avinash S. Gore
              </span>
              <span>
                <strong>Website:</strong>{' '}
                <a
                  href="https://avinashsgore.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#0284C7', fontWeight: 600 }}
                >
                  https://avinashsgore.com
                </a>
              </span>
            </div>
          </header>

          {/* Parties Block */}
          <section className={styles.partiesBox}>
            <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: '0.85rem' }}>
              This agreement is entered into between:
            </div>

            <div className={styles.fieldRow}>
              <span className={styles.fieldLabel}>Mentor:</span>
              <span className={styles.fieldValue} style={{ color: '#059669' }}>
                Mr. Avinash S. Gore
              </span>
            </div>

            <div className={styles.fieldRow}>
              <label htmlFor="agr-mentee-name" className={styles.fieldLabel}>
                Mentee / Participant: {!isViewMode && '*'}
              </label>
              {isViewMode ? (
                <span className={styles.fieldValue}>{displayMentee || '—'}</span>
              ) : (
                <input
                  id="agr-mentee-name"
                  type="text"
                  className={styles.fieldInput}
                  value={menteeName}
                  onChange={(e) => setMenteeName(e.target.value)}
                  placeholder="Enter your full name"
                />
              )}
            </div>

            <div className={styles.fieldRow}>
              <label htmlFor="agr-business-name" className={styles.fieldLabel}>
                Business / Proposed Venture: {!isViewMode && '*'}
              </label>
              {isViewMode ? (
                <span className={styles.fieldValue}>{displayBusiness || '—'}</span>
              ) : (
                <input
                  id="agr-business-name"
                  type="text"
                  className={styles.fieldInput}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Venture Name, Proposed Startup, or Consulting Topic"
                />
              )}
            </div>

            <div className={styles.fieldRow}>
              <label htmlFor="agr-reg-date" className={styles.fieldLabel}>
                Date of Registration:
              </label>
              {isViewMode ? (
                <span className={styles.fieldValue}>{displayDate}</span>
              ) : (
                <input
                  id="agr-reg-date"
                  type="text"
                  className={styles.fieldInput}
                  value={registrationDate}
                  onChange={(e) => setRegistrationDate(e.target.value)}
                  placeholder="DD Month YYYY"
                />
              )}
            </div>
          </section>

          {/* Clauses 1 - 7 */}
          <div className={styles.clauses}>
            <section>
              <h3 className={styles.clauseTitle}>1. Purpose of Mentorship</h3>
              <p className={styles.clauseText}>
                The purpose of this mentorship is to guide the Mentee in developing an entrepreneurial mindset, evaluating business opportunities, establishing a new business and progressing towards sustainable growth.
              </p>
              <p className={styles.clauseText} style={{ marginTop: '0.5rem' }}>
                The mentorship will follow the following ten stages of entrepreneurship:
              </p>
              <ol className={styles.stagesGrid}>
                <li><strong>Self-Discovery &amp; Entrepreneurial Mindset</strong></li>
                <li><strong>Idea Generation &amp; Opportunity Identification</strong></li>
                <li><strong>Market Research &amp; Idea Validation</strong></li>
                <li><strong>Business Model Development</strong></li>
                <li><strong>Business Planning &amp; Financial Preparation</strong></li>
                <li><strong>Business Setup &amp; Legal Formalities</strong></li>
                <li><strong>Product Development &amp; Launch</strong></li>
                <li><strong>Customer Acquisition &amp; Survival</strong></li>
                <li><strong>Growth, Team Building &amp; Systemisation</strong></li>
                <li><strong>Scaling, Sustainability &amp; Legacy</strong></li>
              </ol>
              <p className={styles.clauseText} style={{ fontSize: '0.86rem', color: '#475569' }}>
                Detailed descriptions, learning resources and guidance relating to these stages are available on{' '}
                <a
                  href="https://avinashsgore.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#0284C7', fontWeight: 600 }}
                >
                  https://avinashsgore.com
                </a>
                .
              </p>
            </section>

            <section>
              <h3 className={styles.clauseTitle}>2. Role of the Mentor</h3>
              <p className={styles.clauseText}>
                The Mentor shall provide guidance, share experience, facilitate learning, offer suggestions and assist the Mentee in evaluating business-related opportunities and challenges.
              </p>
            </section>

            <section>
              <h3 className={styles.clauseTitle}>3. Commitment of the Mentee</h3>
              <p className={styles.clauseText}>The Mentee agrees to:</p>
              <ul className={styles.bulletList}>
                <li>Actively participate in mentoring sessions.</li>
                <li>Share relevant and accurate information.</li>
                <li>Complete agreed assignments and action points.</li>
                <li>Take ownership of business decisions and implementation.</li>
                <li>Maintain professional conduct and respect the Mentor&apos;s time.</li>
              </ul>
            </section>

            <section>
              <h3 className={styles.clauseTitle}>4. Nature and Limitations of Mentorship</h3>
              <p className={styles.clauseText}>
                The Mentee understands that mentorship is a guidance and knowledge-sharing arrangement. It does not constitute a guarantee of business success, profitability, funding, customers or any specific financial outcome.
              </p>
              <p className={styles.clauseText} style={{ marginTop: '0.45rem' }}>
                All business, financial, legal and operational decisions shall remain the responsibility of the Mentee.
              </p>
            </section>

            <section>
              <h3 className={styles.clauseTitle}>5. Confidentiality</h3>
              <p className={styles.clauseText}>
                Both parties agree to maintain confidentiality regarding sensitive business information, personal information, strategies and discussions shared during the mentorship, except where disclosure is legally required or mutually authorised.
              </p>
            </section>

            <section>
              <h3 className={styles.clauseTitle}>6. Duration and Engagement</h3>
              <p className={styles.clauseText}>
                The duration, frequency of meetings, mode of interaction and applicable mentoring fees shall be as mutually agreed and communicated separately.
              </p>
              <p className={styles.clauseText} style={{ marginTop: '0.45rem' }}>
                Either party may discontinue the mentorship by providing reasonable notice.
              </p>
            </section>

            <section>
              <h3 className={styles.clauseTitle}>7. Acceptance and Declaration</h3>
              <p className={styles.clauseText}>
                I confirm that I have understood the purpose, scope and limitations of the Entrepreneurship Mentorship Programme.
              </p>
              <p className={styles.clauseText} style={{ marginTop: '0.45rem' }}>
                I voluntarily register for this mentorship and acknowledge that my entrepreneurial journey will depend primarily on my commitment, learning, decisions, execution and perseverance.
              </p>
              <p className={styles.clauseText} style={{ marginTop: '0.45rem' }}>
                I understand that the Mentor is a guide and facilitator, while I remain responsible for building my business.
              </p>
            </section>
          </div>

          {/* Signatures Block */}
          <section className={styles.signSection}>
            <div className={styles.signaturePairGrid}>
              {/* Mentee Signature Card */}
              <div className={styles.signatureCard}>
                <div className={styles.signatureCardHeader}>
                  <span className={styles.signatureRole}>Mentee / Participant</span>
                  {!isViewMode && (
                    <div className={styles.modeTabs}>
                      <button
                        type="button"
                        onClick={() => setSignatureType('draw')}
                        className={`${styles.modeTabBtn} ${signatureType === 'draw' ? styles.modeTabBtnActive : ''}`}
                      >
                        ✍️ Draw
                      </button>
                      <button
                        type="button"
                        onClick={() => setSignatureType('typed')}
                        className={`${styles.modeTabBtn} ${signatureType === 'typed' ? styles.modeTabBtnActive : ''}`}
                      >
                        ⌨️ Type
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ fontSize: '0.88rem' }}>
                  <strong>Mentee&apos;s Name:</strong> {displayMentee || '______________________________'}
                </div>

                {isViewMode ? (
                  <div className={styles.signaturePreviewBox}>
                    {agreementData?.signatureType === 'draw' && agreementData?.signatureData ? (
                      <img
                        src={agreementData.signatureData}
                        alt={`Signature of ${displayMentee}`}
                        className={styles.signaturePreviewImg}
                      />
                    ) : (
                      <span className={styles.typedSignatureDisplay}>
                        {agreementData?.signatureData || displayMentee}
                      </span>
                    )}
                  </div>
                ) : signatureType === 'draw' ? (
                  <>
                    <div className={styles.canvasWrap}>
                      <canvas
                        ref={canvasRef}
                        className={styles.canvas}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerLeave={handlePointerUp}
                      />
                      {!hasDrawn && (
                        <div className={styles.canvasPlaceholder}>
                          Sign here with mouse or finger
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleClearCanvas}
                      className={styles.clearBtn}
                    >
                      Clear Signature
                    </button>
                  </>
                ) : (
                  <div>
                    <input
                      type="text"
                      className={styles.typedSignInput}
                      value={typedSignature}
                      onChange={(e) => setTypedSignature(e.target.value)}
                      placeholder="Type your full signature"
                    />
                    <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.3rem' }}>
                      Your typed name acts as your legally binding electronic signature.
                    </div>
                  </div>
                )}

                <div style={{ fontSize: '0.86rem', color: '#334155' }}>
                  <strong>Date:</strong> {displayDate}
                  {isViewMode && agreementData?.signedAt && (
                    <span style={{ color: '#64748B', fontSize: '0.78rem', marginLeft: '0.5rem' }}>
                      (Signed {new Date(agreementData.signedAt).toLocaleString('en-IN')})
                    </span>
                  )}
                </div>
              </div>

              {/* Mentor Signature Card */}
              <div className={styles.signatureCard}>
                <div className={styles.signatureCardHeader}>
                  <span className={styles.signatureRole}>Mentor</span>
                </div>
                <div style={{ fontSize: '0.88rem' }}>
                  <strong>Mentor&apos;s Name:</strong> Mr. Avinash S. Gore
                </div>
                <div className={styles.signaturePreviewBox}>
                  <span className={styles.mentorSignatureDisplay}>Avinash S. Gore</span>
                </div>
                <div style={{ fontSize: '0.86rem', color: '#334155' }}>
                  <strong>Website:</strong> https://avinashsgore.com
                </div>
              </div>
            </div>
          </section>

          {/* Motto Footer */}
          <div className={styles.mottoBox}>
            &ldquo;More than starting a business, the objective is to develop an entrepreneur capable of building a responsible, sustainable and meaningful enterprise.&rdquo;
          </div>

          {/* Declaration Checkbox (Sign Mode Only) */}
          {!isViewMode && (
            <label className={styles.acceptRow}>
              <input
                type="checkbox"
                className={styles.acceptCheckbox}
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked);
                  if (errorMsg) setErrorMsg('');
                }}
              />
              <span style={{ fontSize: '0.88rem', color: '#78350F', fontWeight: 600, lineHeight: 1.5 }}>
                I confirm that I have read, understood, and voluntarily accept all clauses (1 to 7) of the Entrepreneurship Mentorship Agreement, and agree that my digital signature above is valid before booking any session.
              </span>
            </label>
          )}

          {errorMsg && <div className={styles.errorBox}>{errorMsg}</div>}
        </div>

        {/* Footer Action Bar */}
        <div className={styles.footerBar}>
          <button type="button" onClick={onClose} className={styles.cancelBtn}>
            {isViewMode ? 'Close' : 'Cancel'}
          </button>
          {!isViewMode && (
            <button type="button" onClick={handleConfirmSign} className={styles.confirmBtn}>
              Confirm &amp; Sign Agreement ✓
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
