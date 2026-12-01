"use client";

import { useState, useEffect } from "react";
import styles from "./Avatar.module.css";

const AVATAR_BG_COLORS = [
  "#e57373",
  "#81c784",
  "#64b5f6",
  "#ffd54f",
  "#ba68c8",
  "#4dd0e1",
];

const hashString = (str) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
};

export default function Avatar({
  imageUrl,
  name,
  size = 40,
  className = "",
  seed,
}) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [imageUrl]);

  const initial = name ? name.trim().charAt(0).toUpperCase() : "?";
  const colorSeed = seed ?? name ?? "";
  const bgColor = AVATAR_BG_COLORS[hashString(colorSeed) % AVATAR_BG_COLORS.length];

  const renderInitial = () => (
    <span
      className={styles.initial}
      style={{
        fontSize: size * 0.35,
        lineHeight: 1,
        backgroundColor: bgColor,
        color: "#fff",
      }}
    >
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