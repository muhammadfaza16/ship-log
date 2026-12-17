import { useState, type FormEvent } from 'react';
import { Lock } from 'lucide-react';

interface PasscodeGateProps {
  error: string;
  busy: boolean;
  onUnlock: (passcode: string) => Promise<void>;
}

export function PasscodeGate({ error, busy, onUnlock }: PasscodeGateProps) {
  const [passcode, setPasscode] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!passcode.trim() || busy) return;
    await onUnlock(passcode.trim());
  }

  return (
    <div className="gate-shell">
      <form className="gate-card" onSubmit={handleSubmit}>
        <div className="gate-head">
          <span className="brand-wordmark">Ship Log</span>
          <span className="gate-icon" aria-hidden="true">
            <Lock size={15} strokeWidth={1.6} />
          </span>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="ship-log-passcode">
            Passcode
          </label>
          <input
            id="ship-log-passcode"
            className="input"
            type="password"
            autoFocus
            autoComplete="current-password"
            placeholder="Enter passcode"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
          />
          {error && <span className="gate-error">{error}</span>}
        </div>

        <button type="submit" className="btn-accent gate-submit" disabled={!passcode.trim() || busy}>
          {busy ? 'Unlocking' : 'Unlock'}
        </button>
      </form>
    </div>
  );
}
