"use client";

import { useEffect } from "react";
import styles from "@/app/(lister)/Lister/css/CheckoutPopup.module.css";
import dialogStyles from "./ConfirmDialog.module.css";

export default function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirmVariant = "default",
  cancelVariant = "default",
  loading = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loading, onCancel]);

  return (
    <div
      className={styles.confirmOverlay}
      style={{ fontFamily: "var(--font-geist-sans)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}>
      <div className={styles.confirmPopup}>
        <p className={styles.confirmTitle}>{title}</p>
        <p className={styles.confirmBody}>{message}</p>
        <div className={styles.confirmActions}>
          <button
            className={`${styles.confirmContinue} ${
              confirmVariant === "green" ? dialogStyles.confirmGreen : ""
            }`}
            style={{ fontFamily: "inherit" }}
            onClick={onConfirm}
            disabled={loading}>
            {confirmLabel}
          </button>
          <button
            className={`${dialogStyles.cancelBase} ${
              cancelVariant === "red" ? dialogStyles.cancelRed : ""
            }`}
            style={{ fontFamily: "inherit" }}
            onClick={onCancel}
            disabled={loading}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}