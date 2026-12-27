// src/features/auth/SaveDraftsAuthModal.jsx
//
// Pops up after a guest uses their 2 free trials (or when they click Sign Up /
// Sign In) so they can create a free account to keep their generated drafts.
// Reuses the existing LoginForm, SignUpForm, ForgotPasswordForm, and ResetPasswordForm.

import { useState, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, BookmarkCheck } from "lucide-react";
import { useEscapeKey } from "../../lib/hooks.js";
import { LoginForm } from "./LoginForm.jsx";
import { SignUpForm } from "./SignUpForm.jsx";
import { ForgotPasswordForm } from "./ForgotPasswordForm.jsx";
import { ResetPasswordForm } from "./ResetPasswordForm.jsx";
import { glassCard, TEXT, SUBTEXT, BLUE, GREEN, CARD_BORDER, BG_SOFT } from "../../theme/tokens.js";

export function SaveDraftsAuthModal({
  open,
  onClose,
  initialView = "signup",
  reason = "trials_done",
  draftCount = 0,
  onLoginSuccess,
  onSignUpSuccess,
  onUnverified,
}) {
  const [authView, setAuthView] = useState(initialView);
  const [resetEmail, setResetEmail] = useState("");

  useEffect(() => {
    if (open) setAuthView(initialView);
  }, [open, initialView]);

  useEscapeKey(open, onClose);

  const heading =
    reason === "trials_done"
      ? "Keep your drafts — sign up free"
      : reason === "save_feature"
        ? "Create a free account to save & sync"
        : authView === "login"
          ? "Welcome back to Pitchcraft"
          : authView === "signup"
            ? "Create your free Pitchcraft account"
            : authView === "forgot"
              ? "Reset your password"
              : "Check your email";

  const subheading =
    reason === "trials_done"
      ? `You've used both free trial generations.${draftCount > 0 ? ` Your ${draftCount} generated draft set${draftCount === 1 ? " is" : "s are"} ready to save.` : ""} Sign up free to keep them and unlock full access.`
      : reason === "save_feature"
        ? "Sign up or log in to unlock your Dashboard, History, Saved Prompts, and Settings."
        : "Your football content studio, synced across sessions.";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label={heading}
        >
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.2 }}
            className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-[24px] p-6 md:p-7"
            style={{ ...glassCard, background: BG_SOFT, color: TEXT }}
          >
            <button
              onClick={onClose}
              aria-label="Close"
              className="absolute top-4 right-4 p-1.5 rounded-lg transition-colors"
              style={{ color: SUBTEXT }}
            >
              <X size={18} />
            </button>

            <div className="mb-5 pr-6">
              {(reason === "trials_done" || reason === "save_feature") && (
                <div
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full mb-3"
                  style={{ background: "rgba(30,158,90,0.14)", color: BLUE }}
                >
                  <BookmarkCheck size={12} />
                  {reason === "trials_done" ? "2/2 free trials complete" : "Free account"}
                </div>
              )}
              <h2 className="text-xl font-bold tracking-tight" style={{ color: TEXT }}>
                {heading}
              </h2>
              <p className="text-xs leading-relaxed mt-1.5" style={{ color: SUBTEXT }}>
                {subheading}
              </p>
            </div>

            <div className="pt-4" style={{ borderTop: `1px solid ${CARD_BORDER}` }}>
              {authView === "login" && (
                <LoginForm
                  onSuccess={onLoginSuccess}
                  onUnverified={onUnverified}
                  goTo={setAuthView}
                />
              )}
              {authView === "signup" && (
                <SignUpForm
                  onSuccess={onSignUpSuccess}
                  goTo={setAuthView}
                />
              )}
              {authView === "forgot" && (
                <ForgotPasswordForm
                  goTo={setAuthView}
                  onSent={(email) => {
                    setResetEmail(email);
                    setAuthView("reset");
                  }}
                />
              )}
              {authView === "reset" && (
                <ResetPasswordForm email={resetEmail} goTo={setAuthView} />
              )}
            </div>

            {reason === "trials_done" && (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs underline underline-offset-2"
                  style={{ color: GREEN }}
                >
                  Close for now (you can still copy &amp; post your current drafts)
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}