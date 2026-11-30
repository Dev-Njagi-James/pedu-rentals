"use client";

import { useState, useEffect } from "react";
import styles from "./Avatar.module.css";

export default function Avatar({ imageUrl, name, size = 40, className = "" }) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [imageUrl]);

  const initial = name ? name.trim().charAt(0).toUpperCase() : "?";

  const renderInitial = () => (
    <span className={styles.initial} style={{ fontSize: size * 0.35, lineHeight: 1 }}>
      {initial}
    </span>
  );

  if (!imageUrl || broken) {
    return (
      <div
        className={`${styles.avatar} ${className}`}
        style={{ width: size, height: size, flex: `0 0 ${size}px` }}
        aria-hidden="true"
      >
        {renderInitial()}
      </div>
    );
  }

  return (
    <div
      className={`${styles.avatar} ${className}`}
      style={{ width: size, height: size, flex: `0 0 ${size}px` }}
      aria-hidden="true"
    >
      <img
        src={imageUrl}
        alt=""
        className={styles.image}
        onError={() => setBroken(true)}
        style={{ width: size, height: size }}
      />
    </div>
  );
}