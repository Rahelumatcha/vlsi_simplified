import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Send, CheckCircle2, ShieldCheck, LogOut } from 'lucide-react';
import { Button } from './Button';
import { GOOGLE_CLIENT_ID } from '../../config';
import { useToast } from '../../contexts/ToastContext';
import { emailService } from '../../services/emailService';

let activeCredentialCallback = null;
let gsiInitializedForClientId = null;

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

export const GoogleContactForm = ({ twoColumnGrid = false }) => {
  const { showSuccess, showError } = useToast();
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
    activeCredentialCallback = handleGoogleCredentialResponse;
    return () => {
      if (activeCredentialCallback === handleGoogleCredentialResponse) {
        activeCredentialCallback = null;
      }
    };
  }, [handleGoogleCredentialResponse]);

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

      if (gsiInitializedForClientId !== GOOGLE_CLIENT_ID) {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (activeCredentialCallback) {
              activeCredentialCallback(response);
            }
          }
        });
        gsiInitializedForClientId = GOOGLE_CLIENT_ID;
      }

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
  }, [googleUser]);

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

  const inputStyle = (isDisabledField) => ({
    width: '100%',
    padding: twoColumnGrid ? '10px 12px' : '10px 14px',
    borderRadius: '8px',
    border: '1.5px solid #cbd5e1',
    outline: 'none',
    backgroundColor: isDisabledField ? '#f8fafc' : '#ffffff'
  });

  if (submitted && googleUser) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
          padding: '40px 16px',
          gap: '16px',
          backgroundColor: twoColumnGrid ? '#f0f9ff' : 'transparent',
          borderRadius: twoColumnGrid ? '16px' : 0,
          border: twoColumnGrid ? '1px solid #bae6fd' : 'none'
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
        <p style={{ color: '#475569', fontSize: '0.925rem', maxWidth: '360px', margin: 0 }}>
          Thank you for reaching out. The trainer will review your message and reply via email shortly.
        </p>
        <Button variant="outline" size="sm" onClick={() => setSubmitted(false)}>
          Send Another Message
        </Button>
      </div>
    );
  }

  const nameField = (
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
        style={inputStyle(!googleUser || sending)}
      />
    </div>
  );

  const emailField = (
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
          ...inputStyle(true),
          color: '#475569',
          cursor: 'not-allowed'
        }}
      />
    </div>
  );

  const phoneField = (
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
        style={inputStyle(!googleUser || sending)}
      />
    </div>
  );

  const subjectField = (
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
        style={inputStyle(!googleUser || sending)}
      />
    </div>
  );

  const gridRowStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',
    gap: '12px'
  };

  return (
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

          {twoColumnGrid ? (
            <>
              <div style={gridRowStyle}>
                {nameField}
                {emailField}
              </div>
              <div style={gridRowStyle}>
                {phoneField}
                {subjectField}
              </div>
            </>
          ) : (
            <>
              {nameField}
              {emailField}
              {phoneField}
              {subjectField}
            </>
          )}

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
                ...inputStyle(!googleUser || sending),
                resize: 'vertical'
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
            style={{ marginTop: '8px', alignSelf: twoColumnGrid ? 'flex-start' : 'stretch' }}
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
              Prefer instant messaging? Use WhatsApp or Email directly.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
