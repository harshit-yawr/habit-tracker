import { useEffect, useState } from 'react';
import { Check, Delete, Loader2, Lock } from 'lucide-react';
import { checkPinConfigured, setupRemotePin, verifyRemotePin } from '../lib/sync';

interface LockScreenProps {
  onUnlocked: (pin: string) => void;
}

export function LockScreen({ onUnlocked }: LockScreenProps) {
  const [checking, setChecking] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    let active = true;
    checkPinConfigured()
      .then((isSet) => {
        if (!active) return;
        setConfigured(isSet);
      })
      .catch(() => {
        if (!active) return;
        setError('Could not reach cloud. Check your connection.');
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const triggerShake = (msg: string) => {
    setError(msg);
    setShake(true);
    setPin('');
    window.setTimeout(() => setShake(false), 420);
  };

  const handleSubmit = async (entered: string) => {
    if (entered.length < 4 || busy) return;
    setError(null);
    setBusy(true);
    try {
      if (!configured) {
        if (confirmPin === null) {
          setConfirmPin(entered);
          setPin('');
          setBusy(false);
          return;
        }
        if (confirmPin !== entered) {
          setConfirmPin(null);
          triggerShake('PINs did not match. Start again.');
          return;
        }
        await setupRemotePin(entered);
        onUnlocked(entered);
      } else {
        const ok = await verifyRemotePin(entered);
        if (!ok) {
          triggerShake('Wrong PIN. Try again.');
          return;
        }
        onUnlocked(entered);
      }
    } catch (err) {
      triggerShake(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const appendDigit = (digit: string) => {
    if (busy || pin.length >= 6) return;
    setError(null);
    const next = pin + digit;
    setPin(next);
    if (next.length === 4 && configured) {
      // Allow immediate 4-digit auto-unlock? No: user may pick 5 or 6 digits, wait for Enter or tick button.
    }
  };

  const backspace = () => {
    if (busy) return;
    setPin((p) => p.slice(0, -1));
  };

  // Physical keyboard support on PC
  useEffect(() => {
    if (checking) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        backspace();
      } else if (e.key === 'Enter' && pin.length >= 4) {
        void handleSubmit(pin);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const title = !configured
    ? confirmPin === null
      ? 'Set your private PIN'
      : 'Confirm your PIN'
    : 'Enter your PIN';

  const subtitle = !configured
    ? confirmPin === null
      ? 'Pick a 4–6 digit PIN once. Use the same PIN on phone & PC.'
      : 'Type the same PIN once more to lock and sync.'
    : 'Unlocks your private habits and syncs live across devices.';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 text-[var(--text-primary)]">
      <div
        className={`flex w-full max-w-[330px] flex-col items-center rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-7 py-8 ${
          shake ? 'animate-shake' : ''
        }`}
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-sm">
          {checking ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : configured ? (
            <Lock className="h-5 w-5" />
          ) : (
            <Check className="h-6 w-6 stroke-[2.8]" />
          )}
        </div>

        <h1 className="text-[18px] font-semibold tracking-[-0.02em]">{title}</h1>
        <p className="mt-1.5 text-center text-[12.5px] leading-relaxed text-[var(--text-muted)]">
          {subtitle}
        </p>

        {/* PIN Dots */}
        <div className="my-6 flex h-6 items-center justify-center gap-3">
          {Array.from({ length: Math.max(4, pin.length) }, (_, idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`h-3 w-3 rounded-full transition-all duration-150 ${
                  filled
                    ? 'scale-110 bg-[var(--accent)]'
                    : 'border-2 border-[var(--border-strong)] bg-transparent'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p className="mb-4 rounded-lg bg-[var(--danger-soft)] px-3 py-1.5 text-center text-[12px] font-medium text-[var(--danger)]">
            {error}
          </p>
        )}

        {/* Tactile Numeric Keypad */}
        <div className="grid w-full grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={checking || busy}
              onClick={() => appendDigit(digit)}
              className="font-mono-num flex h-13 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 text-[19px] font-semibold text-[var(--text-primary)] transition-all hover:bg-[var(--bg-hover)] active:scale-95 disabled:opacity-40"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            disabled={checking || busy || pin.length === 0}
            onClick={backspace}
            aria-label="Delete digit"
            className="flex h-13 items-center justify-center rounded-2xl text-[var(--text-secondary)] transition-all hover:bg-[var(--bg-hover)] active:scale-95 disabled:opacity-30"
          >
            <Delete className="h-5 w-5" />
          </button>

          <button
            type="button"
            disabled={checking || busy}
            onClick={() => appendDigit('0')}
            className="font-mono-num flex h-13 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 text-[19px] font-semibold text-[var(--text-primary)] transition-all hover:bg-[var(--bg-hover)] active:scale-95 disabled:opacity-40"
          >
            0
          </button>

          <button
            type="button"
            disabled={checking || busy || pin.length < 4}
            onClick={() => void handleSubmit(pin)}
            aria-label="Unlock"
            className="flex h-13 items-center justify-center rounded-2xl bg-[var(--accent)] text-white transition-all hover:opacity-90 active:scale-95 disabled:bg-[var(--bg-subtle)] disabled:text-[var(--text-muted)] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5 stroke-[2.8]" />}
          </button>
        </div>

        <p className="mt-5 text-[11px] text-[var(--text-muted)]">
          Remembered automatically on this device.
        </p>
      </div>
    </div>
  );
}
