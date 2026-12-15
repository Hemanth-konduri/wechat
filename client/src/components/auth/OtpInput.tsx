import { ClipboardEvent, KeyboardEvent, useRef } from "react";

interface OtpInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  hasError?: boolean;
}

const OTP_LENGTH = 6;

export function OtpInput({
  value,
  onChange,
  disabled = false,
  hasError = false,
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, idx) => value[idx] || "");

  const focusIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(OTP_LENGTH - 1, idx));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  };

  const setDigitAt = (idx: number, digit: string) => {
    const nextDigits = [...digits];
    nextDigits[idx] = digit;
    onChange(nextDigits.join(""));
  };

  const handleInputChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setDigitAt(idx, "");
      return;
    }

    if (cleaned.length > 1) {
      const nextDigits = [...digits];
      for (
        let offset = 0;
        offset < cleaned.length && idx + offset < OTP_LENGTH;
        offset += 1
      ) {
        nextDigits[idx + offset] = cleaned[offset];
      }
      onChange(nextDigits.join(""));
      focusIndex(Math.min(OTP_LENGTH - 1, idx + cleaned.length));
      return;
    }

    setDigitAt(idx, cleaned);
    if (idx < OTP_LENGTH - 1) {
      focusIndex(idx + 1);
    }
  };

  const handleKeyDown = (idx: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (digits[idx]) {
        e.preventDefault();
        setDigitAt(idx, "");
      } else if (idx > 0) {
        e.preventDefault();
        setDigitAt(idx - 1, "");
        focusIndex(idx - 1);
      }
    } else if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      focusIndex(idx - 1);
    } else if (e.key === "ArrowRight" && idx < OTP_LENGTH - 1) {
      e.preventDefault();
      focusIndex(idx + 1);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);
    if (!pasted) return;
    onChange(pasted);
    focusIndex(Math.min(OTP_LENGTH - 1, pasted.length - 1));
  };

  return (
    <div
      className="grid grid-cols-6 gap-2 sm:gap-2.5"
      role="group"
      aria-label="6-digit verification code"
    >
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? "one-time-code" : "off"}
          maxLength={6}
          disabled={disabled}
          value={digit}
          aria-label={`Digit ${idx + 1} of ${OTP_LENGTH}`}
          onChange={(e) => handleInputChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={`h-12 w-full rounded-2xl border text-center font-mono text-lg font-semibold text-neutral-900 transition-all duration-150 focus:bg-white focus:outline-none disabled:opacity-50 sm:h-13 motion-reduce:transition-none ${
            hasError
              ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
              : "border-transparent bg-[#f5f5f7] focus:border-[#161618]"
          }`}
        />
      ))}
    </div>
  );
}
