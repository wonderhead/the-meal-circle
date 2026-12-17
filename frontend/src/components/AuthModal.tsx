import { SignIn, SignUp } from "@clerk/clerk-react";
import { useEffect, useState } from "react";

type AuthMode = "login" | "register";

type AuthModalProps = {
  isOpen: boolean;
  mode: AuthMode;
  isSubmitting: boolean;
  error: string | null;
  onClose: () => void;
  onModeChange: (mode: AuthMode) => void;
  onSubmit: (payload: {
    mode: AuthMode;
    email: string;
    password: string;
    displayName: string;
  }) => Promise<void>;
};

const IS_CLERK_CONFIGURED =
  import.meta.env.MODE !== "test" && Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

const LegacyAuthForm = ({
  mode,
  isSubmitting,
  error,
  onModeChange,
  onSubmit,
}: {
  mode: AuthMode;
  isSubmitting: boolean;
  error: string | null;
  onModeChange: (mode: AuthMode) => void;
  onSubmit: AuthModalProps["onSubmit"];
}) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  useEffect(() => {
    setPassword("");
  }, [mode]);

  return (
    <>
      <form
        className="auth-modal-form"
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmit({
            mode,
            email,
            password,
            displayName,
          });
        }}
      >
        {mode === "register" && (
          <label className="auth-modal-field" htmlFor="auth-display-name">
            <span className="auth-modal-label">Display name</span>
            <input
              id="auth-display-name"
              className="auth-modal-input"
              type="text"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Chef name"
              autoComplete="nickname"
            />
          </label>
        )}

        <label className="auth-modal-field" htmlFor="auth-email">
          <span className="auth-modal-label">Email</span>
          <input
            id="auth-email"
            className="auth-modal-input"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="chef@example.com"
            autoComplete="email"
            required
          />
        </label>

        <label className="auth-modal-field" htmlFor="auth-password">
          <span className="auth-modal-label">Password</span>
          <input
            id="auth-password"
            className="auth-modal-input"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
          />
        </label>

        {error && <p className="auth-modal-error">{error}</p>}

        <button className="auth-modal-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : mode === "login" ? "Log in" : "Create account"}
        </button>
      </form>

      <div className="auth-modal-switch-row">
        <span className="auth-modal-switch-text">
          {mode === "login" ? "New here?" : "Already have an account?"}
        </span>
        <button
          className="auth-modal-switch-button"
          type="button"
          onClick={() => onModeChange(mode === "login" ? "register" : "login")}
        >
          {mode === "login" ? "Create account" : "Log in"}
        </button>
      </div>
    </>
  );
};

const ClerkAuthForm = ({ mode, onModeChange }: { mode: AuthMode; onModeChange: (mode: AuthMode) => void }) => {
  return (
    <div className="auth-modal-clerk-shell">
      {mode === "login" ? (
        <SignIn
          routing="virtual"
          signUpUrl="/"
          forceRedirectUrl="/"
          fallback={<p className="auth-modal-loading">Loading sign-in...</p>}
        />
      ) : (
        <SignUp
          routing="virtual"
          signInUrl="/"
          forceRedirectUrl="/"
          fallback={<p className="auth-modal-loading">Loading sign-up...</p>}
        />
      )}

      <div className="auth-modal-switch-row">
        <span className="auth-modal-switch-text">
          {mode === "login" ? "New here?" : "Already have an account?"}
        </span>
        <button
          className="auth-modal-switch-button"
          type="button"
          onClick={() => onModeChange(mode === "login" ? "register" : "login")}
        >
          {mode === "login" ? "Create account" : "Log in"}
        </button>
      </div>
    </div>
  );
};

export default function AuthModal({
  isOpen,
  mode,
  isSubmitting,
  error,
  onClose,
  onModeChange,
  onSubmit,
}: AuthModalProps) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="auth-modal-overlay" role="dialog" aria-modal="true" aria-label="Auth form">
      <div className="auth-modal-card">
        <div className="auth-modal-header">
          <h2 className="auth-modal-title">
            {mode === "login" ? "Welcome back" : "Join The Meal Circle"}
          </h2>
          <button className="auth-modal-close" type="button" onClick={onClose}>
            ×
          </button>
        </div>

        {IS_CLERK_CONFIGURED ? (
          <ClerkAuthForm mode={mode} onModeChange={onModeChange} />
        ) : (
          <LegacyAuthForm
            mode={mode}
            isSubmitting={isSubmitting}
            error={error}
            onModeChange={onModeChange}
            onSubmit={onSubmit}
          />
        )}
      </div>
    </div>
  );
}
