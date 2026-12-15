import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { IDENTITY } from '@/config/identity';
import { getDictionary } from '@/i18n';
import { scrollToTarget } from '@/motion/lenisController';
import { setLocale, setVisualMode, useViewportState } from '@/motion/viewportStore';
import './ContactTerminal.css';

interface LogEntry {
  id: number;
  text: string;
  tone?: 'cmd' | 'accent' | 'normal';
  bootHint?: boolean;
}

function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

export default function ContactTerminal() {
  const { locale } = useViewportState();
  const dict = getDictionary(locale);

  const [cmdInput, setCmdInput] = useState('');
  const [history, setHistory] = useState<LogEntry[]>([
    { id: 1, text: `${IDENTITY.handle} // PGP KEY ID ${IDENTITY.pgpKeyId}`, tone: 'accent' },
    { id: 2, text: '', tone: 'normal', bootHint: true },
  ]);
  const [pgpCopied, setPgpCopied] = useState(false);
  const [fpVerified, setFpVerified] = useState(false);

  const [senderEmail, setSenderEmail] = useState('');
  const [signalBody, setSignalBody] = useState('');
  const [signalStatus, setSignalStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const cmdInputRef = useRef<HTMLInputElement | null>(null);
  const nextIdRef = useRef(3);

  const appendLog = useCallback((text: string, tone: LogEntry['tone'] = 'normal') => {
    const id = nextIdRef.current;
    nextIdRef.current += 1;
    setHistory((prev) => [...prev, { id, text, tone }]);
  }, []);

  // Global '/' or 'Ctrl+K' shortcut to focus terminal CLI
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onKeyDown = (ev: KeyboardEvent) => {
      if (document.body.dataset.lightboxOpen === 'true') return;
      if (isEditableElement(ev.target)) return;

      const isSlash = ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey;
      const isCtrlK = (ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k';

      if (isSlash || isCtrlK) {
        ev.preventDefault();
        scrollToTarget('#contact-terminal', '#terminal-cmd-input');
        cmdInputRef.current?.focus({ preventScroll: true });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCopyPgp = async () => {
    try {
      await navigator.clipboard?.writeText(IDENTITY.pgpPublicKeyBlock);
    } catch {
      // Clipboard may be unavailable in headless tests
    }
    setPgpCopied(true);
    appendLog(`${dict.terminal.copiedPgp} (${IDENTITY.pgpKeyId})`, 'accent');
    window.setTimeout(() => setPgpCopied(false), 2200);
  };

  const handleVerifyFingerprint = () => {
    setFpVerified(true);
    appendLog(`${dict.terminal.fpVerifiedMsg}: ${IDENTITY.pgpFingerprint}`, 'accent');
  };

  const executeCommand = async (raw: string) => {
    const cmd = raw.trim().toLowerCase();
    if (!cmd) return;

    appendLog(`> ${raw.trim()}`, 'cmd');

    if (cmd === 'help') {
      appendLog(dict.terminal.helpOutput);
      return;
    }
    if (cmd === 'clear') {
      setHistory([]);
      return;
    }
    if (cmd === 'copy pgp' || cmd === 'pgp') {
      await handleCopyPgp();
      return;
    }
    if (cmd === 'verify fingerprint' || cmd === 'verify') {
      handleVerifyFingerprint();
      return;
    }
    if (cmd === 'mode optic' || cmd === 'optic') {
      setVisualMode('optic');
      appendLog('SPECTRUM => OPTIC', 'accent');
      return;
    }
    if (cmd === 'mode forensic' || cmd === 'forensic') {
      setVisualMode('forensic');
      appendLog('SPECTRUM => FORENSIC', 'accent');
      return;
    }
    if (cmd === 'lang en' || cmd === 'en') {
      setLocale('en');
      appendLog('LOCALE => EN', 'accent');
      return;
    }
    if (cmd === 'lang vi' || cmd === 'vi') {
      setLocale('vi');
      appendLog('LOCALE => VI', 'accent');
      return;
    }

    appendLog(dict.terminal.unknownCmd);
  };

  const onCliSubmit = async (ev: SyntheticEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const val = cmdInput;
    setCmdInput('');
    await executeCommand(val);
  };

  const onSignalSubmit = async (ev: SyntheticEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (!signalBody.trim() || submitting) return;

    const isPlaceholder = IDENTITY.formEndpointPlaceholder.includes('YOUR_ENDPOINT_ID');
    if (isPlaceholder) {
      const subject = encodeURIComponent(`[OPTICAL VOID SIGNAL] from ${senderEmail || 'anonymous'}`);
      const body = encodeURIComponent(signalBody);
      if (typeof window !== 'undefined') {
        const mailtoUrl = `mailto:${IDENTITY.emailPlaceholder}?subject=${subject}&body=${body}`;
        const anchor = document.createElement('a');
        anchor.href = mailtoUrl;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }
      setSignalStatus(dict.terminal.signalMailtoFallback);
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch(IDENTITY.formEndpointPlaceholder, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: senderEmail, message: signalBody }),
      });
      setSignalStatus(resp.ok ? dict.terminal.signalSentNote : dict.terminal.signalMailtoFallback);
      if (resp.ok) {
        setSenderEmail('');
        setSignalBody('');
      }
    } catch {
      setSignalStatus(dict.terminal.signalMailtoFallback);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer id="contact-terminal" className="ov-terminal ov-shell" aria-label={dict.terminal.sectionTitle}>
      <header className="ov-section-header">
        <span className="ov-section-code">{dict.terminal.sectionCode}</span>
        <h2 className="ov-section-title">{dict.terminal.sectionTitle}</h2>
        <p className="ov-section-sub">{dict.terminal.shortcutTip}</p>
      </header>

      <div className="ov-terminal-grid">
        <div className="ov-cli-pane">
          <p className="ov-cli-tip">{dict.terminal.promptHint}</p>

          <div className="ov-cli-log" role="log" aria-live="polite" data-testid="terminal-log">
            {history.map((entry) => (
              <p
                key={entry.id}
                className={`ov-cli-line ${
                  entry.tone === 'cmd'
                    ? 'ov-cli-line--cmd'
                    : entry.tone === 'accent'
                      ? 'ov-cli-line--accent'
                      : ''
                }`}
              >
                {entry.bootHint ? dict.terminal.promptHint : entry.text}
              </p>
            ))}
          </div>

          <form onSubmit={onCliSubmit} className="ov-cli-form">
            <label htmlFor="terminal-cmd-input" className="ov-cli-prompt">
              404c0d3@void:~$
            </label>
            <input
              ref={cmdInputRef}
              id="terminal-cmd-input"
              type="text"
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              placeholder={dict.terminal.placeholderCmd}
              className="ov-cli-input"
              autoComplete="off"
              spellCheck={false}
              data-testid="terminal-cmd-input"
            />
            <button type="submit" className="ov-term-btn">
              {dict.terminal.runBtn}
            </button>
          </form>

          <div className="ov-cli-actions">
            <button
              type="button"
              className="ov-term-btn"
              onClick={handleCopyPgp}
              data-testid="copy-pgp-btn"
            >
              {pgpCopied ? dict.terminal.copiedPgp : dict.terminal.copyPgpBtn}
            </button>

            <button
              type="button"
              className="ov-term-btn"
              onClick={handleVerifyFingerprint}
              data-testid="verify-fp-btn"
            >
              {dict.terminal.verifyFpBtn}
            </button>
          </div>

          <p className="ov-pgp-fp">
            PGP FP: {IDENTITY.pgpFingerprint}
            {fpVerified ? ' [VERIFIED]' : ''}
          </p>
        </div>

        <form onSubmit={onSignalSubmit} className="ov-signal-pane">
          <h3 className="ov-signal-title">{dict.terminal.signalFormTitle}</h3>

          <input
            type="email"
            value={senderEmail}
            onChange={(e) => setSenderEmail(e.target.value)}
            placeholder={dict.terminal.emailPlaceholder}
            className="ov-signal-field"
            aria-label="Return address"
          />

          <textarea
            value={signalBody}
            onChange={(e) => setSignalBody(e.target.value)}
            placeholder={dict.terminal.messagePlaceholder}
            className="ov-signal-field ov-signal-textarea"
            aria-label="Signal message"
            required
          />

          <div>
            <button type="submit" className="ov-term-btn" disabled={submitting}>
              {dict.terminal.sendSignalBtn}
            </button>
          </div>

          {signalStatus && (
            <p className="ov-signal-status" role="status">
              {signalStatus}
            </p>
          )}
        </form>
      </div>

      <div className="ov-footer-colophon">
        <span>
          {IDENTITY.fullNamePlaceholder} · {IDENTITY.emailPlaceholder}
        </span>
        <span>{IDENTITY.copyrightNotice[locale]}</span>
      </div>
    </footer>
  );
}
