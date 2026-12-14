import React, { useState } from 'react';
import '../assets/styles/Contact.scss';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import SendIcon from '@mui/icons-material/Send';
import CopyEmail from './CopyEmail';
import { EMAIL, FORM_TO } from '../data/site';
import TextField from '@mui/material/TextField';
import { trackEvent } from '../lib/tracking';
import Accent from "./Accent";

function Contact({ language = 'en' }: { language?: 'en' | 'fr' }) {
  const isFrench = language === 'fr';

  const copy = isFrench ? {
    title: 'Me contacter',
    description: 'Pour un poste en data science ou en IA, ou une question sur un projet : écrivez-moi, je réponds rapidement.',
    name: 'Votre nom',
    namePlaceholder: 'Comment vous appelez-vous ?',
    email: 'Email / Téléphone',
    emailPlaceholder: 'Comment puis-je vous joindre ?',
    message: 'Message',
    messagePlaceholder: 'Envoyez-moi vos demandes ou questions',
    send: 'Envoyer',
    nameError: 'Veuillez saisir votre nom',
    emailError: 'Veuillez saisir votre email ou votre numéro',
    messageError: 'Veuillez saisir votre message',
    success: 'Votre message a été envoyé.',
    failure: `Le message n’a pas pu être envoyé. Écrivez-moi directement à ${EMAIL}.`,
  } : {
    title: 'Get in touch',
    description: 'For a data science or AI role, or a question about one of my projects: write to me, I reply quickly.',
    name: 'Your Name',
    namePlaceholder: 'What\'s your name?',
    email: 'Email / Phone',
    emailPlaceholder: 'How can I reach you?',
    message: 'Message',
    messagePlaceholder: 'Send me any inquiries or questions',
    send: 'Send',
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

    try {
      const response = await fetch(`https://formsubmit.co/ajax/${FORM_TO}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          message: trimmedMessage,
          _subject: 'New message from portfolio',
          _captcha: 'false',
          _template: 'table',
        }),
      });

      // FormSubmit answers 200 even when it refuses a message (e.g. address not activated yet), so check the body too.
      const result = await response.json().catch(() => ({}));
      if (!response.ok || String(result.success) !== 'true') {
        throw new Error(result.message || 'FormSubmit request failed');
      }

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
    }
  };

  return (
    <div>
      <div className="items-container">
        <div className="contact_wrapper">
          <h1><Accent>{copy.title}</Accent></h1>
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
            <Button type="submit" variant="contained" endIcon={<SendIcon />}>
              {copy.send}
            </Button>
            {status ? <p role="status" style={{ marginTop: '12px', color: status.ok ? '#3ad77b' : '#ff6b6b' }}>{status.text}</p> : null}
          </Box>
        </div>
      </div>
    </div>
  );
}

export default Contact;