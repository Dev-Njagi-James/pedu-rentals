"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import StarRatingInput from "./starRatingInput";
import styles from "../css/detailsHero.module.css";
import DescriptionRenderer from "./DescriptionRenderer";
import { buildCdnImageUrl } from "@/lib/utils/cdnImage";
import { useRealtimeChannel } from "@/lib/hooks/useRealtimeChannel";
import { initPostHogClient, posthog } from "@/lib/analytics/posthog-client";

const LocationViewer = dynamic(() => import("./LocationViewer"), { ssr: false });
import { useUser } from "@clerk/nextjs";
import Link from "next/link";
import {
  fetchContact,
  getCachedContact,
  clearContactCache,
} from "@/lib/contact/fetchContact";
import { useContactAccess, activateWithToast } from "@/lib/contact/accessStore";
import { useIsAdmin } from "@/lib/auth/useIsAdmin";
import Avatar from "@/components/Avatar";
import { parseLocation, toEmbedUrl } from "@/lib/location";
import { hasWebGL2 } from "@/lib/webgl";

function PlayIcon() {
  return (
    <svg className={styles.playIcon} viewBox="0 0 48 48" fill="none">
      <circle cx="24" cy="24" r="24" fill="rgba(0,0,0,0.45)" />
      <polygon points="19,14 38,24 19,34" fill="white" />
    </svg>
  );
}

function StarRating({ rating = 0 }) {
  return (
    <div className={styles.starRow}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill={i <= Math.round(rating) ? "#F5A623" : "none"}
          stroke="#F5A623"
          strokeWidth="1.4">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ))}
    </div>
  );
}

function Stars({ rating }) {
  return (
    <span className={styles.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={rating >= n ? styles.starFilled : styles.starEmpty}>
          ★
        </span>
      ))}
    </span>
  );
}

function getFingerprint() {
  return (
    localStorage.getItem("cr_fingerprint") ??
    (() => {
      const id = crypto.randomUUID();
      localStorage.setItem("cr_fingerprint", id);
      return id;
    })()
  );
}

function useRevealOnScroll() {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(el);
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, visible];
}

export default function PropertyDetails({ listing }) {
  const {
    property_name,
    property_price,
    property_interior,
    rent_duration,
    category_name,
    type_name,
    ward_name,
    listing_id,
    avg_rating,
    review_count,
    description,
    media = [],
    // TODO: backend does not yet return agent data on listing.
    // Expected shape once endpoint exists: { agent_name, agent_avatar_url, agent_verified, agency_name }
    agent_name,
    agent_avatar_url,
    agent_verified,
    agency_name,
  } = listing;

  const [activeIndex, setActiveIndex] = useState(0);
  const [videoError, setVideoError] = useState(false);
  const [reviews, setReviews] = useState([]);

  // Reset video error when active media changes
  useEffect(() => {
    setVideoError(false);
  }, [activeIndex]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState(null);
  const [newReview, setNewReview] = useState("");
  const [agentInfo, setAgentInfo] = useState({
    username: "",
    organisationName: "",
  });
  const [rating, setRating] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [infoRef, infoVisible] = useRevealOnScroll();
  const { isLoaded, isSignedIn } = useUser();
  const { isAdmin } = useIsAdmin();
  const { version: accessVersion, activating } = useContactAccess();

  const [contact, setContact] = useState(
    () => getCachedContact(listing_id)?.data ?? null,
  );
  const [contactStatus, setContactStatus] = useState(
    () => getCachedContact(listing_id)?.status ?? "loading",
  );

  const [overviewRef, overviewVisible] = useRevealOnScroll();
  const [locationRef, locationVisible] = useRevealOnScroll();
  const [reviewsRef, reviewsVisible] = useRevealOnScroll();

  const mapWrapRef = useRef(null);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [webgl2, setWebgl2] = useState(null);
  useEffect(() => { setWebgl2(hasWebGL2()); }, []);
  useEffect(() => {
    setCanFullscreen(Boolean(document.fullscreenEnabled));
  }, []);
  const toggleMapFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else mapWrapRef.current?.requestFullscreen();
  };

  const ward_location = contact?.ward_location ?? null;
  const phone_number = contact?.phone_number ?? null;
  const property_location = contact?.location_url ?? null;
  const embedUrl = toEmbedUrl(property_location);
  const furnished = property_interior?.toLowerCase();

  const mediaItems = (media ?? [])
    .filter((m) => m.cloudinary_url || m.image_url || m.video_url)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((m) => {
      if (m.video_url) {
        return {
          video_url: m.video_url,
          image_url: null,
          position: m.position,
        };
      }
      return {
        image_url: m.cloudinary_url ?? m.image_url,
        video_url: null,
        position: m.position,
      };
    });

  const active = mediaItems[activeIndex] ?? null;
  const secondary = mediaItems[activeIndex + 1] ?? mediaItems[1] ?? null;
  const thumbnails = mediaItems.slice(0, 5); //Check why the thumbnails are not showing 5 slots

  // Reviews fetch preserved as-is, now runs on mount (no tab gating).
  useEffect(() => {
    if (!listing_id) return;
    setReviewsLoading(true);
    setReviewsError(null);

    const fingerprint = getFingerprint();

    fetch(
      `/api/v1/listings/reviews?listing_id=${listing_id}&fingerprint=${fingerprint}`,
    )
      .then((r) => {
        if (!r.ok) throw new Error("Failed to fetch reviews");
        return r.json();
      })
      .then((json) => setReviews(json.data ?? []))
      .catch((e) => setReviewsError(e.message))
      .finally(() => setReviewsLoading(false));
  }, [listing_id]);

  useEffect(() => {
    if (!listing.plan_name) return;
    // Signed-in users are listers (only auth flow in the app today) — exclude
    // them so property_view reflects real anonymous visitor traffic, not
    // listers checking their own or competitors' listings.
    //
    // TODO: this assumption breaks once buyer/visitor accounts exist (planned:
    // Google login for visitors paying to view properties). At that point
    // "isSignedIn" will also be true for legitimate paying visitors, and this
    // check will need to distinguish lister accounts from visitor accounts
    // (e.g. by role/publicMetadata, the same field AppNav uses for
    // role === "admin") rather than excluding all signed-in traffic.

    if (!isLoaded) return; // wait for Clerk before deciding
    if (isAdmin) return; // was: if (isSignedIn) return;

    initPostHogClient();
    posthog.capture("property_view", {
      listing_id: listing.listing_id,
      listing_name: listing.property_name,
      ward: listing.ward_name,
      plan_name: listing.plan_name,
      listing_category: listing.category_name,
    });
  }, [
    listing.listing_id,
    listing.plan_name,
    listing.property_name,
    listing.ward_name,
    listing.category_name,
    isLoaded,
    isAdmin,
  ]);

  useEffect(() => {
    if (!isLoaded || !listing_id) return;
    if (!isSignedIn) {
      clearContactCache();
      setContact(null);
      setContactStatus("signed_out");
      return;
    }
    let cancelled = false;
    if (!getCachedContact(listing_id)) setContactStatus("loading");
    fetchContact(listing_id).then((result) => {
      if (cancelled) return;
      if (result.status === "ok") {
        setContact(result.data);
        setContactStatus("ok");
      } else {
        setContactStatus(result.status);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, listing_id, accessVersion]);

  const refetchReviews = () => {
    if (!listing_id) return;
    const fingerprint = getFingerprint();
    fetch(
      `/api/v1/listings/reviews?listing_id=${listing_id}&fingerprint=${fingerprint}`,
    )
      .then((r) => {
        if (!r.ok) throw new Error("Failed to fetch reviews");
        return r.json();
      })
      .then((json) => setReviews(json.data ?? []))
      .catch((e) => setReviewsError(e.message));
  };

  useRealtimeChannel(
    listing_id ? `listing:${listing_id}` : null,
    (eventName) => {
      if (
        eventName.startsWith("review.") ||
        eventName.startsWith("reaction.")
      ) {
        refetchReviews();
      }
    },
  );

  async function handleSubmitReview() {
    if (rating === 0) return;
    if (!newReview.trim()) return;

    setSubmitting(true);

    const fingerprint = getFingerprint();

    try {
      const res = await fetch(`/api/v1/listings/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listing_id,
          fingerprint,
          rating,
          review_text: newReview.trim(),
        }),
      });

      if (!res.ok && res.status !== 409) {
        const json = await res.json();
        throw new Error(json.error ?? "Submission failed");
      }

      localStorage.setItem(`reviewed:${listing_id}`, "1");
      setNewReview("");
      setRating(0);

      // Refetch so the new review appears without a page reload.
      const refreshed = await fetch(
        `/api/v1/listings/reviews?listing_id=${listing_id}&fingerprint=${fingerprint}`,
      );
      if (refreshed.ok) {
        const json = await refreshed.json();
        setReviews(json.data ?? []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReact(review_id, reaction_type) {
    const fingerprint = getFingerprint();
    const prevReviews = reviews;

    setReviews((prev) =>
      prev.map((r) => {
        if (r.review_id !== review_id) return r;
        const wasLiked = r.user_reaction === "like";
        const wasDisliked = r.user_reaction === "dislike";
        let like_count = r.like_count ?? 0;
        let dislike_count = r.dislike_count ?? 0;
        let user_reaction = r.user_reaction;

        if (r.user_reaction === reaction_type) {
          user_reaction = null;
          if (reaction_type === "like") like_count--;
          else dislike_count--;
        } else {
          if (wasLiked) like_count--;
          if (wasDisliked) dislike_count--;
          if (reaction_type === "like") like_count++;
          else dislike_count++;
          user_reaction = reaction_type;
        }

        return { ...r, like_count, dislike_count, user_reaction };
      }),
    );

    try {
      const res = await fetch(`/api/v1/listings/reviews/${review_id}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fingerprint, reaction_type }),
      });
      if (!res.ok) throw new Error("React failed");
    } catch (err) {
      setReviews(prevReviews);
    }
  }

  useEffect(() => {
    if (!listing_id) return;
    fetch(`/api/listings/${listing_id}/listerInfo`)
      .then((res) => res.json())
      .then(setAgentInfo)
      .catch(() => {});
  }, [listing_id]);

  return (
    <div className={styles.page}>
      {/* Title block */}
      <div className={styles.titleBlock}>
        <h1 className={styles.title}>
          {property_name}
          {ward_name ? (
            <span className={styles.titleWard}>, {ward_name}</span>
          ) : null}
        </h1>
        {!isLoaded ? null : !isSignedIn ? (
          <Link href="/Auth" className={styles.locationHint}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true">
              <rect
                x="5"
                y="10"
                width="14"
                height="11"
                rx="2"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M8 10V7a4 4 0 0 1 8 0v3"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="12" cy="15" r="1" fill="currentColor" />
            </svg>
            <span>Sign in to view exact location</span>
          </Link>
        ) : contactStatus === "forbidden" ? (
          <button
            type="button"
            className={styles.locationState}
            disabled={activating}
            onClick={activateWithToast}>
            {activating
              ? "Activating…"
              : "Subscription required. Activate to view the location"}
          </button>
        ) : contactStatus === "loading" ? (
          <div className={styles.locationState}>Loading exact location…</div>
        ) : contactStatus === "ok" && ward_location ? (
          <div className={styles.locationLine}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true">
              <path
                d="M8 1.5A4.5 4.5 0 0 1 12.5 6c0 3-4.5 8.5-4.5 8.5S3.5 9 3.5 6A4.5 4.5 0 0 1 8 1.5Z"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <circle
                cx="8"
                cy="6"
                r="1.5"
                stroke="currentColor"
                strokeWidth="1.2"
              />
            </svg>
            <span>{ward_location}</span>
          </div>
        ) : contactStatus === "ok" ? (
          <div className={styles.locationState}>
            Exact location not provided
          </div>
        ) : (
          <div className={styles.locationState}>
            Couldn’t load location. Please try again.
          </div>
        )}
      </div>

      {/* Gallery: main viewer + secondary image, thumbnails below */}
      <div className={styles.galleryGrid}>
        <div className={styles.mainViewer}>
          {active ? (
            active.video_url ? (
              videoError && active.video_url ? (
                <div className={styles.mainPlaceholder} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: 300, color: "var(--muted)", textAlign: "center", padding: 24 }}>
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" style={{ marginBottom: 12 }}>
                    <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.2" />
                    <circle cx="8.5" cy="8.5" r="1.5" stroke="currentColor" strokeWidth="1.2" />
                    <path d="M3 15l5-4 4 4 3-3 6 5" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                  </svg>
                  <span>This video cannot be played in your browser.</span>
                  <span style={{ fontSize: 13, marginTop: 4 }}>Format not supported. The lister needs to re-upload as MP4/WebM.</span>
                </div>
              ) : (
                <video
                  key={active.video_url}
                  className={styles.mainMedia}
                  src={active.video_url}
                  poster={active.image_url ?? undefined}
                  controls
                  playsInline
                  onError={() => {
                    console.warn("Video failed to load:", active.video_url);
                    setVideoError(true);
                  }}
                />
              )
            ) : (
              (() => {
                const { src, isTransformed } = buildCdnImageUrl(
                  active.image_url,
                  { width: 1200, fit: "contain" },
                );
                return (
                  <Image
                    key={active.image_url}
                    src={src}
                    alt={property_name}
                    fill
                    unoptimized={isTransformed}
                    sizes="(max-width: 768px) 100vw, 45vw"
                    className={styles.mainImage}
                    priority
                  />
                );
              })()
            )
          ) : (
            <div className={styles.mainPlaceholder}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none">
                <rect
                  x="3"
                  y="3"
                  width="18"
                  height="18"
                  rx="3"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
                <circle
                  cx="8.5"
                  cy="8.5"
                  r="1.5"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
                <path
                  d="M3 15l5-4 4 4 3-3 6 5"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </svg>
              <span>No media available</span>
            </div>
          )}
          {active?.video_url}
        </div>

        <div className={styles.secondaryViewer}>
          {secondary?.image_url ? (
            (() => {
              const { src, isTransformed } = buildCdnImageUrl(
                secondary.image_url,
                { width: 800, fit: "contain" },
              );
              return (
                <Image
                  src={src}
                  alt={`${property_name} secondary view`}
                  fill
                  unoptimized={isTransformed}
                  sizes="(max-width: 768px) 100vw, 45vw"
                  className={styles.mainImage}
                />
              );
            })()
          ) : (
            <div className={styles.mainPlaceholder}>
              <span>No media available</span>
            </div>
          )}
        </div>

        {thumbnails.length > 0 && (
          <div className={styles.thumbGrid}>
            {thumbnails.map((item, i) => (
              <button
                key={i}
                className={`${styles.thumb} ${i === activeIndex ? styles.thumbActive : ""}`}
                onClick={() => setActiveIndex(i)}
                aria-label={`View media ${i + 1}`}>
                {item.image_url ? (
                  (() => {
                    const { src, isTransformed } = buildCdnImageUrl(
                      item.image_url,
                      { width: 200 },
                    );
                    return (
                      <Image
                        src={src}
                        alt={`${property_name} thumbnail ${i + 1}`}
                        fill
                        unoptimized={isTransformed}
                        sizes="200px"
                        className={styles.thumbImage}
                      />
                    );
                  })()
                ) : (
                  <div className={styles.thumbVideoPlaceholder} />
                )}
                {item.video_url && <PlayIcon />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Category / price / rating row + agent card */}
      <div
        ref={infoRef}
        className={`${styles.infoRow} ${infoVisible ? styles.visible : ""}`}>
        <div className={styles.infoLeft}>
          {category_name && (
            <span className={styles.categoryLabel}>{category_name}</span>
          )}

          <div className={styles.priceRow}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <circle
                cx="12"
                cy="12"
                r="9"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <path
                d="M12 7v10M9 9.5c0-1.38 1.34-2.5 3-2.5s3 1.12 3 2.5S13.66 12 12 12s-3 1.12-3 2.5S10.34 17 12 17s3-1.12 3-2.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
            <span className={styles.price}>
              KSH {Number(property_price).toLocaleString("en-KE")}
            </span>
          </div>

          {(Number(review_count) > 0 || Number(avg_rating) > 0) && (
            <div className={styles.ratingRow}>
              <StarRating rating={Number(avg_rating) ?? 0} />
              <span className={styles.ratingText}>
                {Number(avg_rating) ?? 0} ({Number(review_count) ?? 0}{" "}
                {Number(review_count) === 1 ? "review" : "reviews"})
              </span>
            </div>
          )}

          <div className={styles.metaChips}>
            {type_name && (
              <span className={styles.chip}>
                <i className="hgi hgi-stroke hgi-rounded hgi-home-13" />
                {type_name}
              </span>
            )}
            {furnished && (
              <span className={styles.chip}>
                <i className="hgi hgi-stroke hgi-rounded hgi-sofa-02" />
                {property_interior}
              </span>
            )}
          </div>
        </div>

        {/* Agent card — TODO: agent_name / agent_avatar_url / agent_verified / agency_name
            are not yet returned by the listings endpoint. Placeholder shown until added. */}
        <div className={styles.agentCard}>
          <div className={styles.agentAvatarWrap}>
            <Avatar imageUrl={agent_avatar_url} name={agent_name ?? agentInfo.username ?? "Agent"} size={48} />
          </div>
          <div className={styles.agentInfo}>
            <span className={styles.agentName}>
              {agent_verified && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="#F5A623">
                  <circle cx="12" cy="12" r="10" />
                </svg>
              )}
              {agentInfo.username ?? "Agent name"}
            </span>
            <a
              href={
                phone_number
                  ? `tel:${phone_number}`
                  : contactStatus === "signed_out"
                    ? "/Auth"
                    : undefined
              }
              className={styles.contactBtn}
              onClick={
                contactStatus === "forbidden"
                  ? (e) => {
                      e.preventDefault();
                      activateWithToast();
                    }
                  : undefined
              }>
              <span className={styles.contactText}>
                {" "}
                {contactStatus === "signed_out"
                  ? "SIGN IN TO CONTACT"
                  : contactStatus === "forbidden"
                    ? "ACTIVATE TO CONTACT"
                    : "CONTACT"}
              </span>
              <span className={styles.contactIcon}>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24">
                  <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.57.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.57 1 1 0 0 1-.25 1.01l-2.2 2.21z" />
                </svg>
              </span>
            </a>
          </div>
          <div className={styles.agencyRow}>
            <span className={styles.agencyLabel}>Agency</span>
            <span className={styles.agencyName}>
              {agentInfo.organisationName ?? "Agency name"}
            </span>
          </div>
        </div>
      </div>

      {/* Overview */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Overview</h2>
        <DescriptionRenderer description={description} />
      </div>

      {/* Location */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Location</h2>

        <div ref={mapWrapRef} className={styles.mapWrap}>
          {canFullscreen && contactStatus === "ok" &&
            ["url", "coords"].includes(parseLocation(property_location)?.type) && (
            <button type="button" className={styles.mapFsBtn}
              onClick={toggleMapFullscreen} aria-label="Toggle full screen">
              <i className="hgi-stroke hgi-full-screen" aria-hidden="true" />
            </button>
          )}
          {contactStatus === "ok" ? (
            <>
              {(parseLocation(property_location)?.type === "url") && (
                <iframe
                  src={embedUrl}
                  className={styles.mapIframe}
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  title="Property location map"
                />
              )}
              {(parseLocation(property_location)?.type === "coords") && (
                webgl2 === false ? (
                  <iframe
                    src={`https://maps.google.com/maps?q=${parseLocation(property_location).lat},${parseLocation(property_location).lng}&z=17&output=embed`}
                    className={styles.mapIframe}
                    allowFullScreen
                    loading="lazy"
                    title="Property location map"
                  />
                ) : webgl2 ? (
                  <LocationViewer lat={parseLocation(property_location).lat} lng={parseLocation(property_location).lng} />
                ) : null
              )}
              {(parseLocation(property_location)?.type !== "url" && parseLocation(property_location)?.type !== "coords") && (
                <div className={styles.mapEmpty}>Map location not provided</div>
              )}
            </>
          ) : (
            <div
              className={`${styles.mapEmpty} ${
                contactStatus === "signed_out" ? styles.mapEmptySignedOut : ""
              }`}>
              {contactStatus === "signed_out" ? (
                <>
                  <svg
                    className={styles.mapEmptyIcon}
                    width="40"
                    height="40"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true">
                    <rect
                      x="5"
                      y="10"
                      width="14"
                      height="11"
                      rx="2"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M8 10V7a4 4 0 0 1 8 0v3"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <circle cx="12" cy="15" r="1" fill="currentColor" />
                  </svg>

                  <span>Sign in to view the exact location on the map</span>

                  <Link href="/Auth" className={styles.mapSignInLink}>
                    Sign in
                  </Link>
                </>
              ) : contactStatus === "loading" ? (
                <>
                  <svg
                    className={styles.mapEmptyIcon}
                    width="40"
                    height="40"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true">
                    <path
                      d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7Z"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                    <circle
                      cx="12"
                      cy="9"
                      r="2.5"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />
                  </svg>
                  <span>Loading location map…</span>
                </>
              ) : contactStatus === "ok" ? (
                <>
                  <svg
                    className={styles.mapEmptyIcon}
                    width="40"
                    height="40"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true">
                    <path
                      d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7Z"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                    <circle
                      cx="12"
                      cy="9"
                      r="2.5"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />
                  </svg>
                  <span>Map location not provided</span>
                </>
              ) : contactStatus === "forbidden" ? (
                <>
                  <svg
                    className={styles.mapEmptyIcon}
                    width="40"
                    height="40"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true">
                    <rect
                      x="5"
                      y="10"
                      width="14"
                      height="11"
                      rx="2"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M8 10V7a4 4 0 0 1 8 0v3"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <circle cx="12" cy="15" r="1" fill="currentColor" />
                  </svg>
                  <span>You need an active subscription to view the map</span>
                  <button
                    type="button"
                    className={styles.mapSignInLink}
                    disabled={activating}
                    onClick={activateWithToast}>
                    {activating ? "Activating…" : "Activate"}
                  </button>
                </>
              ) : (
                <>
                  <svg
                    className={styles.mapEmptyIcon}
                    width="40"
                    height="40"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true">
                    <path
                      d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7Z"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                    <circle
                      cx="12"
                      cy="9"
                      r="2.5"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />
                  </svg>
                  <span>Couldn’t load the location. Please try again.</span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Reviews */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Reviews</h2>

        {reviewsError && (
          <p className={styles.empty}>Failed to load reviews.</p>
        )}

        {!reviewsError && (
          <div className={styles.reviewsList}>
            {reviews.map((r) => (
              <div key={r.review_id} className={styles.reviewCard}>
                <div className={styles.reviewHeader}>
                  <div className={styles.reviewAvatar}>U</div>
                  <span className={styles.reviewHandle}>
                    @{r.username ?? "user"}
                  </span>
                </div>
                {r.review_text && (
                  <p className={styles.reviewComment}>{r.review_text}</p>
                )}
                <div className={styles.reviewFooter}>
                  <button
                    type="button"
                    className={styles.reviewAction}
                    onClick={() => handleReact(r.review_id, "like")}>
                    <i className="hgi hgi-stroke hgi-rounded hgi-thumbs-up" />
                    {r.like_count ?? 0}
                  </button>
                  <button
                    type="button"
                    className={styles.reviewAction}
                    onClick={() => handleReact(r.review_id, "dislike")}>
                    <i className="hgi hgi-stroke hgi-rounded hgi-thumbs-down" />
                    {r.dislike_count ?? 0}
                  </button>
                  <Stars rating={Number(r.rating)} />
                </div>
              </div>
            ))}

            {reviewsLoading && reviews.length === 0 && (
              <div className={styles.reviewsPending} aria-live="polite" />
            )}

            {!reviewsLoading && !reviewsError && reviews.length === 0 && (
              <p className={styles.empty}>No reviews yet for this listing.</p>
            )}
          </div>
        )}

        {/*Review Card Add */}
        <div className={styles.addReviewRow}>
          <StarRatingInput rating={rating} onChange={setRating} />
          <div className={styles.addReviewInputRow}>
            <input
              type="text"
              placeholder="Add your Review Here"
              className={styles.addReviewInput}
              value={newReview}
              onChange={(e) => setNewReview(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmitReview()}
            />
            <button
              className={`${styles.addReviewBtn} ${submitting ? styles.pulsing : ""}`}
              onClick={handleSubmitReview}
              disabled={submitting}
              aria-label="Submit review">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round">
                <path d="M22 2 11 13" />
                <path d="M22 2 15 22l-4-9-9-4 20-7Z" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
