"use client";

import { AuthIcon } from "@/src/features/auth/components/AuthSplitLayout";
import styles from "@/src/features/auth/components/authSplit.module.css";

export default function AuthInput({ label, id, type = "text", value, onChange, placeholder, required = true, autoComplete, ayuda, error, minLength, maxLength, inputMode, icon, control, children }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.inputWrap}>
        {icon && <AuthIcon name={icon} />}
        <input
          id={id}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          autoComplete={autoComplete}
          minLength={minLength}
          maxLength={maxLength}
          inputMode={inputMode}
          aria-invalid={error ? true : undefined}
          aria-describedby={[ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(" ") || undefined}
        />
        {control}
      </div>
      {ayuda && <p id={`${id}-ayuda`} className={styles.hint}>{ayuda}</p>}
      {error && <p id={`${id}-error`} role="alert" className={styles.fieldError}>{error}</p>}
      {children}
    </div>
  );
}
