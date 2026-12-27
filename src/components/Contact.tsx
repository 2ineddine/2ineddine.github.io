import React, { useState } from 'react';
import '../assets/styles/Contact.scss';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CopyEmail from './CopyEmail';
import { EMAIL, FORM_TO, TRACK_URL } from '../data/site';
import TextField from '@mui/material/TextField';
import { trackEvent } from '../lib/tracking';

// MUI's autofill-detection keyframes are declared once in Contact.scss instead of being injected by each field: every
// injected copy made the browser restyle the whole page at the moment the form mounted (a visible stall on the way here).
const FIELD_INPUT = { disableInjectingGlobalStyles: true };

function Contact({ language = 'en' }: { language?: 'en' | 'fr' }) {
  const isFrench = language === 'fr';

  const copy = isFrench ? {
    title: 'Contact',
    description: 'Pour un poste en data science ou en IA, ou une question sur un projet : écrivez-moi, je réponds rapidement.',
    name: 'Votre nom',
    namePlaceholder: 'Comment vous appelez-vous ?',
    email: 'Email / Téléphone',
    emailPlaceholder: 'Comment puis-je vous joindre ?',
    message: 'Message',
    messagePlaceholder: 'Envoyez-moi vos demandes ou questions',
    send: 'Envoyer',
    sending: 'Envoi…',
    nameError: 'Veuillez saisir votre nom',
    emailError: 'Veuillez saisir votre email ou votre numéro',
    messageError: 'Veuillez saisir votre message',
    success: 'Votre message a été envoyé.',
    failure: `Le message n’a pas pu être envoyé. Écrivez-moi directement à ${EMAIL}.`,
  } : {
    title: 'Contact',
    description: 'For a data science or AI role, or a question about one of my projects: write to me, I reply quickly.',
    name: 'Your Name',
    namePlaceholder: 'What\'s your name?',
    email: 'Email / Phone',
    emailPlaceholder: 'How can I reach you?',
    message: 'Message',
    messagePlaceholder: 'Send me any inquiries or questions',
    send: 'Send',
    sending: 'Sending…',
    nameError: 'Please enter your name',
    emailError: 'Please enter your email or phone number',
    messageError: 'Please enter the message',
    success: 'Your message has been sent.',
    failure: `Your message couldn’t be sent. Please write to me directly at ${EMAIL}.`,
  };

  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [message, setMessage] = useState<string>('');

  const [nameError, setNameError] = useState<boolean>(false);
  const [emailError, setEmailError] = useState<boolean>(false);
  const [messageError, setMessageError] = useState<boolean>(false);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [sending, setSending] = useState(false);
  const [website, setWebsite] = useState('');   // hidden field: only spam bots fill it

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    setNameError(trimmedName === '');
    setEmailError(trimmedEmail === '');
    setMessageError(trimmedMessage === '');

    if (trimmedName === '' || trimmedEmail === '' || trimmedMessage === '') {
      return;
    }

    if (sending) return;
    setSending(true);
    setStatus(null);
    const msg = { name: trimmedName, contact: trimmedEmail, message: trimmedMessage };

    // 1) Google Apps Script (emails the message to the inbox; answers {"ok":true} only once it is sent).
    // 2) If that fails, FormSubmit. Each attempt is capped so the visitor never waits for minutes.
    const withTimeout = async (url: string, init: RequestInit, ms: number) => {
      const ctl = new AbortController();
      const timer = window.setTimeout(() => ctl.abort(), ms);
      try { return await fetch(url, { ...init, signal: ctl.signal }); } finally { window.clearTimeout(timer); }
    };
    const viaScript = async () => {
      if (!TRACK_URL) return false;
      // text/plain body = "simple" request: no CORS preflight, which Apps Script can't answer.
      const r = await withTimeout(TRACK_URL, { method: 'POST', body: JSON.stringify({ kind: 'message', lang: language, website, ...msg }) }, 20000);
      const result = await r.json().catch(() => ({}));
      return r.ok && result.ok === true;
    };
    const viaFormSubmit = async () => {
      const r = await withTimeout(`https://formsubmit.co/ajax/${FORM_TO}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: trimmedName, email: trimmedEmail, message: trimmedMessage,
          _subject: 'New message from portfolio', _captcha: 'false', _template: 'table', _honey: website,
        }),
      }, 20000);
      // FormSubmit answers 200 even when it refuses a message (e.g. address not activated yet), so check the body too.
      const result = await r.json().catch(() => ({}));
      return r.ok && String(result.success) === 'true';
    };

    try {
      const sent = (await viaScript().catch(() => false)) || (await viaFormSubmit().catch(() => false));
      if (!sent) throw new Error('not delivered');

      setStatus({ text: copy.success, ok: true });
      trackEvent('contact');
      setName('');
      setEmail('');
      setMessage('');
      setNameError(false);
      setEmailError(false);
      setMessageError(false);
    } catch (error) {
      setStatus({ text: copy.failure, ok: false });
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <div className="items-container">
        <div className="contact_wrapper">
          <h1>{copy.title}</h1>
          <p>{copy.description}</p>
          <CopyEmail language={language} className="in-contact" />
          <Box
            component="form"
            noValidate
            autoComplete="off"
            className='contact-form'
            onSubmit={handleSubmit}
          >
            <div className='form-flex'>
              <TextField
                required
                name="name"
                InputProps={FIELD_INPUT}
                id="outlined-required"
                label={copy.name}
                placeholder={copy.namePlaceholder}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                error={nameError}
                helperText={nameError ? copy.nameError : ""}
              />
              <TextField
                required
                name="email"
                InputProps={FIELD_INPUT}
                id="outlined-required"
                label={copy.email}
                placeholder={copy.emailPlaceholder}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
                error={emailError}
                helperText={emailError ? copy.emailError : ""}
              />
            </div>
            <TextField
              required
              name="message"
              InputProps={FIELD_INPUT}
              id="outlined-multiline-static"
              label={copy.message}
              placeholder={copy.messagePlaceholder}
              multiline
              rows={10}
              className="body-form"
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
              }}
              error={messageError}
              helperText={messageError ? copy.messageError : ""}
            />
            <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1} autoComplete="off" aria-hidden="true"
              style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
            <Button type="submit" variant="contained" disabled={sending} aria-busy={sending}>
              {sending ? copy.sending : copy.send}
            </Button>
            {status ? <p role="status" style={{ marginTop: '12px', color: status.ok ? '#3ad77b' : '#ff6b6b' }}>{status.text}</p> : null}
          </Box>
        </div>
      </div>
    </div>
  );
}

export default Contact;