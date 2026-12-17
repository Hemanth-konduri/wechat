export function evaluatePassword(password: string) {
  const checks = {
    minLength: password.length >= 8,
    hasLower: /[a-z]/.test(password),
    hasUpper: /[A-Z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  const score = [
    checks.minLength,
    checks.hasLower,
    checks.hasUpper,
    checks.hasNumber,
    checks.hasSpecial,
  ].filter(Boolean).length;

  const isStrongEnough =
    checks.minLength && checks.hasLower && checks.hasUpper && checks.hasNumber;

  const label =
    !password
      ? ""
      : score <= 2
        ? "Weak"
        : score === 3
          ? "Fair"
          : score === 4
            ? "Good"
            : "Strong";

  return { checks, score, isStrongEnough, label };
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;

  const { checks, score, label } = evaluatePassword(password);
  const barColor =
    score <= 2
      ? "bg-rose-500"
      : score === 3
        ? "bg-amber-500"
        : score === 4
          ? "bg-emerald-500"
          : "bg-[#26756B]";

  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-4 gap-1">
          {[1, 2, 3, 4].map((segment) => (
            <span
              key={segment}
              className={`h-1 rounded-full transition-colors duration-200 motion-reduce:transition-none ${
                score >= segment + 1 || (score === 1 && segment === 1)
                  ? barColor
                  : "bg-neutral-200"
              }`}
            />
          ))}
        </div>
        <span className="text-xs font-medium text-[#536E68]">
          {label}
        </span>
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-[#536E68]">
        <li className={checks.minLength ? "text-[#1A655C]" : ""}>
          {checks.minLength ? "✓" : "·"} 8+ characters
        </li>
        <li className={checks.hasUpper ? "text-[#1A655C]" : ""}>
          {checks.hasUpper ? "✓" : "·"} Uppercase letter
        </li>
        <li className={checks.hasLower ? "text-[#1A655C]" : ""}>
          {checks.hasLower ? "✓" : "·"} Lowercase letter
        </li>
        <li className={checks.hasNumber ? "text-[#1A655C]" : ""}>
          {checks.hasNumber ? "✓" : "·"} Number
        </li>
      </ul>
    </div>
  );
}
