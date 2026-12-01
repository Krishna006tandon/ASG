"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { QRCodeCanvas } from 'qrcode.react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import TicketPDF from '@/components/TicketPDF';
import InvoicePDF from '@/components/InvoicePDF';
import CareerReportPDF from '@/components/CareerReportPDF';
import ReviewModal from '@/components/ReviewModal';
import StarRating from '@/components/StarRating';
import ConsultationWorkflow from '@/components/ConsultationWorkflow';
import ReadMoreText from '@/components/ReadMoreText';
import MentorshipAgreementModal from '@/components/MentorshipAgreementModal';
import { useRef } from 'react';
import { getEbookUrl } from '@/lib/imageHelper';
import styles from './dashboard.module.css';
import { CAREER_CATEGORIES, getScoreInterpretation, computeAssessmentResults } from '@/lib/careerData';

const parseStartupEnquiry = (rawMessage) => {
  if (!rawMessage) return null;
  const result = {
    stage: '',
    mode: '',
    areas: [],
    idea: '',
    goal: '',
    rawText: rawMessage
  };

  const stageMatch = rawMessage.match(/Current Status \/ Stage:\s*([^\n\r]+)/i);
  if (stageMatch) result.stage = stageMatch[1].trim();

  const modeMatch = rawMessage.match(/Preferred Mode:\s*([^\n\r]+)/i);
  if (modeMatch) result.mode = modeMatch[1].trim();

  const areasMatch = rawMessage.match(/Selected Discussion Areas:\s*([^\n\r]+)/i);
  if (areasMatch) {
    result.areas = areasMatch[1].split(',').map(s => s.trim()).filter(Boolean);
  }

  const ideaMatch = rawMessage.match(/Business Idea \/ Venture Overview:\s*([\s\S]*?)(?=(?:Specific Challenge \/ Goal for Session:|$))/i);
  if (ideaMatch) result.idea = ideaMatch[1].trim();

  const goalMatch = rawMessage.match(/Specific Challenge \/ Goal for Session:\s*([\s\S]*?)(?=(?:Philosophy Acknowledged:|$))/i);
  if (goalMatch) result.goal = goalMatch[1].trim();

  return result;
};

export default function ClientDashboard() {
  const [consultations, setConsultations] = useState([]);
  const [startupGuidance, setStartupGuidance] = useState([]);
  const [orders, setOrders] = useState([]);
  const [webinars, setWebinars] = useState([]);
  const [seminars, setSeminars] = useState([]);
  const [careerAssessments, setCareerAssessments] = useState([]);
  const [myReviews, setMyReviews] = useState([]);
  const [verifiedItems, setVerifiedItems] = useState({ books: [], webinars: [], seminars: [], canReviewPlatform: false });
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewModalItem, setReviewModalItem] = useState({});
  const [reviewModalInitial, setReviewModalInitial] = useState(null);
  const [readerModal, setReaderModal] = useState({ isOpen: false, url: '', title: '' });
  const [signedAgreementToView, setSignedAgreementToView] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isProcessing, setIsProcessing] = useState(null);
  const [activeTab, setActiveTab] = useState('consultations'); // 'consultations', 'career', 'orders', 'webinars', 'seminars', 'reviews'
  const [generatingPdfFor, setGeneratingPdfFor] = useState(null);
  const [sharingFor, setSharingFor] = useState(null);
  const [qrModalTicket, setQrModalTicket] = useState(null);
  
  // Invoice state
  const [generatingInvoiceFor, setGeneratingInvoiceFor] = useState(null);
  const [invoiceData, setInvoiceData] = useState(null);
  const invoiceRef = useRef(null);
  
  const [pdfTicketData, setPdfTicketData] = useState(null);
  const ticketRef = useRef(null);

  // Career Assessment PDF state
  const [generatingCareerPdfFor, setGeneratingCareerPdfFor] = useState(null);
  const [careerPdfData, setCareerPdfData] = useState(null);
  const careerReportRef = useRef(null);

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const fetchMyConsultations = async () => {
    try {
      const token = localStorage.getItem('asg_token');
      if (!token) {
        window.location.href = '/login';
        return;
      }

      const res = await fetch('/api/user/consultations', {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!res.ok) throw new Error('Failed to fetch your data');
      const data = await res.json();
      
      // Data contains { consultations, startupGuidance, generalConsultations, orders, webinars, seminarRegistrations, careerAssessments }
      setConsultations(data.generalConsultations || data.consultations || []);
      setStartupGuidance(data.startupGuidance || []);
      setOrders(data.orders || []);
      setWebinars(data.webinars || []);
      setSeminars(data.seminarRegistrations || []);
      setCareerAssessments(data.careerAssessments || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchMyReviews = async () => {
    try {
      const token = localStorage.getItem('asg_token');
      if (!token) return;
      const res = await fetch('/api/user/reviews', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setMyReviews(data.reviews || []);
        if (data.verifiedItems) {
          setVerifiedItems(data.verifiedItems);
        }
      }
    } catch (err) {
      console.error('Failed to load user reviews:', err);
    }
  };

  useEffect(() => {
    fetchMyConsultations();
    fetchMyReviews();

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab && ['consultations', 'startup', 'career', 'orders', 'webinars', 'seminars', 'reviews'].includes(tab)) {
        setActiveTab(tab);
      }
    }
  }, []);

  const getExistingReview = (itemType, itemId) => {
    if (itemType === 'platform') {
      return myReviews.find(r => r.itemType === 'platform');
    }
    const targetId = itemId ? itemId.toString() : '';
    return myReviews.find(r => r.itemType === itemType && r.itemId?.toString() === targetId);
  };

  const handleOpenReviewModal = (itemType, itemId, itemTitle) => {
    const existing = getExistingReview(itemType, itemId);
    setReviewModalItem({ itemType, itemId, itemTitle });
    setReviewModalInitial(existing ? { rating: existing.rating, comment: existing.comment } : null);
    setReviewModalOpen(true);
  };

  const handleReviewSuccess = (savedReview) => {
    fetchMyReviews();
  };

  const handleConsultationUpdated = (updatedAppt) => {
    if (!updatedAppt || !updatedAppt._id) return;
    setConsultations(prev => prev.map(c => c._id === updatedAppt._id ? { ...c, ...updatedAppt } : c));
    setStartupGuidance(prev => prev.map(c => c._id === updatedAppt._id ? { ...c, ...updatedAppt } : c));
    setCareerAssessments(prev => prev.map(c => c._id === updatedAppt._id ? { ...c, ...updatedAppt } : c));
    fetchMyReviews();
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm("Are you sure you want to delete this review?")) return;
    try {
      const token = localStorage.getItem('asg_token');
      const res = await fetch(`/api/user/reviews?id=${reviewId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to delete review');
      setMyReviews(prev => prev.filter(r => r._id !== reviewId));
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDownloadPDF = async (ticket) => {
    setGeneratingPdfFor(ticket._id);
    setPdfTicketData(ticket);
    
    // Give React a moment to render the hidden component with the new data
    setTimeout(async () => {
      try {
        if (!ticketRef.current) return;
        
        const canvas = await html2canvas(ticketRef.current, {
          scale: 3, // High resolution
          useCORS: true,
          backgroundColor: null,
        });
        
        const imgData = canvas.toDataURL('image/png');
        
        // Calculate dimensions (Landscape A4 roughly or custom size)
        // A4 size: 297mm x 210mm
        // Let's use custom size based on aspect ratio
        const pdf = new jsPDF({
          orientation: 'landscape',
          unit: 'px',
          format: [canvas.width, canvas.height]
        });
        
        pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
        pdf.save(`VIP_Ticket_${ticket.ticketNumber}.pdf`);
        
      } catch (err) {
        console.error("PDF Generation failed", err);
        alert("Failed to generate PDF. Please try again.");
      } finally {
        setGeneratingPdfFor(null);
      }
    }, 500);
  };

  const handleShareWhatsApp = async (ticket) => {
    setSharingFor(ticket._id);
    setPdfTicketData(ticket);
    
    // Give React a moment to render the hidden component
    setTimeout(async () => {
      try {
        if (!ticketRef.current) return;
        
        const canvas = await html2canvas(ticketRef.current, {
          scale: 3,
          useCORS: true,
          backgroundColor: null,
        });
        
        canvas.toBlob(async (blob) => {
          const file = new File([blob], `VIP_Ticket_${ticket.ticketNumber}.png`, { type: 'image/png' });
          
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({
                title: 'Webinar VIP Ticket',
                text: 'Here is your VIP Ticket for the Webinar!',
                files: [file]
              });
            } catch (shareError) {
              console.error("User cancelled or error sharing:", shareError);
            }
          } else {
            alert("Direct file sharing is not supported on this browser (usually requires Safari iOS or Chrome Android). Please download the PDF instead.");
          }
          setSharingFor(null);
        }, 'image/png');
        
      } catch (err) {
        console.error("Image Generation failed", err);
        alert("Failed to generate ticket image. Please try again.");
        setSharingFor(null);
      }
    }, 500);
  };

  const handleDownloadInvoice = async (item, type) => {
    try {
      setGeneratingInvoiceFor(item._id);

      // Map item to unified invoiceData format based on type
      let mappedData = {
        id: item._id,
        date: item.createdAt || item.date || new Date().toISOString(),
        type: type,
        customer: item.customerDetails || item.registrationData || { name: 'Valued Customer', email: 'Customer' }, 
        items: [],
        totalAmount: 0
      };

      if (type === 'Consultation') {
        mappedData.items = [{ title: `Consultation (${item.time})`, quantity: 1, price: item.charges }];
        mappedData.totalAmount = item.charges;
      } else if (type === 'Webinar Registration') {
        mappedData.items = [{ title: item.webinarId?.title || 'Webinar', quantity: 1, price: item.amountPaid }];
        mappedData.totalAmount = item.amountPaid;
      } else if (type === 'Seminar Ticket') {
        mappedData.items = [{ title: item.seminarId?.title || 'Seminar', quantity: 1, price: item.amountPaid }];
        mappedData.totalAmount = item.amountPaid;
      } else if (type === 'Store Order') {
        mappedData.items = item.items.map(i => ({
          title: i.title + (i.isPhysicalRequested ? ' (Physical)' : ' (E-Book)'),
          quantity: i.quantity,
          price: i.price + (i.isPhysicalRequested ? ((i.bookId?.physicalPrice || 0) + (i.bookId?.shippingCost || 0)) : 0)
        }));
        mappedData.totalAmount = item.totalAmount;
      }

      setInvoiceData(mappedData);

      // Wait for state to update and React to render the hidden component
      await new Promise(resolve => setTimeout(resolve, 300)); 

      if (!invoiceRef.current) throw new Error("Invoice component not found");

      const canvas = await html2canvas(invoiceRef.current, {
        scale: 2,
        useCORS: true,
        logging: false
      });

      const imgData = canvas.toDataURL('image/jpeg', 1.0);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`Invoice_${mappedData.id.substring(0, 8).toUpperCase()}.pdf`);

    } catch (err) {
      console.error(err);
      alert("Failed to generate invoice.");
    } finally {
      setGeneratingInvoiceFor(null);
      setInvoiceData(null);
    }
  };

  const handleDownloadCareerPDF = async (assessment) => {
    try {
      setGeneratingCareerPdfFor(assessment._id);

      // Reconstruct full rankedCategories and interpretations if possible
      let computedResults = null;
      if (assessment.answers && Object.keys(assessment.answers).length >= 10) {
        const answersObj = assessment.answers instanceof Map ? Object.fromEntries(assessment.answers) : assessment.answers;
        computedResults = computeAssessmentResults(answersObj);
      } else if (assessment.scores && Object.keys(assessment.scores).length > 0) {
        const scoresObj = assessment.scores instanceof Map ? Object.fromEntries(assessment.scores) : assessment.scores;
        const rankedCategories = CAREER_CATEGORIES.map(cat => {
          const score = Number(scoresObj[cat.code]) || 0;
          return {
            code: cat.code,
            name: cat.name,
            tagline: cat.tagline,
            roles: cat.roles,
            score,
            interpretation: getScoreInterpretation(score)
          };
        }).sort((a, b) => b.score - a.score);

        computedResults = {
          top3: rankedCategories.slice(0, 3).map((item, idx) => ({
            ...item,
            badge: idx === 0 ? 'Primary Swadharma' : idx === 1 ? 'Secondary Complement' : 'Tertiary Explorer'
          })),
          rankedCategories,
          synergyInsight: assessment.synergyInsight || '',
          scores: scoresObj
        };
      } else {
        const fallbackTop = (assessment.topCategories || []).map((cat, idx) => {
          const base = CAREER_CATEGORIES.find(c => c.code === cat.code) || {};
          const score = Number(cat.score) || 0;
          return {
            ...base,
            ...cat,
            score,
            badge: cat.badge || (idx === 0 ? 'Primary Swadharma' : idx === 1 ? 'Secondary Complement' : 'Tertiary Explorer'),
            interpretation: getScoreInterpretation(score)
          };
        });
        computedResults = {
          top3: fallbackTop,
          rankedCategories: fallbackTop,
          synergyInsight: assessment.synergyInsight || '',
          scores: assessment.scores || {}
        };
      }

      setCareerPdfData({
        assessment: {
          ...assessment,
          candidate: assessment.candidateDetails
        },
        results: computedResults
      });

      setTimeout(async () => {
        try {
          if (!careerReportRef.current) throw new Error("Report element not ready");
          const canvas = await html2canvas(careerReportRef.current, {
            scale: 2,
            useCORS: true,
            logging: false
          });

          const imgData = canvas.toDataURL('image/png');
          const pdf = new jsPDF('p', 'mm', 'a4');
          const imgWidth = 210;
          const pageHeight = 297;
          const imgHeight = (canvas.height * imgWidth) / canvas.width;
          let heightLeft = imgHeight;
          let position = 0;

          pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
          heightLeft -= pageHeight;

          while (heightLeft > 0) {
            position = heightLeft - imgHeight;
            pdf.addPage();
            pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
            heightLeft -= pageHeight;
          }

          const candidateName = (assessment.candidateDetails?.name || 'Report').replace(/[^a-zA-Z0-9]/g, '_');
          pdf.save(`ASG_Career_Report_${candidateName}.pdf`);
        } catch (err) {
          console.error("Career PDF Generation failed:", err);
          alert("Failed to generate Career Report PDF. Please try again.");
        } finally {
          setGeneratingCareerPdfFor(null);
          setCareerPdfData(null);
        }
      }, 500);
    } catch (err) {
      console.error("Failed to prepare career PDF data:", err);
      setGeneratingCareerPdfFor(null);
      setCareerPdfData(null);
    }
  };

  const handlePayment = async (appt) => {
    setIsProcessing(appt._id);

    try {
      // 1. Load Razorpay script
      const res = await loadRazorpayScript();
      if (!res) {
        alert("Razorpay SDK failed to load. Are you online?");
        setIsProcessing(null);
        return;
      }

      // 2. Create Order on Backend
      const orderRes = await fetch('/api/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentId: appt._id })
      });
      const orderData = await orderRes.json();
      
      if (!orderRes.ok) throw new Error(orderData.error);

      // 3. Initialize Razorpay Checkout
      const options = {
        key: orderData.key_id, 
        amount: orderData.amount,
        currency: orderData.currency,
        name: "ASG Consulting",
        description: "Strategy Consultation",
        order_id: orderData.orderId,
        handler: async function (response) {
          try {
            // 4. Verify Payment on Backend
            const verifyRes = await fetch('/api/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
                appointmentId: appt._id
              })
            });

            if (!verifyRes.ok) throw new Error("Verification failed");
            
            alert("Payment Successful!");
            fetchMyConsultations(); // Refresh Dashboard
          } catch (err) {
            alert("Payment verification failed: " + err.message);
          }
        },
        prefill: {
          name: appt.customerDetails.name,
          email: appt.customerDetails.email,
        },
        theme: {
          color: "#4F46E5",
        },
      };

      const paymentObject = new window.Razorpay(options);
      paymentObject.open();

    } catch (err) {
      alert("Error initiating payment: " + err.message);
    } finally {
      setIsProcessing(null);
    }
  };

  const handlePhysicalUpgrade = async (orderId, bookId) => {
    const address = window.prompt("Please enter your complete shipping address for physical delivery:");
    if (!address) return;

    setIsProcessing(orderId + bookId);

    try {
      const token = localStorage.getItem('asg_token');
      const res = await loadRazorpayScript();
      if (!res) {
        alert("Razorpay SDK failed to load.");
        return;
      }

      // 1. Create Upgrade Order on Backend
      const orderRes = await fetch('/api/razorpay/create-physical-upgrade', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ orderId, bookId })
      });
      const orderData = await orderRes.json();
      
      if (!orderRes.ok) throw new Error(orderData.error);

      // 2. Initialize Razorpay Checkout
      const options = {
        key: orderData.key_id, 
        amount: orderData.amount,
        currency: orderData.currency,
        name: "Avinash Book Store",
        description: "Physical Book Upgrade",
        order_id: orderData.orderId,
        handler: async function (response) {
          try {
            // 3. Verify Payment
            const verifyRes = await fetch('/api/razorpay/verify-physical-upgrade', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
                orderId,
                bookId,
                shippingAddress: address
              })
            });

            if (!verifyRes.ok) throw new Error("Verification failed");
            
            alert("Physical copy requested successfully! We will dispatch it soon.");
            fetchMyConsultations(); // Refresh Dashboard
          } catch (err) {
            alert("Payment verification failed: " + err.message);
          }
        },
        prefill: {
          name: orderData.customerDetails.name,
          email: orderData.customerDetails.email,
        },
        theme: {
          color: "#4F46E5",
        },
      };

      const paymentObject = new window.Razorpay(options);
      paymentObject.open();

    } catch (err) {
      alert("Error initiating upgrade: " + err.message);
    } finally {
      setIsProcessing(null);
    }
  };

  if (loading) return <div className={styles.main}><div className={styles.loader}>Loading your dashboard...</div></div>;
  if (error) return <div className={styles.main}><div className={styles.error}>Error: {error}</div></div>;

  return (
    <main className={styles.main}>
      <div className={styles.container}>
        <div className={styles.tabsNav} style={{ overflowX: 'auto', flexWrap: 'wrap' }}>
          <button 
            className={`${styles.tabBtn} ${activeTab === 'consultations' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('consultations')}
          >
            My Consultations {consultations.length > 0 ? `(${consultations.length})` : ''}
          </button>
          <button 
            className={`${styles.tabBtn} ${activeTab === 'startup' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('startup')}
            style={activeTab === 'startup' ? { background: '#059669', borderColor: '#059669', color: '#ffffff', fontWeight: '700' } : {}}
          >
            🚀 Start-up Guidance {startupGuidance.length > 0 ? `(${startupGuidance.length})` : ''}
          </button>
          <button 
            className={`${styles.tabBtn} ${activeTab === 'career' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('career')}
          >
            🎯 Career Guidance {careerAssessments.length > 0 ? `(${careerAssessments.length})` : ''}
          </button>
          <button 
            className={`${styles.tabBtn} ${activeTab === 'webinars' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('webinars')}
          >
            My Webinars
          </button>
          <button 
            className={`${styles.tabBtn} ${activeTab === 'orders' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            Store Orders
          </button>
          <button 
            className={`${styles.tabBtn} ${activeTab === 'seminars' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('seminars')}
          >
            My Seminars
          </button>
          <button 
            className={`${styles.tabBtn} ${activeTab === 'reviews' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('reviews')}
          >
            ⭐ My Reviews ({myReviews.length})
          </button>
        </div>

        {/* Platform Experience / Review Prompt Banner */}
        {verifiedItems.canReviewPlatform && (
          <div style={{
            background: 'linear-gradient(135deg, #FAF5FF 0%, #F3E8FF 100%)',
            border: '1px solid #E9D5FF',
            borderRadius: '14px',
            padding: '1.25rem 1.75rem',
            marginBottom: '2rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
            boxShadow: '0 4px 15px rgba(121, 66, 181, 0.06)'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '800', color: '#6B21A8', fontSize: '1.05rem' }}>
                <span>🌟</span> Share Your Mentorship & Platform Experience
              </div>
              <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.9rem', color: '#4B5563' }}>
                Your verified testimonial helps inspire fellow students, startup founders, and book readers.
              </p>
            </div>
            <button
              onClick={() => handleOpenReviewModal('platform', null, 'Avinash Gore Platform & Mentorship')}
              className="btn-accent"
              style={{
                padding: '0.55rem 1.4rem',
                fontSize: '0.85rem',
                background: '#7942B5',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: '600',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                boxShadow: '0 2px 8px rgba(121, 66, 181, 0.25)'
              }}
            >
              <span>⭐</span> {getExistingReview('platform', null) ? 'Edit Platform Review' : 'Write Platform Review'}
            </button>
          </div>
        )}

        {activeTab === 'consultations' && (
          <div className={styles.section}>
            <div className={styles.headerRow}>
              <h2>My Consultations</h2>
              <Link href="/consulting" className="btn-primary">Book New Session</Link>
            </div>

            {consultations.length === 0 ? (
              <div className={styles.emptyState}>
                <p>You haven't booked any consultations yet.</p>
              </div>
            ) : (
              <div className={styles.grid}>
                {consultations.map(appt => (
                  <div key={appt._id} className={styles.card}>
                    <div className={styles.cardHeader}>
                      <div className={styles.dateBadge}>
                        <span className={styles.month}>{new Date(appt.date).toLocaleDateString('en-US', { month: 'short' })}</span>
                        <span className={styles.day}>{new Date(appt.date).getDate()}</span>
                      </div>
                      <div className={styles.timeInfo}>
                        <h3>{appt.time}</h3>
                        <span className={`${styles.statusBadge} ${styles[appt.status.toLowerCase()] || styles.pending}`}>
                          {appt.status}
                        </span>
                      </div>
                    </div>
                    
                    <div className={styles.cardBody}>
                      {appt.message && (
                        <p className={styles.message}>"{appt.message}"</p>
                      )}
                      {appt.charges > 0 && appt.paymentStatus !== 'Paid' && (
                        <div className={styles.chargesAlert} style={{ background: '#FEF3C7', border: '1px solid #FCD34D', padding: '0.75rem', borderRadius: '8px', color: '#92400E', margin: '0.75rem 0' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span>🔔</span> Session Reviewed & Confirmed!
                          </div>
                          <div>
                            Admin has reviewed your session and set the consultation fee at <strong>₹{appt.charges}</strong>.
                          </div>
                        </div>
                      )}
                      
                      {appt.charges > 0 && appt.paymentStatus !== 'Paid' && (
                        <div style={{ margin: '0.65rem 0' }}>
                          <button 
                            onClick={() => handlePayment(appt)} 
                            className={`btn-accent ${styles.payBtn}`}
                            disabled={isProcessing === appt._id}
                            style={{
                              background: 'linear-gradient(135deg, #4F46E5 0%, #3730A3 100%)',
                              color: '#fff',
                              border: 'none',
                              padding: '0.6rem 1.25rem',
                              borderRadius: '8px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)'
                            }}
                          >
                            <span>💳</span> {isProcessing === appt._id ? 'Processing...' : `Pay ₹${appt.charges} with Razorpay`}
                          </button>
                          <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: '0.3rem' }}>
                            ⚡ Complete payment to unlock your 1-on-1 Zoom meeting link and official invoice.
                          </div>
                        </div>
                      )}
                      {appt.paymentStatus === 'Paid' && (
                        <div className={styles.paidContainer}>
                          <div className={styles.paidBadge}>✓ Payment Complete</div>
                          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            {appt.meetingLink ? (
                              <a 
                                href={appt.meetingLink.includes('zoom.us/s/') ? appt.meetingLink.replace('zoom.us/s/', 'zoom.us/j/') : appt.meetingLink} 
                                target="_blank" 
                                rel="noopener noreferrer" 
                                className={`btn-primary ${styles.zoomBtn}`}
                              >
                                📹 Join Meeting
                              </a>
                            ) : (
                              <div className={styles.pendingLink}>Meeting link pending...</div>
                            )}
                            <button 
                              className="btn-accent" 
                              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                              onClick={() => handleDownloadInvoice(appt, 'Consultation')}
                              disabled={generatingInvoiceFor === appt._id}
                            >
                              {generatingInvoiceFor === appt._id ? '⏳ Generating...' : '⬇ Download Invoice'}
                            </button>
                            <button
                              onClick={() => handleOpenReviewModal('platform', null, 'Strategy Consultation & Mentorship')}
                              className="btn-accent"
                              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', background: '#F3E8FF', color: '#6B21A8', border: '1px solid #D8B4FE', display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}
                            >
                              <span>⭐</span> {getExistingReview('platform', null) ? 'Edit Review' : 'Review Mentorship'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Interactive Requirements, Post-Meeting Follow-up & Feedback Workflow */}
                      {appt.mentorshipAgreement?.signed && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '8px', padding: '0.55rem 0.85rem', marginTop: '0.75rem', fontSize: '0.84rem' }}>
                          <span style={{ color: '#166534', fontWeight: 700 }}>
                            ✍️ Mentorship Agreement Signed ({appt.mentorshipAgreement.registrationDate})
                          </span>
                          <button
                            type="button"
                            onClick={() => setSignedAgreementToView(appt.mentorshipAgreement)}
                            style={{ background: '#FFFFFF', border: '1px solid #86EFAC', color: '#065F46', padding: '0.28rem 0.7rem', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
                          >
                            📄 View Signed Agreement
                          </button>
                        </div>
                      )}
                      <ConsultationWorkflow appt={appt} onUpdate={handleConsultationUpdated} isStartup={false} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Start-up Guidance History Tab */}
        {activeTab === 'startup' && (
          <div className={styles.section}>
            <div className={styles.headerRow}>
              <div>
                <h2 style={{ color: '#065F46', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span>🚀</span> Start-up Guidance &amp; Venture Mentoring
                </h2>
                <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.9rem', color: '#4B5563' }}>
                  1-on-1 Personalized Entrepreneurial Strategy Sessions with Avinash S. Gore
                </p>
              </div>
              <Link 
                href="/startup-guidance#booking-enquiry-section" 
                className="btn-primary"
                style={{ background: '#059669', borderColor: '#059669', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}
              >
                <span>➕</span> Request New Guidance Session
              </Link>
            </div>

            {startupGuidance.length === 0 ? (
              <div className={styles.emptyState} style={{ padding: '3.5rem 1.5rem', textAlign: 'center', background: '#F0FDF4', border: '1.5px dashed #86EFAC', borderRadius: '16px' }}>
                <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🚀</div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: '700', color: '#065F46', marginBottom: '0.5rem' }}>
                  No Start-up Guidance Requests Yet
                </h3>
                <p style={{ maxWidth: '540px', margin: '0 auto 1.5rem auto', color: '#374151', fontSize: '0.95rem', lineHeight: '1.6' }}>
                  Have a new venture idea, planning to launch your startup, or seeking practical advice to solve operational and cashflow challenges? Schedule a personal session with Avinash S. Gore.
                </p>
                <div>
                  <Link 
                    href="/startup-guidance" 
                    className="btn-primary" 
                    style={{ background: '#059669', borderColor: '#059669', padding: '0.75rem 2rem', fontWeight: '700', textDecoration: 'none', display: 'inline-block' }}
                  >
                    Explore Start-up Guidance &amp; Book
                  </Link>
                </div>
              </div>
            ) : (
              <div className={styles.grid}>
                {startupGuidance.map(item => {
                  const parsed = parseStartupEnquiry(item.message);
                  const isConfirmed = item.status === 'Confirmed';
                  const isCompleted = item.status === 'Completed';
                  const isCancelled = item.status === 'Cancelled';
                  const isPending = !isConfirmed && !isCompleted && !isCancelled;
                  const dateObj = item.date ? new Date(item.date) : new Date(item.createdAt);

                  return (
                    <div key={item._id} className={`${styles.card} ${styles.startupCard}`}>
                      <div className={styles.cardHeader} style={{ borderBottom: '1px solid #E2E8F0', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                          <div className={styles.dateBadge} style={{ background: '#059669' }}>
                            <span className={styles.month}>{dateObj.toLocaleDateString('en-US', { month: 'short' })}</span>
                            <span className={styles.day}>{dateObj.getDate()}</span>
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                              <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#0F172A', fontWeight: '800' }}>
                                Start-up Guidance Consultation
                              </h3>
                              <span style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: '600' }}>
                                Ref: {String(item._id).slice(-8).toUpperCase()}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                              <span className={styles.startupBadge}>
                                🧭 {parsed?.mode || 'Virtual / Online'}
                              </span>
                              {item.time && (
                                <span style={{ fontSize: '0.85rem', color: '#475569', fontWeight: '500' }}>
                                  ⏰ {item.time}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <div>
                          <span 
                            style={{
                              padding: '0.35rem 0.85rem',
                              borderRadius: '50px',
                              fontSize: '0.82rem',
                              fontWeight: '700',
                              letterSpacing: '0.02em',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              background: isConfirmed ? '#DCFCE7' : isCompleted ? '#F3E8FF' : isCancelled ? '#FEE2E2' : '#FEF3C7',
                              color: isConfirmed ? '#166534' : isCompleted ? '#6B21A8' : isCancelled ? '#991B1B' : '#92400E',
                              border: `1px solid ${isConfirmed ? '#86EFAC' : isCompleted ? '#D8B4FE' : isCancelled ? '#FCA5A5' : '#FDE68A'}`
                            }}
                          >
                            <span style={{ fontSize: '0.75rem' }}>
                              {isConfirmed ? '●' : isCompleted ? '✓' : isCancelled ? '✕' : '⏳'}
                            </span>
                            {isPending ? 'Under Review' : item.status}
                          </span>
                        </div>
                      </div>

                      <div className={styles.cardBody} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        {/* Venture Stage */}
                        {parsed?.stage && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', color: '#334155', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: '700', color: '#0F172A' }}>Current Background:</span>
                            <span style={{ background: '#F1F5F9', padding: '0.2rem 0.6rem', borderRadius: '6px', fontWeight: '600' }}>
                              {parsed.stage}
                            </span>
                          </div>
                        )}

                        {/* Business Idea Box */}
                        {parsed?.idea && parsed.idea !== 'N/A' && (
                          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '1rem' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#059669', marginBottom: '0.35rem' }}>
                              💼 Venture Idea / Overview
                            </div>
                            <p style={{ margin: 0, fontSize: '0.92rem', color: '#334155', lineHeight: '1.55', whiteSpace: 'pre-line' }}>
                              {parsed.idea}
                            </p>
                          </div>
                        )}

                        {/* Specific Goal */}
                        {parsed?.goal && parsed.goal !== 'N/A' && (
                          <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '10px', padding: '0.85rem 1rem' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#166534', marginBottom: '0.25rem' }}>
                              🎯 Key Question / Session Goal
                            </div>
                            <p style={{ margin: 0, fontSize: '0.9rem', color: '#14532D', lineHeight: '1.5' }}>
                              {parsed.goal}
                            </p>
                          </div>
                        )}

                        {/* Focus Areas */}
                        {parsed?.areas && parsed.areas.length > 0 && (
                          <div>
                            <div style={{ fontSize: '0.8rem', fontWeight: '700', color: '#64748B', marginBottom: '0.4rem' }}>
                              Selected Discussion Focus:
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                              {parsed.areas.map((area, idx) => (
                                <span key={idx} className={styles.startupPillarTag}>
                                  ✓ {area}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Raw Message Fallback if not standard formatted */}
                        {(!parsed || (!parsed.idea && !parsed.stage && !parsed.goal)) && item.message && (
                          <p className={styles.message} style={{ fontStyle: 'italic', color: '#475569' }}>
                            &ldquo;{item.message}&rdquo;
                          </p>
                        )}

                        {/* Actions / Meeting Links / Review */}
                        {item.mentorshipAgreement?.signed && (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '8px', padding: '0.55rem 0.85rem', fontSize: '0.84rem' }}>
                            <span style={{ color: '#166534', fontWeight: 700 }}>
                              ✍️ Mentorship Agreement Signed ({item.mentorshipAgreement.registrationDate})
                            </span>
                            <button
                              type="button"
                              onClick={() => setSignedAgreementToView(item.mentorshipAgreement)}
                              style={{ background: '#FFFFFF', border: '1px solid #86EFAC', color: '#065F46', padding: '0.28rem 0.7rem', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                              📄 View Signed Agreement
                            </button>
                          </div>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #F1F5F9' }}>
                          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                            {item.meetingLink ? (
                              <a 
                                href={item.meetingLink.includes('zoom.us/s/') ? item.meetingLink.replace('zoom.us/s/', 'zoom.us/j/') : item.meetingLink} 
                                target="_blank" 
                                rel="noopener noreferrer" 
                                className="btn-primary"
                                style={{ background: '#059669', borderColor: '#059669', padding: '0.55rem 1.25rem', fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}
                              >
                                📹 Join Session Meeting
                              </a>
                            ) : isConfirmed ? (
                              <div style={{ fontSize: '0.85rem', color: '#059669', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <span>📅</span> Session confirmed! Meeting link will be shared via WhatsApp/Email shortly.
                              </div>
                            ) : isPending ? (
                              <div style={{ fontSize: '0.85rem', color: '#D97706', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <span>⏳</span> Avinash S. Gore is reviewing your venture details. You will be contacted soon.
                              </div>
                            ) : null}

                            {/* Payment option if charges set by admin and unpaid */}
                            {item.charges > 0 && item.paymentStatus !== 'Paid' && (
                              <div style={{ width: '100%', margin: '0.65rem 0' }}>
                                <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '0.65rem 0.85rem', borderRadius: '8px', marginBottom: '0.5rem', color: '#065F46', fontSize: '0.85rem' }}>
                                  <div style={{ fontWeight: 700, marginBottom: '0.15rem' }}>💼 Mentorship Fee Set:</div>
                                  <div>Admin has reviewed your venture details and confirmed the session fee at <strong>₹{item.charges}</strong>.</div>
                                </div>
                                <button 
                                  onClick={() => handlePayment(item)} 
                                  className={`btn-accent ${styles.payBtn}`}
                                  disabled={isProcessing === item._id}
                                  style={{
                                    background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                                    color: '#fff',
                                    padding: '0.6rem 1.25rem',
                                    borderRadius: '8px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.45rem',
                                    boxShadow: '0 4px 12px rgba(5, 150, 105, 0.2)'
                                  }}
                                >
                                  <span>💳</span> {isProcessing === item._id ? 'Processing...' : `Pay ₹${item.charges} for Session`}
                                </button>
                                <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: '0.3rem' }}>
                                  ⚡ Once paid, your session Zoom link will be unlocked immediately.
                                </div>
                              </div>
                            )}

                            {item.paymentStatus === 'Paid' && (
                              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.82rem', fontWeight: 700, background: '#DCFCE7', color: '#166534', padding: '0.3rem 0.65rem', borderRadius: '6px' }}>
                                  ✓ Payment Complete (₹{item.charges || 0})
                                </span>
                                {item.charges > 0 && (
                                  <button 
                                    className="btn-accent" 
                                    style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                                    onClick={() => handleDownloadInvoice(item, 'Consultation')}
                                    disabled={generatingInvoiceFor === item._id}
                                  >
                                    {generatingInvoiceFor === item._id ? '⏳ Generating...' : '⬇ Download Invoice'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Review Action */}
                          <div>
                            <button
                              onClick={() => handleOpenReviewModal('platform', null, 'Start-up Mentorship with Avinash S. Gore')}
                              className="btn-accent"
                              style={{ 
                                padding: '0.45rem 1rem', 
                                fontSize: '0.82rem', 
                                background: '#ECFDF5', 
                                color: '#065F46', 
                                border: '1px solid #A7F3D0', 
                                display: 'inline-flex', 
                                alignItems: 'center', 
                                gap: '0.35rem', 
                                cursor: 'pointer',
                                borderRadius: '8px',
                                fontWeight: '600'
                              }}
                            >
                              <span>⭐</span> {getExistingReview('platform', null) ? 'Edit Experience Feedback' : 'Share Mentorship Feedback'}
                            </button>
                          </div>
                        </div>

                        {/* Interactive Requirements, Post-Meeting Follow-up & Feedback Workflow */}
                        <ConsultationWorkflow appt={item} onUpdate={handleConsultationUpdated} isStartup={true} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Career Guidance & Assessments Tab */}
        {activeTab === 'career' && (
          <div className={styles.section}>
            <div className={styles.headerRow}>
              <div>
                <h2>My Career Assessments</h2>
                <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.9rem', color: '#6B7280' }}>
                  Swadharma (Bhagavad Gita 3.35) &amp; 30-Dimension Work Archetype Reports
                </p>
              </div>
              <Link 
                href="/career-guidance" 
                className="btn-primary" 
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}
              >
                <span>🎯</span> Take New Assessment
              </Link>
            </div>

            {careerAssessments.length === 0 ? (
              <div className={styles.emptyState} style={{ padding: '3.5rem 1.5rem', textAlign: 'center' }}>
                <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🧭</div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: '700', color: '#1F2937', marginBottom: '0.5rem' }}>
                  No Career Assessments Found
                </h3>
                <p style={{ maxWidth: '520px', margin: '0 auto 1.5rem auto', color: '#4B5563', fontSize: '0.95rem', lineHeight: '1.6' }}>
                  Discover your natural work temperament, top career archetypes (Sage, Ruler, Builder, Merchant), and synergistic career paths with the 30-Dimension Swadharma Assessment.
                </p>
                <Link 
                  href="/career-guidance" 
                  className="btn-accent" 
                  style={{ padding: '0.75rem 2rem', fontWeight: '700', textDecoration: 'none', display: 'inline-block' }}
                >
                  Start Your Assessment
                </Link>
              </div>
            ) : (
              <div className={styles.grid}>
                {careerAssessments.map(item => {
                  const isPaid = item.paymentStatus === 'Paid';
                  const isCompleted = item.testStatus === 'Completed';
                  const dateStr = item.completedAt || item.createdAt;
                  const dateObj = dateStr ? new Date(dateStr) : new Date();

                  return (
                    <div 
                      key={item._id} 
                      className={styles.card} 
                      style={{ borderLeft: isCompleted ? '4px solid #7942b5' : '4px solid #F59E0B' }}
                    >
                      <div className={styles.cardHeader}>
                        <div className={styles.dateBadge}>
                          <span className={styles.month}>{dateObj.toLocaleDateString('en-US', { month: 'short' })}</span>
                          <span className={styles.day}>{dateObj.getDate()}</span>
                        </div>
                        <div className={styles.timeInfo} style={{ flex: 1, marginLeft: '1rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                            <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                              {item.candidateDetails?.name || 'Career Assessment'}
                            </h3>
                            <span style={{ fontSize: '0.8rem', color: '#6B7280', fontWeight: '500' }}>
                              ID: {String(item._id).slice(-8).toUpperCase()}
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                            <span className={`${styles.statusBadge} ${isPaid ? styles.completed : styles.pending}`}>
                              Payment: {item.paymentStatus}
                            </span>
                            <span className={`${styles.statusBadge} ${isCompleted ? styles.completed : styles.pending}`}>
                              Status: {item.testStatus || 'Pending'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className={styles.cardBody}>
                        {/* Candidate Details Strip */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', background: '#F9FAFB', padding: '0.85rem 1rem', borderRadius: '8px', fontSize: '0.85rem', color: '#4B5563', marginBottom: '1rem' }}>
                          <div><strong>Email:</strong> {item.candidateDetails?.email}</div>
                          <div><strong>Phone:</strong> {item.candidateDetails?.phone}</div>
                          {item.candidateDetails?.currentStatus && (
                            <div><strong>Profile:</strong> {item.candidateDetails.currentStatus}</div>
                          )}
                          <div><strong>Fee:</strong> ₹{item.amountPaid || 299}</div>
                        </div>

                        {/* Top 3 Natural Archetypes */}
                        {isCompleted && item.topCategories && item.topCategories.length > 0 && (
                          <div style={{ marginBottom: '1.25rem' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', color: '#7942b5', letterSpacing: '0.5px', marginBottom: '0.5rem' }}>
                              Top Natural Career Archetypes (Swadharma)
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                              {item.topCategories.map((cat, idx) => (
                                <div key={cat.code || idx} style={{
                                  background: idx === 0 ? '#FAF5FF' : '#FFFFFF',
                                  border: idx === 0 ? '1.5px solid #7942b5' : '1px solid #E5E7EB',
                                  borderRadius: '8px',
                                  padding: '0.75rem 0.9rem'
                                }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontWeight: '700', color: idx === 0 ? '#6B21A8' : '#1F2937', fontSize: '0.9rem' }}>
                                      {cat.badge || '✨'} {cat.name}
                                    </span>
                                    <span style={{ fontSize: '0.8rem', fontWeight: '800', background: '#F3E8FF', color: '#7942b5', padding: '2px 7px', borderRadius: '4px' }}>
                                      {cat.score} / 15
                                    </span>
                                  </div>
                                  {cat.roles && (
                                    <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: '0.35rem', lineHeight: '1.3' }}>
                                      {cat.roles}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Synergy Insight snippet */}
                        {isCompleted && item.synergyInsight && (
                          <div style={{ background: '#FFFBEB', borderLeft: '3px solid #F59E0B', padding: '0.75rem 1rem', borderRadius: '6px', fontSize: '0.85rem', color: '#92400E', marginBottom: '1.25rem', lineHeight: '1.5' }}>
                            <strong>💡 Swadharma Synergy:</strong> {item.synergyInsight}
                          </div>
                        )}

                        {/* Status message for Incomplete Tests */}
                        {isPaid && !isCompleted && (
                          <div style={{ background: '#EFF6FF', borderLeft: '3px solid #3B82F6', padding: '0.75rem 1rem', borderRadius: '6px', fontSize: '0.85rem', color: '#1E40AF', marginBottom: '1.25rem' }}>
                            ℹ️ <strong>Payment Confirmed!</strong> You have not completed your 30-question assessment yet. Click below to continue answering where you left off.
                          </div>
                        )}

                        {/* Action buttons */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #F3F4F6', paddingTop: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                          <span style={{ fontSize: '0.8rem', color: '#6B7280' }}>
                            {isCompleted ? '✓ Official Assessment Verified' : 'Action Required'}
                          </span>
                          
                          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                            {isCompleted && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadCareerPDF(item)}
                                  disabled={generatingCareerPdfFor === item._id}
                                  className="btn-accent"
                                  style={{
                                    padding: '0.45rem 1.1rem',
                                    fontSize: '0.85rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    background: '#7942b5',
                                    color: '#ffffff',
                                    borderRadius: '6px',
                                    border: 'none',
                                    cursor: 'pointer',
                                    fontWeight: '600'
                                  }}
                                >
                                  {generatingCareerPdfFor === item._id ? 'Generating...' : '📄 Download PDF Report'}
                                </button>
                                <Link
                                  href={`/career-guidance?id=${item._id}`}
                                  className="btn-primary"
                                  style={{
                                    padding: '0.45rem 1.1rem',
                                    fontSize: '0.85rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    textDecoration: 'none'
                                  }}
                                >
                                  🔍 View Full Analysis
                                </Link>
                              </>
                            )}

                            {isPaid && !isCompleted && (
                              <Link
                                href={`/career-guidance?id=${item._id}`}
                                className="btn-accent"
                                style={{
                                  padding: '0.5rem 1.3rem',
                                  fontSize: '0.85rem',
                                  fontWeight: '700',
                                  textDecoration: 'none'
                                }}
                              >
                                ✍️ Resume Assessment →
                              </Link>
                            )}

                            {!isPaid && (
                              <Link
                                href="/career-guidance"
                                className="btn-accent"
                                style={{
                                  padding: '0.5rem 1.3rem',
                                  fontSize: '0.85rem',
                                  fontWeight: '700',
                                  textDecoration: 'none'
                                }}
                              >
                                💳 Complete Payment &amp; Start (₹{item.amountPaid || 299})
                              </Link>
                            )}
                          </div>
                        </div>

                        {/* Interactive Career Guidance Requirements, Follow-up Checklist & Feedback */}
                        {isPaid && (
                          <div style={{ marginTop: '1rem', borderTop: '1px solid #E5E7EB', paddingTop: '1rem' }}>
                            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#6B21A8', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <span>🎯</span> 1-on-1 Career Mentorship &amp; Discussion
                            </div>
                            <ConsultationWorkflow 
                              appt={item} 
                              onUpdate={handleConsultationUpdated} 
                              isCareer={true}
                              apiEndpoint="/api/user/career-guidance"
                              title="Career Guidance"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'orders' && (
          <div className={styles.section}>
            <div className={styles.headerRow}>
              <h2>My Store Orders</h2>
              <Link href="/ecommerce" className="btn-primary">Visit Store</Link>
            </div>

            {orders.length === 0 ? (
              <div className={styles.emptyState}>
                <p>You haven't purchased any items yet.</p>
              </div>
            ) : (
              <div className={styles.grid}>
                {orders.map(order => (
                  <div key={order._id} className={styles.card}>
                    <div className={styles.cardHeader} style={{borderBottom: '1px solid #E5E7EB', paddingBottom: '1rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem'}}>
                      <div>
                        <h3 style={{fontSize: '1.1rem', margin: '0'}}>Order #{order._id.substring(0, 8).toUpperCase()}</h3>
                        <div style={{fontSize: '0.85rem', color: '#6B7280', marginTop: '0.2rem'}}>
                          Placed on {new Date(order.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                        <span className={`${styles.statusBadge} ${styles[order.status.toLowerCase()] || styles.pending}`}>
                          {order.status}
                        </span>
                        {order.status !== 'Pending' && (
                          <button 
                            className="btn-accent" 
                            style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                            onClick={() => handleDownloadInvoice(order, 'Store Order')}
                            disabled={generatingInvoiceFor === order._id}
                          >
                            {generatingInvoiceFor === order._id ? '⏳...' : '⬇ Invoice'}
                          </button>
                        )}
                      </div>
                    </div>
                    
                    <div className={styles.cardBody}>
                      <div style={{display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem'}}>
                        {order.items.map((item, i) => (
                          <div key={i} style={{padding: '1rem', background: '#F9FAFB', borderRadius: '8px', border: '1px solid #F3F4F6'}}>
                            <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontWeight: '500'}}>
                              <span>{item.quantity}x {item.title}</span>
                              <span>₹{item.price * item.quantity}</span>
                            </div>
                            
                            <div style={{display: 'flex', gap: '0.75rem', marginTop: '1rem', flexWrap: 'wrap'}}>
                              {/* Read E-Book Button */}
                              {(item.bookId?.ebookUrl || item.bookId) ? (
                                <div style={{ display: 'inline-flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                  <button 
                                    type="button"
                                    onClick={() => setReaderModal({
                                      isOpen: true,
                                      url: getEbookUrl(item.bookId?.ebookUrl, false, item.bookId?._id || item.bookId),
                                      title: item.title
                                    })}
                                    className="btn-primary" 
                                    style={{padding: '0.4rem 0.8rem', fontSize: '0.85rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', border: 'none'}}
                                  >
                                    📖 Read E-Book
                                  </button>
                                  <a 
                                    href={getEbookUrl(item.bookId?.ebookUrl, true, item.bookId?._id || item.bookId)} 
                                    download 
                                    className="btn-accent" 
                                    style={{padding: '0.4rem 0.8rem', fontSize: '0.85rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem'}}
                                    title="Download PDF file"
                                  >
                                    ⬇ Download PDF
                                  </a>
                                </div>
                              ) : (
                                <span style={{fontSize: '0.8rem', color: '#6B7280', padding: '0.4rem 0'}}>E-Book processing...</span>
                              )}

                              {/* Request Physical Copy Button */}
                              {!item.isPhysicalRequested ? (
                                item.bookId?.physicalPrice > 0 ? (
                                  <button 
                                    onClick={() => handlePhysicalUpgrade(order._id, item.bookId._id)}
                                    className="btn-accent" 
                                    style={{padding: '0.4rem 0.8rem', fontSize: '0.85rem'}}
                                    disabled={isProcessing === order._id + item.bookId._id}
                                  >
                                    {isProcessing === order._id + item.bookId._id ? 'Processing...' : `📦 Request Physical Copy (+₹${(item.bookId.physicalPrice || 0) + (item.bookId.shippingCost || 0)})`}
                                  </button>
                                ) : (
                                  <span style={{fontSize: '0.8rem', color: '#6B7280', padding: '0.4rem 0'}}>Physical copy unavailable</span>
                                )
                              ) : (
                                <span style={{fontSize: '0.85rem', color: '#059669', background: '#D1FAE5', padding: '0.4rem 0.8rem', borderRadius: '4px', fontWeight: '500'}}>
                                  ✓ Physical Copy Requested ({item.physicalStatus})
                                </span>
                              )}

                              {order.status !== 'Pending' && order.status !== 'Cancelled' && (
                                <button
                                  onClick={() => handleOpenReviewModal('book', item.bookId?._id || item.bookId, item.title)}
                                  className="btn-accent"
                                  style={{ padding: '0.4rem 0.85rem', fontSize: '0.85rem', background: '#F3E8FF', color: '#6B21A8', border: '1px solid #D8B4FE', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}
                                >
                                  <span>⭐</span> {getExistingReview('book', item.bookId?._id || item.bookId) ? 'Edit Review' : 'Add Review'}
                                </button>
                              )}
                            </div>
                            
                            {item.isPhysicalRequested && item.shippingAddress && (
                              <div style={{marginTop: '0.75rem', fontSize: '0.8rem', color: '#4B5563', padding: '0.5rem', background: '#F3F4F6', borderRadius: '4px'}}>
                                <strong>Shipping to:</strong> {item.shippingAddress}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      <div style={{display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #E5E7EB', paddingTop: '1rem', fontWeight: 'bold'}}>
                        <span>Total Amount</span>
                        <span>₹{order.totalAmount}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Webinars Tab */}
        {activeTab === 'webinars' && (
          <div className={styles.section}>
            <div className={styles.headerRow}>
              <h2>My Registered Webinars</h2>
              <Link href="/webinars" className="btn-primary">Browse Webinars</Link>
            </div>

            {webinars.length === 0 ? (
              <div className={styles.emptyState}>
                <p>You haven't registered for any webinars yet.</p>
              </div>
            ) : (
              <div className={styles.grid}>
                {webinars.map(reg => (
                  <div key={reg._id} className={styles.card}>
                    <div className={styles.cardHeader}>
                      <div className={styles.dateBadge}>
                        <span className={styles.month}>{new Date(reg.webinarId?.date).toLocaleDateString('en-US', { month: 'short' })}</span>
                        <span className={styles.day}>{new Date(reg.webinarId?.date).getDate()}</span>
                      </div>
                      <div className={styles.timeInfo}>
                        <h3>{reg.webinarId?.time}</h3>
                        <span className={`${styles.statusBadge} ${styles.paid}`}>
                          {reg.paymentStatus}
                        </span>
                      </div>
                    </div>
                    
                    <div className={styles.cardBody}>
                      <h4 style={{margin: '0 0 1rem 0', color: '#111827'}}>{reg.webinarId?.title}</h4>
                      
                      <div className={styles.paidContainer}>
                        <div className={styles.paidBadge}>✓ Registration Confirmed</div>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          {reg.webinarId?.meetingLink ? (
                            <a 
                              href={reg.webinarId.meetingLink.includes('zoom.us/s/') ? reg.webinarId.meetingLink.replace('zoom.us/s/', 'zoom.us/j/') : reg.webinarId.meetingLink} 
                              target="_blank" 
                              rel="noopener noreferrer" 
                              className={`btn-primary ${styles.zoomBtn}`}
                            >
                              📹 Join Meeting
                            </a>
                          ) : (
                            <div className={styles.pendingLink}>Meeting link will be updated soon.</div>
                          )}
                          <button 
                            className="btn-accent" 
                            style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                            onClick={() => handleDownloadInvoice(reg, 'Webinar Registration')}
                            disabled={generatingInvoiceFor === reg._id}
                          >
                            {generatingInvoiceFor === reg._id ? '⏳...' : '⬇ Invoice'}
                          </button>
                          {reg.paymentStatus === 'Paid' && (
                            <button
                              onClick={() => handleOpenReviewModal('webinar', reg.webinarId?._id, reg.webinarId?.title)}
                              className="btn-accent"
                              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#F3E8FF', color: '#6B21A8', border: '1px solid #D8B4FE', cursor: 'pointer' }}
                            >
                              <span>⭐</span> {getExistingReview('webinar', reg.webinarId?._id) ? 'Edit Review' : 'Add Review'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Seminars Tab */}
        {activeTab === 'seminars' && (
          <div className={styles.section}>
            <div className={styles.headerRow}>
              <h2>My In-Person Seminars</h2>
              <Link href="/seminars" className="btn-primary">Browse Seminars</Link>
            </div>

            {seminars.length === 0 ? (
              <div className={styles.emptyState}>
                <p>You haven't booked any seminar tickets yet.</p>
              </div>
            ) : (
              <div className={styles.grid}>
                {seminars.map(reg => (
                  <div key={reg._id} className={styles.card} style={{ 
                    borderLeft: reg.checkedIn ? '4px solid #DC2626' : !reg.seminarId ? '4px solid #D97706' : '4px solid #059669', 
                    overflow: 'hidden' 
                  }}>
                    <div style={{ 
                      background: reg.checkedIn ? '#DC2626' : !reg.seminarId ? '#D97706' : '#059669', 
                      color: 'white', 
                      padding: '0.5rem 1rem', 
                      fontSize: '0.85rem', 
                      fontWeight: 'bold', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center' 
                    }}>
                      <span>
                        {reg.checkedIn ? '⛔ TICKET USED / SCANNED' : !reg.seminarId ? '⚠️ EVENT OVER' : 'ASG VIP TICKET'}
                      </span>
                      <span style={{ fontFamily: 'monospace', fontSize: '1rem', letterSpacing: '2px' }}>{reg.ticketNumber}</span>
                    </div>
                    <div className={styles.cardHeader} style={{ paddingTop: '1.5rem', display: 'flex', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', gap: '1rem' }}>
                        <div className={styles.dateBadge} style={{ 
                          background: reg.checkedIn ? '#FEF2F2' : !reg.seminarId ? '#FFFBEB' : '#ECFDF5', 
                          color: reg.checkedIn ? '#DC2626' : !reg.seminarId ? '#D97706' : '#059669' 
                        }}>
                          <span className={styles.month}>{new Date(reg.seminarId?.date).toLocaleDateString('en-US', { month: 'short' })}</span>
                          <span className={styles.day}>{new Date(reg.seminarId?.date).getDate()}</span>
                        </div>
                        <div className={styles.timeInfo}>
                          <h3>{reg.seminarId?.time || 'Completed'}</h3>
                          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                            <span className={`${styles.statusBadge} ${styles.paid}`}>
                              {reg.paymentStatus}
                            </span>
                            {reg.checkedIn ? (
                              <span style={{ background: '#FEE2E2', color: '#991B1B', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                ⛔ Scanned (Used)
                              </span>
                            ) : !reg.seminarId ? (
                              <span style={{ background: '#FEF3C7', color: '#92400E', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                ⚠️ Event Over
                              </span>
                            ) : (
                              <span style={{ background: '#D1FAE5', color: '#065F46', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                ✓ Verified
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      
                      {/* QR Code Block - Clickable to open enlarged QR on website */}
                      <div 
                        onClick={() => setQrModalTicket(reg)}
                        title="Click to view large QR code"
                        style={{ 
                          background: 'white', 
                          padding: '0.5rem', 
                          borderRadius: '8px', 
                          border: reg.checkedIn ? '1px solid #FCA5A5' : '1px solid #E5E7EB', 
                          display: 'flex', 
                          flexDirection: 'column', 
                          alignItems: 'center', 
                          justifyContent: 'center',
                          cursor: 'pointer',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.05)',
                          transition: 'transform 0.15s'
                        }}
                      >
                        <QRCodeCanvas 
                          value={`${typeof window !== 'undefined' ? window.location.origin : ''}/ticket/${reg.ticketNumber}`} 
                          size={64} 
                          bgColor={"#ffffff"}
                          fgColor={"#000000"}
                          level={"Q"}
                          includeMargin={false}
                        />
                        <span style={{ 
                          fontSize: '0.65rem', 
                          color: reg.checkedIn ? '#DC2626' : '#4F46E5', 
                          fontWeight: '700', 
                          marginTop: '0.3rem' 
                        }}>
                          {reg.checkedIn ? '⛔ Used' : '📱 Show QR'}
                        </span>
                      </div>
                    </div>
                    
                    <div className={styles.cardBody}>
                      <h4 style={{margin: '0 0 0.5rem 0', color: '#111827', fontSize: '1.2rem'}}>{reg.seminarId?.title || 'Workshop Session'}</h4>
                      
                      <div style={{ padding: '1rem', background: '#F9FAFB', borderRadius: '8px', marginBottom: '1rem', border: '1px dashed #D1D5DB' }}>
                        <div style={{ fontSize: '0.85rem', color: '#6B7280', marginBottom: '0.25rem' }}>VENUE LOCATION</div>
                        <div style={{ fontWeight: '500', color: '#111827' }}>📍 {reg.seminarId?.locationAddress || 'Venue details provided upon confirmation'}</div>
                      </div>

                      <div className={styles.paidContainer} style={{ background: reg.checkedIn ? '#FEF2F2' : '#ECFDF5', border: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div className={styles.paidBadge} style={{ color: reg.checkedIn ? '#DC2626' : '#059669' }}>
                          {reg.checkedIn ? '⛔ Ticket Already Scanned / Used' : `✓ Ticket Confirmed for ${reg.registrationData?.name}`}
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <button 
                            className="btn-accent" 
                            style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#4F46E5', color: 'white', border: 'none' }}
                            onClick={() => setQrModalTicket(reg)}
                          >
                            📱 View QR
                          </button>
                          <button 
                            className="btn-accent" 
                            style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#25D366', color: 'white' }}
                            onClick={() => handleShareWhatsApp(reg)}
                            disabled={sharingFor === reg._id}
                          >
                            {sharingFor === reg._id ? '⏳...' : '💬 WhatsApp'}
                          </button>
                          <button 
                            className="btn-accent" 
                            style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                            onClick={() => handleDownloadPDF(reg)}
                            disabled={generatingPdfFor === reg._id}
                          >
                            {generatingPdfFor === reg._id ? '⏳ Generating...' : '⬇ Download PDF'}
                          </button>
                          {reg.paymentStatus === 'Paid' && (
                            <button
                              onClick={() => handleOpenReviewModal('seminar', reg.seminarId?._id, reg.seminarId?.title)}
                              className="btn-accent"
                              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#F3E8FF', color: '#6B21A8', border: '1px solid #D8B4FE', cursor: 'pointer' }}
                            >
                              <span>⭐</span> {getExistingReview('seminar', reg.seminarId?._id) ? 'Edit Review' : 'Add Review'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* My Reviews Tab */}
        {activeTab === 'reviews' && (
          <div className={styles.section}>
            <div className={styles.headerRow}>
              <div>
                <h2>My Reviews & Testimonials</h2>
                <p style={{ margin: '0.25rem 0 0 0', color: '#6B7280', fontSize: '0.9rem' }}>
                  Manage and edit all the ratings and feedback you have submitted across books, workshops, seminars, and mentorship.
                </p>
              </div>
              {verifiedItems.canReviewPlatform && (
                <button
                  onClick={() => handleOpenReviewModal('platform', null, 'Avinash Gore Platform & Mentorship')}
                  className="btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}
                >
                  <span>★</span> {getExistingReview('platform', null) ? 'Edit Platform Review' : 'Write Platform Review'}
                </button>
              )}
            </div>

            {myReviews.length === 0 ? (
              <div className={styles.emptyState}>
                <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>✍️</div>
                <h3 style={{ margin: '0 0 0.5rem 0', color: '#111827' }}>No reviews submitted yet</h3>
                <p style={{ maxWidth: '500px', margin: '0 auto', color: '#6B7280' }}>
                  Once you purchase a book, register for a workshop, attend a seminar, or complete a consultation, you can share your verified review here!
                </p>
              </div>
            ) : (
              <div className={styles.grid}>
                {myReviews.map(rev => (
                  <div key={rev._id} className={styles.card} style={{ borderLeft: '4px solid #7942B5' }}>
                    <div className={styles.cardHeader} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem', borderBottom: '1px solid #E5E7EB', paddingBottom: '0.75rem' }}>
                      <div>
                        <span style={{
                          fontSize: '0.75rem',
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          padding: '0.2rem 0.55rem',
                          borderRadius: '4px',
                          background: rev.itemType === 'book' ? '#EEF2FF' : rev.itemType === 'webinar' ? '#ECFDF5' : rev.itemType === 'seminar' ? '#FEF3C7' : '#F3E8FF',
                          color: rev.itemType === 'book' ? '#4F46E5' : rev.itemType === 'webinar' ? '#059669' : rev.itemType === 'seminar' ? '#D97706' : '#7942B5',
                          display: 'inline-block',
                          marginBottom: '0.35rem'
                        }}>
                          {rev.itemType === 'book' ? 'Book Review' : rev.itemType === 'webinar' ? 'Workshop Review' : rev.itemType === 'seminar' ? 'Seminar Review' : 'Mentorship Review'}
                        </span>
                        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#111827' }}>{rev.itemTitle}</h3>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <StarRating rating={rev.rating} readOnly={true} size={16} />
                        <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: '0.2rem' }}>
                          {new Date(rev.updatedAt || rev.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>

                    <div className={styles.cardBody}>
                      <ReadMoreText
                        text={rev.comment}
                        lines={4}
                        style={{ margin: '0 0 1.25rem 0', color: '#374151', fontSize: '0.95rem', lineHeight: '1.6' }}
                      />

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #F3F4F6', paddingTop: '0.75rem' }}>
                        <span style={{ fontSize: '0.75rem', color: '#059669', background: '#ECFDF5', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: '600' }}>
                          ✓ Published & Verified
                        </span>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            onClick={() => handleOpenReviewModal(rev.itemType, rev.itemId, rev.itemTitle)}
                            className="btn-accent"
                            style={{ padding: '0.35rem 0.85rem', fontSize: '0.8rem', cursor: 'pointer' }}
                          >
                            ✏️ Edit
                          </button>
                          <button
                            onClick={() => handleDeleteReview(rev._id)}
                            style={{
                              padding: '0.35rem 0.85rem',
                              fontSize: '0.8rem',
                              background: '#FEF2F2',
                              color: '#DC2626',
                              border: '1px solid #FCA5A5',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontWeight: '600'
                            }}
                          >
                            🗑️ Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Review Modal Dialog */}
        <ReviewModal
          isOpen={reviewModalOpen}
          onClose={() => setReviewModalOpen(false)}
          item={reviewModalItem}
          initialReview={reviewModalInitial}
          onSuccess={handleReviewSuccess}
        />

        {/* Signed Mentorship Agreement Viewer */}
        <MentorshipAgreementModal
          isOpen={Boolean(signedAgreementToView)}
          onClose={() => setSignedAgreementToView(null)}
          mode="view"
          agreementData={signedAgreementToView}
        />

        {/* E-Book Reader Modal */}
        {readerModal.isOpen && (
          <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.85)', zIndex: 9999,
            display: 'flex', flexDirection: 'column', padding: '1rem'
          }}>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '0.75rem 1.25rem', background: '#1F2937', borderRadius: '8px 8px 0 0',
              color: '#FFFFFF', flexWrap: 'wrap', gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                <span style={{ fontSize: '1.25rem' }}>📖</span>
                <strong style={{ fontSize: '1rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '300px' }}>
                  {readerModal.title || 'E-Book Reader'}
                </strong>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <a 
                  href={readerModal.url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  style={{ background: '#374151', color: '#F3F4F6', padding: '0.45rem 0.85rem', borderRadius: '6px', fontSize: '0.85rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  ↗ New Tab
                </a>
                <a 
                  href={`${readerModal.url}${readerModal.url.includes('?') ? '&' : '?'}download=true`} 
                  download
                  style={{ background: '#4F46E5', color: '#FFFFFF', padding: '0.45rem 0.85rem', borderRadius: '6px', fontSize: '0.85rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: '500' }}
                >
                  ⬇ Download
                </a>
                <button 
                  type="button"
                  onClick={() => setReaderModal({ isOpen: false, url: '', title: '' })}
                  style={{ background: '#DC2626', color: '#FFFFFF', border: 'none', padding: '0.45rem 0.85rem', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.85rem' }}
                >
                  ✕ Close
                </button>
              </div>
            </div>
            <div style={{ flex: 1, background: '#FFFFFF', borderRadius: '0 0 8px 8px', overflow: 'hidden' }}>
              <iframe 
                src={readerModal.url} 
                style={{ width: '100%', height: '100%', border: 'none' }}
                title={readerModal.title || "E-Book Reader"}
              />
            </div>
          </div>
        )}

        {/* Website QR Ticket Modal */}
        {qrModalTicket && (
          <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)', zIndex: 9999,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
          }}>
            <div style={{
              background: '#FFFFFF', borderRadius: '20px', maxWidth: '420px', width: '100%',
              overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              border: '1px solid #E2E8F0', textAlign: 'center'
            }}>
              {/* Modal Header */}
              <div style={{
                background: qrModalTicket.checkedIn ? '#FEF2F2' : !qrModalTicket.seminarId ? '#FFFBEB' : '#ECFDF5',
                padding: '1.25rem', borderBottom: '1px dashed #CBD5E1', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
              }}>
                <div style={{ textAlign: 'left' }}>
                  <div style={{
                    fontSize: '0.75rem', fontWeight: '800', letterSpacing: '1px', textTransform: 'uppercase',
                    color: qrModalTicket.checkedIn ? '#DC2626' : !qrModalTicket.seminarId ? '#D97706' : '#059669'
                  }}>
                    {qrModalTicket.checkedIn ? '⛔ TICKET ALREADY SCANNED / USED' : !qrModalTicket.seminarId ? '⚠️ EVENT OVER / DELETED' : '✅ VERIFIED PASS'}
                  </div>
                  <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#1E293B', marginTop: '0.2rem' }}>
                    VIP Workshop Pass
                  </div>
                </div>
                <button 
                  onClick={() => setQrModalTicket(null)}
                  style={{ background: 'none', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#64748B', padding: '0.25rem 0.5rem', lineHeight: 1 }}
                >
                  ✕
                </button>
              </div>

              {/* QR Canvas Display */}
              <div style={{ padding: '1.75rem 1.5rem 1.25rem 1.5rem', background: '#F8FAFC', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{
                  position: 'relative', background: '#FFFFFF', padding: '1rem', borderRadius: '16px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.06)', border: '1px solid #E2E8F0', display: 'inline-block'
                }}>
                  <QRCodeCanvas 
                    value={`${typeof window !== 'undefined' ? window.location.origin : ''}/ticket/${qrModalTicket.ticketNumber}`}
                    size={220}
                    bgColor={"#ffffff"}
                    fgColor={"#000000"}
                    level={"Q"}
                    includeMargin={true}
                  />
                  {qrModalTicket.checkedIn && (
                    <div style={{
                      position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%) rotate(-18deg)',
                      background: 'rgba(220, 38, 38, 0.92)', color: 'white', padding: '0.4rem 1.2rem',
                      borderRadius: '8px', fontSize: '1.1rem', fontWeight: '900', letterSpacing: '2px',
                      border: '3px solid white', boxShadow: '0 4px 10px rgba(0,0,0,0.3)', pointerEvents: 'none', whiteSpace: 'nowrap'
                    }}>
                      USED / SCANNED
                    </div>
                  )}
                  {!qrModalTicket.seminarId && (
                    <div style={{
                      position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%) rotate(-18deg)',
                      background: 'rgba(217, 119, 6, 0.92)', color: 'white', padding: '0.4rem 1.2rem',
                      borderRadius: '8px', fontSize: '1.1rem', fontWeight: '900', letterSpacing: '2px',
                      border: '3px solid white', boxShadow: '0 4px 10px rgba(0,0,0,0.3)', pointerEvents: 'none', whiteSpace: 'nowrap'
                    }}>
                      EVENT OVER
                    </div>
                  )}
                </div>

                <div style={{
                  marginTop: '1rem', fontFamily: 'monospace', fontSize: '1.2rem', fontWeight: '800',
                  letterSpacing: '2px', color: '#1E293B', background: '#FFFFFF', padding: '0.35rem 1rem',
                  borderRadius: '8px', border: '1px solid #E2E8F0'
                }}>
                  {qrModalTicket.ticketNumber}
                </div>

                <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: '#64748B' }}>
                  {qrModalTicket.checkedIn 
                    ? '⚠️ This ticket was already scanned. Duplicate entry will be rejected.' 
                    : '📱 Present this QR Code at the registration desk for check-in.'}
                </div>
              </div>

              {/* Ticket Info */}
              <div style={{ padding: '1.25rem 1.5rem', textAlign: 'left', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.8rem', color: '#64748B', textTransform: 'uppercase', fontWeight: '700' }}>Attendee</div>
                <div style={{ fontSize: '1.05rem', fontWeight: '700', color: '#1E293B', marginBottom: '0.75rem' }}>
                  {qrModalTicket.registrationData?.name}
                </div>

                <div style={{ fontSize: '0.8rem', color: '#64748B', textTransform: 'uppercase', fontWeight: '700' }}>Workshop / Seminar</div>
                <div style={{ fontSize: '0.95rem', fontWeight: '600', color: '#1E293B', marginBottom: '0.75rem' }}>
                  {qrModalTicket.seminarId?.title || 'Workshop Session'}
                </div>

                {qrModalTicket.seminarId?.locationAddress && (
                  <>
                    <div style={{ fontSize: '0.8rem', color: '#64748B', textTransform: 'uppercase', fontWeight: '700' }}>Venue</div>
                    <div style={{ fontSize: '0.85rem', color: '#334155' }}>
                      📍 {qrModalTicket.seminarId.locationAddress}
                    </div>
                  </>
                )}
              </div>

              {/* Modal Actions */}
              <div style={{ padding: '1rem 1.5rem 1.5rem 1.5rem', background: '#F8FAFC', borderTop: '1px solid #E2E8F0', display: 'flex', gap: '0.75rem' }}>
                <Link 
                  href={`/ticket/${qrModalTicket.ticketNumber}`}
                  target="_blank"
                  style={{
                    flex: 1, padding: '0.75rem', background: '#4F46E5', color: '#FFFFFF',
                    borderRadius: '8px', textDecoration: 'none', fontWeight: '700', fontSize: '0.9rem',
                    textAlign: 'center'
                  }}
                >
                  Open Ticket Page ↗
                </Link>
                <button 
                  onClick={() => {
                    const t = qrModalTicket;
                    setQrModalTicket(null);
                    handleDownloadPDF(t);
                  }}
                  style={{
                    padding: '0.75rem 1rem', background: '#FFFFFF', color: '#1E293B',
                    borderRadius: '8px', border: '1px solid #CBD5E1', fontWeight: '600', fontSize: '0.9rem',
                    cursor: 'pointer'
                  }}
                >
                  ⬇ PDF
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Hidden Components for PDF Rendering */}
        <div style={{ position: 'fixed', top: 0, left: 0, pointerEvents: 'none', zIndex: -100 }}>
          <TicketPDF ticket={pdfTicketData} ticketRef={ticketRef} />
          <InvoicePDF invoiceData={invoiceData} invoiceRef={invoiceRef} />
          {careerPdfData && (
            <CareerReportPDF 
              assessment={careerPdfData.assessment} 
              results={careerPdfData.results} 
              reportRef={careerReportRef} 
            />
          )}
        </div>
      </div>
    </main>
  );
}
