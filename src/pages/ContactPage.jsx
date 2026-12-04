import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Mail, Youtube, Linkedin, Send, MessageCircle, CheckCircle2, ShieldCheck, LogOut } from 'lucide-react';
import { Button } from '../components/common/Button';
import { ScrollReveal } from '../components/common/ScrollReveal';
import { APP_CONFIG, GOOGLE_CLIENT_ID } from '../config';
import { useToast } from '../contexts/ToastContext';
import { portfolioService } from '../services/portfolioService';
import { publicDataService } from '../services/publicDataService';
import { emailService } from '../services/emailService';

const decodeGoogleJwt = (token) => {
  const parts = token.split('.');
  if (parts.length < 2) {
    throw new Error('Invalid Google ID token format.');
  }
  const base64Url = parts[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const jsonPayload = new TextDecoder().decode(bytes);
  return JSON.parse(jsonPayload);
};

export const ContactPage = () => {
  const { showSuccess, showError } = useToast();
  const [profile, setProfile] = useState(() => publicDataService.getCachedTrainer());
  const [googleUser, setGoogleUser] = useState(null);
  const [gsiError, setGsiError] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  });
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const formRef = useRef(null);
  const googleButtonRef = useRef(null);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await portfolioService.getTrainerProfile();
        if (data) setProfile(data);
      } catch (err) {
        console.error('Failed to load profile in contact page:', err);
      }
    };
    fetchProfile();
  }, []);

  const handleGoogleCredentialResponse = useCallback(
    (response) => {
      try {
        if (!response?.credential) {
          throw new Error('Missing Google credential.');
        }
        const payload = decodeGoogleJwt(response.credential);
        const user = {
          name: payload.name || '',
          email: payload.email || '',
          picture: payload.picture || ''
        };
        if (!user.email) {
          throw new Error('Google account email was not returned.');
        }
        setGoogleUser(user);
        setGsiError('');
        setFormData((prev) => ({
          ...prev,
          name: user.name || prev.name,
          email: user.email
        }));
        showSuccess(`Signed in with Google as ${user.email}`);
      } catch (err) {
        console.error('Google Sign-In decode error:', err);
        setGsiError('Unable to verify your Google sign-in. Please try again.');
        showError('Unable to verify your Google sign-in. Please try again.');
      }
    },
    [showError, showSuccess]
  );

  useEffect(() => {
    if (googleUser || !GOOGLE_CLIENT_ID) {
      return;
    }

    let isCancelled = false;
    let pollTimer = null;

    const renderGoogleButton = () => {
      if (isCancelled || !googleButtonRef.current || !window.google?.accounts?.id) {
        return false;
      }

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredentialResponse
      });

      googleButtonRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: 280
      });

      return true;
    };

    if (!renderGoogleButton()) {
      let attempts = 0;
      pollTimer = window.setInterval(() => {
        attempts += 1;
        if (renderGoogleButton()) {
          window.clearInterval(pollTimer);
        } else if (attempts >= 50) {
          window.clearInterval(pollTimer);
          if (!isCancelled) {
            setGsiError('Google Sign-In script failed to load. Please refresh the page or check your connection.');
          }
        }
      }, 150);
    }

    return () => {
      isCancelled = true;
      if (pollTimer) {
        window.clearInterval(pollTimer);
      }
    };
  }, [googleUser, handleGoogleCredentialResponse]);

  const handleGoogleSignOut = () => {
    try {
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // Ignore if GSI script is not loaded
    }
    setGoogleUser(null);
    setSubmitted(false);
    setErrorMessage('');
    setFormData({ name: '', email: '', phone: '', subject: '', message: '' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!googleUser) {
      showError('Please sign in with Google before sending a message.');
      return;
    }

    const name = formData.name.trim();
    const email = (googleUser.email || formData.email).trim();
    const message = formData.message.trim();

    if (!name) {
      showError('Please enter your full name.');
      return;
    }
    if (!email) {
      showError('Please enter your email address.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      showError('Please enter a valid email address.');
      return;
    }
    if (!message) {
      showError('Please enter your message.');
      return;
    }

    setSending(true);
    setErrorMessage('');

    try {
      const formEl = formRef.current || e.currentTarget;
      await emailService.sendContactForm(formEl);
      setSubmitted(true);
      showSuccess('Thank you! Your message has been sent successfully.');
      setFormData({
        name: googleUser.name || '',
        email: googleUser.email || '',
        phone: '',
        subject: '',
        message: ''
      });
    } catch (err) {
      console.error('EmailJS submission error:', err);
      const errorMsg =
        err?.text ||
        err?.message ||
        'Failed to send message. Please try again or reach out directly on WhatsApp.';
      setErrorMessage(errorMsg);
      showError(errorMsg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container">
        {/* Header */}
        <ScrollReveal direction="up">
          <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 48px' }}>
            <span
              style={{
                fontSize: '0.85rem',
                fontWeight: 700,
                color: '#0ea5e9',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                display: 'block',
                marginBottom: '6px'
              }}
            >
              LET'S CONNECT
            </span>
            <h1 className="heading-section" style={{ color: '#0f172a', margin: '0 0 10px' }}>
              Get in Touch with the Trainer
            </h1>
            <p style={{ color: '#475569', fontSize: '1rem', lineHeight: 1.6 }}>
              Have a question about VLSI tutorials, upcoming workshops, curriculum guidance, or collaborations? Send a message below or chat directly on WhatsApp.
            </p>
          </div>
        </ScrollReveal>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
            gap: 'clamp(24px, 4vw, 40px)',
            maxWidth: '1050px',
            margin: '0 auto'
          }}
        >
          {/* Contact Details Card (Sky Blue & White) */}
          <ScrollReveal direction="left">
            <div
              style={{
                backgroundColor: '#f8fcff',
                borderRadius: '20px',
                padding: 'clamp(20px, 4vw, 40px)',
                border: '1.5px solid #e0f2fe',
                boxShadow: '0 4px 18px rgba(14, 165, 233, 0.05)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                height: '100%'
              }}
            >
            <div>
              <h3 style={{ fontSize: '1.35rem', fontWeight: 800, marginBottom: '12px', color: '#0f172a' }}>
                Contact Channels
              </h3>
              <p style={{ color: '#475569', fontSize: '0.925rem', lineHeight: 1.6, marginBottom: '28px' }}>
                Fastest response is via WhatsApp. You can also connect through email or YouTube community discussions.
              </p>

              {/* WhatsApp Highlight Box */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  backgroundColor: '#f0fdf4',
                  border: '1.5px solid #bbf7d0',
                  marginBottom: '28px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <MessageCircle size={22} color="#16a34a" />
                  <div>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#166534', display: 'block' }}>
                      Chat on WhatsApp (+91 8143286575)
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#15803d' }}>Instant query response</span>
                  </div>
                </div>

                <a
                  href={APP_CONFIG.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ textDecoration: 'none' }}
                >
                  <button
                    style={{
                      padding: '7px 14px',
                      backgroundColor: '#25D366',
                      color: '#ffffff',
                      borderRadius: '8px',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer'
                    }}
                  >
                    Open WhatsApp
                  </button>
                </a>
              </div>

              {/* Direct Links List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      backgroundColor: '#f0fdf4',
                      color: '#16a34a',
                      border: '1px solid #bbf7d0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <MessageCircle size={18} />
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>
                      WhatsApp & Mobile
                    </span>
                    <a
                      href={APP_CONFIG.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#0f172a', fontWeight: 700, fontSize: '0.925rem' }}
                    >
                      +91 8143286575
                    </a>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      backgroundColor: '#f0f9ff',
                      color: '#0ea5e9',
                      border: '1px solid #bae6fd',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Mail size={18} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>
                      Email
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
                      <a
                        href="mailto:sanathrtldv@gmail.com"
                        style={{ color: '#0f172a', fontWeight: 700, fontSize: '0.925rem' }}
                      >
                        sanathrtldv@gmail.com
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText('sanathrtldv@gmail.com');
                          showSuccess('Copied sanathrtldv@gmail.com to clipboard!');
                        }}
                        style={{
                          padding: '2px 8px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          backgroundColor: '#f1f5f9',
                          color: '#334155',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer'
                        }}
                        title="Copy email to clipboard"
                      >
                        Copy
                      </button>
                      <a
                        href="https://mail.google.com/mail/?view=cm&fs=1&to=sanathrtldv@gmail.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '2px 8px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          backgroundColor: '#f0f9ff',
                          color: '#0284c7',
                          borderRadius: '6px',
                          border: '1px solid #bae6fd',
                          textDecoration: 'none'
                        }}
                        title="Compose directly in Gmail (browser)"
                      >
                        Open Gmail
                      </a>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      backgroundColor: '#fef2f2',
                      color: '#ff0000',
                      border: '1px solid #fecaca',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Youtube size={18} />
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>
                      YouTube Channel
                    </span>
                    <a
                      href={profile.youtube || APP_CONFIG.youtubeChannel}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#0f172a', fontWeight: 700, fontSize: '0.925rem' }}
                    >
                      {profile.youtube ? profile.youtube.replace(/^https?:\/\/(www\.)?/, '') : '@VLSI_Simlified'}
                    </a>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      backgroundColor: '#f0f9ff',
                      color: '#0ea5e9',
                      border: '1px solid #bae6fd',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Linkedin size={18} />
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>
                      LinkedIn
                    </span>
                    <a
                      href={profile.linkedin || APP_CONFIG.linkedinProfile}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#0f172a', fontWeight: 700, fontSize: '0.925rem' }}
                    >
                      {profile.linkedin ? profile.linkedin.replace(/^https?:\/\/(www\.)?/, '') : 'linkedin.com/in/vlsi-educator'}
                    </a>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ paddingTop: '24px', borderTop: '1px solid #e0f2fe', marginTop: '32px' }}>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Response time: Typically within 24 hours.
              </span>
            </div>
          </div>
        </ScrollReveal>

        {/* Form / Google Sign-In Gate Card (White Background) */}
        <ScrollReveal direction="right">
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              padding: 'clamp(20px, 4vw, 40px)',
              border: '1.5px solid #e0f2fe',
              boxShadow: '0 4px 18px rgba(14, 165, 233, 0.05)',
              height: '100%',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            {submitted && googleUser ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  textAlign: 'center',
                  padding: '40px 10px',
                  gap: '16px'
                }}
              >
                <div
                  style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                    color: '#10b981',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <CheckCircle2 size={32} />
                </div>
                <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  Message Sent Successfully!
                </h3>
                <p style={{ color: '#475569', fontSize: '0.925rem', maxWidth: '360px' }}>
                  Thank you for reaching out. The trainer will review your message and reply via email shortly.
                </p>
                <Button variant="outline" size="sm" onClick={() => setSubmitted(false)}>
                  Send Another Message
                </Button>
              </div>
            ) : (
              <div style={{ position: 'relative' }}>
                <div
                  aria-hidden={!googleUser}
                  style={
                    !googleUser
                      ? {
                          opacity: 0.52,
                          filter: 'blur(1px)',
                          pointerEvents: 'none',
                          userSelect: 'none'
                        }
                      : undefined
                  }
                >
                  <form ref={formRef} onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        flexWrap: 'wrap',
                        marginBottom: '4px'
                      }}
                    >
                      <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                        Send an Inquiry
                      </h3>
                      {googleUser && (
                        <button
                          type="button"
                          onClick={handleGoogleSignOut}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '4px 10px',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            color: '#475569',
                            backgroundColor: '#f1f5f9',
                            border: '1px solid #cbd5e1',
                            borderRadius: '8px',
                            cursor: 'pointer'
                          }}
                          title="Sign out of Google account"
                        >
                          <LogOut size={13} />
                          <span>Switch account</span>
                        </button>
                      )}
                    </div>

                    {googleUser && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          backgroundColor: '#f0f9ff',
                          border: '1px solid #bae6fd'
                        }}
                      >
                        {googleUser.picture && (
                          <img
                            src={googleUser.picture}
                            alt={googleUser.name || 'Google profile'}
                            referrerPolicy="no-referrer"
                            style={{ width: '32px', height: '32px', borderRadius: '50%', flexShrink: 0 }}
                          />
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <span style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {googleUser.name || 'Google User'}
                          </span>
                          <span style={{ display: 'block', fontSize: '0.75rem', color: '#0369a1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            Verified via Google: {googleUser.email}
                          </span>
                        </div>
                      </div>
                    )}

                    {errorMessage && (
                      <div
                        style={{
                          padding: '10px 14px',
                          backgroundColor: '#fef2f2',
                          border: '1.5px solid #fecaca',
                          borderRadius: '8px',
                          color: '#b91c1c',
                          fontSize: '0.85rem',
                          lineHeight: 1.5
                        }}
                      >
                        {errorMessage}
                      </div>
                    )}

                    <div>
                      <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                        Full Name *
                      </label>
                      <input
                        type="text"
                        name="name"
                        required
                        disabled={!googleUser || sending}
                        tabIndex={!googleUser ? -1 : undefined}
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="e.g. Rahul Verma"
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: '1.5px solid #cbd5e1',
                          outline: 'none',
                          backgroundColor: !googleUser || sending ? '#f8fafc' : '#ffffff'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                        Email Address *
                      </label>
                      <input
                        type="email"
                        name="email"
                        required
                        readOnly
                        disabled={!googleUser}
                        tabIndex={!googleUser ? -1 : undefined}
                        value={formData.email}
                        placeholder="rahul@domain.com"
                        title="Email is populated from your verified Google account"
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: '1.5px solid #cbd5e1',
                          outline: 'none',
                          backgroundColor: '#f8fafc',
                          color: '#475569',
                          cursor: 'not-allowed'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                        Phone Number (Optional)
                      </label>
                      <input
                        type="tel"
                        name="phone"
                        disabled={!googleUser || sending}
                        tabIndex={!googleUser ? -1 : undefined}
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+91..."
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: '1.5px solid #cbd5e1',
                          outline: 'none',
                          backgroundColor: !googleUser || sending ? '#f8fafc' : '#ffffff'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                        Subject
                      </label>
                      <input
                        type="text"
                        name="subject"
                        disabled={!googleUser || sending}
                        tabIndex={!googleUser ? -1 : undefined}
                        value={formData.subject}
                        onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                        placeholder="Course question, workshop inquiry..."
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: '1.5px solid #cbd5e1',
                          outline: 'none',
                          backgroundColor: !googleUser || sending ? '#f8fafc' : '#ffffff'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                        Message *
                      </label>
                      <textarea
                        name="message"
                        required
                        rows={4}
                        disabled={!googleUser || sending}
                        tabIndex={!googleUser ? -1 : undefined}
                        value={formData.message}
                        onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                        placeholder="Type your message here..."
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: '1.5px solid #cbd5e1',
                          outline: 'none',
                          resize: 'vertical',
                          backgroundColor: !googleUser || sending ? '#f8fafc' : '#ffffff'
                        }}
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      icon={Send}
                      loading={sending}
                      disabled={!googleUser || sending}
                      tabIndex={!googleUser ? -1 : undefined}
                      style={{ marginTop: '8px' }}
                    >
                      {sending ? 'Sending Message...' : 'Send Message'}
                    </Button>
                  </form>
                </div>

                {!googleUser && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: '-8px',
                      zIndex: 2,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '16px',
                      backgroundColor: 'rgba(248, 252, 255, 0.42)',
                      backdropFilter: 'blur(1.5px)',
                      WebkitBackdropFilter: 'blur(1.5px)',
                      borderRadius: '16px',
                      overflowY: 'auto'
                    }}
                  >
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '16px',
                        padding: 'clamp(20px, 3vw, 28px)',
                        border: '1.5px solid #bae6fd',
                        boxShadow: '0 12px 32px rgba(14, 165, 233, 0.14)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        textAlign: 'center',
                        gap: '14px',
                        width: '100%',
                        maxWidth: '360px'
                      }}
                    >
                      <div
                        style={{
                          width: '50px',
                          height: '50px',
                          borderRadius: '50%',
                          backgroundColor: '#f0f9ff',
                          border: '1.5px solid #bae6fd',
                          color: '#0284c7',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <ShieldCheck size={24} />
                      </div>
                      <div>
                        <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>
                          Sign in to open contact form
                        </h3>
                        <p style={{ color: '#475569', fontSize: '0.86rem', lineHeight: 1.5, margin: 0 }}>
                          Use your Google account to unlock the form and pre-fill your name and email.
                        </p>
                      </div>

                      {GOOGLE_CLIENT_ID ? (
                        <div
                          ref={googleButtonRef}
                          style={{
                            minHeight: '44px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginTop: '2px'
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            padding: '10px 14px',
                            backgroundColor: '#fffbeb',
                            border: '1.5px solid #fde68a',
                            borderRadius: '10px',
                            color: '#92400e',
                            fontSize: '0.82rem',
                            lineHeight: 1.5
                          }}
                        >
                          Google Sign-In is not configured yet. Add your Google OAuth Web Client ID as{' '}
                          <code>VITE_GOOGLE_CLIENT_ID</code> in <code>.env</code> and restart the dev server.
                        </div>
                      )}

                      {gsiError && (
                        <div
                          style={{
                            padding: '10px 14px',
                            backgroundColor: '#fef2f2',
                            border: '1.5px solid #fecaca',
                            borderRadius: '8px',
                            color: '#b91c1c',
                            fontSize: '0.82rem',
                            lineHeight: 1.5
                          }}
                        >
                          {gsiError}
                        </div>
                      )}

                      <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                        Prefer instant messaging? Use WhatsApp or Email on the left card.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </ScrollReveal>
      </div>
    </div>
  </div>
);
};
