// app/(lister)/Lister/components/AddListing.jsx
"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import CheckoutPopup from "./CheckoutPopup";
import UploadOverlay from "./UploadOverlay";
import RichTextEditor from "./RichTextEditor";
import styles from "../css/AddListing.module.css";
import { uploadListingMedia } from "@/lib/uploadMedia";
import { invalidateMyListingsCache } from "@/lib/cache/myListingsCache";
import { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS } from "@/lib/constants/uploadLimits";
import { isValidLocation, parseLocation, formatCoords } from "@/lib/location";
import { hasWebGL2 } from "@/lib/webgl";
import LocationPasteField from "./LocationPasteField";

const LocationPicker = dynamic(
  () => import("./LocationPicker").then((mod) => mod.default),
  { ssr: false },
);

/* ─── Icon primitive ─── */
const Icon = ({ d, className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className ?? styles.fieldIcon}
    aria-hidden="true">
    <path d={d} />
  </svg>
);

const icons = {
  tag: "M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01",
  map: "M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  layers: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  clock: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20zm0-14v4l3 3",
  sofa: "M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3M2 11a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6H2v-6zM4 17v2M20 17v2",
  phone:
    "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z",
  dollar: "M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  image:
    "M21 15l-5-5L5 21M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 5h6M19 2v6",
  video:
    "M23 7l-7 5 7 5V7zM1 5h15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H1a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
  align: "M17 10H3M21 6H3M21 14H3M17 18H3",
  back: "M19 12H5M12 19l-7-7 7-7",
  link: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
};

const DURATIONS = ["Short Term", "Long Term"];
const FURNITURE = ["Furnished", "Unfurnished"];
const REQUIRED = [
  "name",
  "ward",
  "ward_location",
  "property_location",
  "category",
  "type",
  "duration",
  "furniture",
  "phone",
  "price",
];

const EMPTY_DESCRIPTION = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

const draftKey = (listingId) =>
  listingId ? `addListing:draft:edit:${listingId}` : "addListing:draft:new";

const serializeDraft = (form) => {
  const { images, video, ...rest } = form;
  return JSON.stringify(rest);
};

const normalizeDescription = (value) => {
  if (value && typeof value === "object" && value.type === "doc") {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    return {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: value }],
        },
      ],
    };
  }

  return EMPTY_DESCRIPTION;
};

const EMPTY = {
  name: "",
  ward: "",
  ward_location: "",
  property_location: "",
  category: "",
  type: "",
  duration: "",
  furniture: "",
  phone: "",
  price: "",
  description: EMPTY_DESCRIPTION,
  images: [null, null, null, null],
  video: null,
};

const FieldInput = ({
  icon,
  label,
  name,
  type = "text",
  value,
  onChange,
  hint,
  errors,
  placeholder,
  disabled,
}) => (
  <div className={styles.fieldRow}>
    <Icon d={icons[icon]} />
    <div className={styles.fieldBody}>
      <label className={styles.fieldLabel} htmlFor={name}>
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder ?? ""}
        disabled={disabled}
        className={`${styles.fieldInput} ${errors?.[name] ? styles.error : ""}`}
        autoComplete="off"
      />
      {hint && <span className={styles.fieldHint}>{hint}</span>}
      {errors?.[name] && (
        <span className={styles.fieldError}>{errors[name]}</span>
      )}
    </div>
  </div>
);

const FieldSelect = ({
  icon,
  label,
  name,
  options = [],
  value,
  onChange,
  errors,
  disabled,
}) => (
  <div className={styles.fieldRow}>
    <Icon d={icons[icon]} />
    <div className={styles.fieldBody}>
      <label className={styles.fieldLabel} htmlFor={name}>
        {label}
      </label>
      <select
        id={name}
        name={name}
        value={value}
        onChange={onChange}
        disabled={disabled}
        className={`${styles.fieldSelect} ${errors?.[name] ? styles.error : ""}`}>
        <option value="">
          {disabled ? "— select category first —" : "Select…"}
        </option>
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o} value={o}>
              {o}
            </option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
      {errors?.[name] && (
        <span className={styles.fieldError}>{errors[name]}</span>
      )}
    </div>
  </div>
);

const FieldTextarea = ({
  icon,
  label,
  name,
  value,
  onChange,
  errors,
  hint,
  disabled,
}) => (
  <div className={styles.fieldRow}>
    <Icon d={icons[icon]} />
    <div className={styles.fieldBody}>
      <label className={styles.fieldLabel} htmlFor={name}>
        {label}
      </label>
      <textarea
        id={name}
        name={name}
        value={value}
        onChange={onChange}
        disabled={disabled}
        className={`${styles.fieldTextarea} ${errors?.[name] ? styles.error : ""}`}
        rows={4}
      />
      {hint && <span className={styles.fieldHint}>{hint}</span>}
      {errors?.[name] && (
        <span className={styles.fieldError}>{errors[name]}</span>
      )}
    </div>
  </div>
);

const Section = ({ title, children }) => (
  <div className={styles.section}>
    <div className={styles.sectionHeader}>
      <span className={styles.sectionTitle}>{title}</span>
    </div>
    <div className={styles.sectionBody}>{children}</div>
  </div>
);

const ImageSlot = ({ file, onChange, label, disabled }) => {
  const preview = file ? URL.createObjectURL(file) : null;
  return (
    <label
      className={`${styles.uploadSlot} ${disabled ? styles.uploadSlotDisabled : ""}`}>
      {preview ? (
        <Image
          src={preview}
          width={20}
          height={30}
          alt="preview"
          className={styles.uploadSlotPreview}
        />
      ) : (
        <>
          <Icon d={icons.image} className={styles.uploadIcon} />
          <span>{label}</span>
        </>
      )}
      <input
        type="file"
        accept="image/*"
        onChange={onChange}
        disabled={disabled}
      />
    </label>
  );
};

const DiscardPopup = ({ onContinue, onDiscard }) => (
  <div className={styles.overlay}>
    <div className={styles.popup}>
      <p className={styles.popupTitle}>Discard changes?</p>
      <p className={styles.popupBody}>
        All entered listing data will be cleared. This cannot be undone.
      </p>
      <div className={styles.popupActions}>
        <button className={styles.popupDiscard} onClick={onDiscard}>
          Discard
        </button>
        <button className={styles.popupContinue} onClick={onContinue}>
          Continue editing
        </button>
      </div>
    </div>
  </div>
);

const isHeic = (file) =>
  file.type === "image/heic" ||
  file.type === "image/heif" ||
  /\.(heic|heif)$/i.test(file.name);

async function convertHeicToJpeg(file) {
  const heic2any = (await import("heic2any")).default;
  const converted = await heic2any({
    blob: file,
    toType: "image/jpeg",
    quality: 0.85,
  });
  // heic2any can return an array for multi-image HEIC containers — take the first frame.
  const blob = Array.isArray(converted) ? converted[0] : converted;
  return new File([blob], file.name.replace(/\.(heic|heif)$/i, ".jpg"), {
    type: "image/jpeg",
  });
}

export default function AddListing({
  prefill = null,
  onDone = null,
  onUploadStateChange = null,
  onFileProgress = null,
}) {
  const router = useRouter();
  const isEdit = !!prefill;

  const [filters, setFilters] = useState({ wards: [], categories: [] });
  const [filtersLoading, setFiltersLoading] = useState(true);
  const [filtersError, setFiltersError] = useState(null);

  useEffect(() => {
    fetch("/api/v1/listings/filters")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load filter options.");
        return res.json();
      })
      .then((json) => setFilters(json))
      .catch((err) => setFiltersError(err.message))
      .finally(() => setFiltersLoading(false));
  }, []);

  // Cleanup for the fake-progress interval timers (see startFakeProgress
  // below). Separate from the fetch effect above — do not merge.
  useEffect(() => {
    return () => {
      fakeProgressTimersRef.current.forEach(clearInterval);
      fakeProgressTimersRef.current.clear();
      stopPrepProgress();
    };
  }, []);

  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);
  const [showPopup, setShowPopup] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [webgl2, setWebgl2] = useState(true);
  useEffect(() => { setWebgl2(hasWebGL2()); }, []);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [checkoutData, setCheckoutData] = useState(null);
  const [fileProgress, setFileProgress] = useState({});
  const [uploadTotals, setUploadTotals] = useState({
    imagesTotalCount: 0,
    videoTotalCount: 0,
  });

  // Last progress-event timestamp per fileId — kept in a ref (not state) so
  // the high-frequency onprogress stream never triggers extra renders itself.
  const lastProgressAtRef = useRef(new Map());
  const fakeProgressTimersRef = useRef(new Map());
  const prepProgressTimerRef = useRef(null);

  useEffect(() => {
    if (!isDirty) return;
    const id = setTimeout(() => {
      try {
        localStorage.setItem(
          draftKey(isEdit ? prefill?.listing_id : null),
          serializeDraft(form),
        );
      } catch (err) {
        console.error("[AddListing] draft save failed:", err);
      }
    }, 600);
    return () => clearTimeout(id);
  }, [form, isDirty, isEdit, prefill]);

  useEffect(() => {
    const handler = (e) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  useEffect(() => {
    if (!prefill || filtersLoading) return;

    const wardMatch = filters.wards.find(
      (w) => String(w.ward_id) === String(prefill.listing_ward),
    );

    setForm({
      name: prefill.listing_name ?? "",
      ward: wardMatch?.ward_name ?? prefill.ward_display_name ?? "",
      ward_location: prefill.ward_location ?? "",
      property_location: prefill.location_url ?? "",
      category: prefill.listing_category ?? "",
      type: prefill.category_type ?? "",
      duration: prefill.rent_duration ?? "",
      furniture: prefill.furnishing ?? "",
      phone: String(prefill.phone_number ?? ""),
      price: prefill.price_kes ?? "",
      description: normalizeDescription(prefill.listing_description),
      images: [null, null, null, null],
      video: null,
    });
    setIsDirty(false);
  }, [prefill, filtersLoading, filters.wards]);

  useEffect(() => {
    if (isEdit) return;
    try {
      const saved = localStorage.getItem(draftKey(null));
      if (!saved) return;
      const parsed = JSON.parse(saved);
      setForm((prev) => ({
        ...prev,
        ...parsed,
        description: normalizeDescription(parsed.description),
      }));
      setIsDirty(true);
      toast.info("Restored your unsaved draft. Re-add images/video if needed.");
    } catch (err) {
      console.error("[AddListing] draft restore failed:", err);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const wardOptions = filters.wards.map((w) => ({
    value: w.ward_name,
    label: w.ward_name,
  }));
  const categoryOptions = filters.categories.map((c) => ({
    value: c.category_name,
    label: c.category_name,
  }));
  const selectedCategory = filters.categories.find(
    (c) => c.category_name === form.category,
  );
  const typeOptions = (selectedCategory?.types ?? []).map((t) => ({
    value: t.category_type_name,
    label: t.category_type_name,
  }));
  const CIRCUMFERENCE = 2 * Math.PI * 45; // radius 45

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setIsDirty(true);
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  }, []);

  const handleCategoryChange = useCallback((e) => {
    const { value } = e.target;
    setForm((prev) => ({ ...prev, category: value, type: "" }));
    setIsDirty(true);
    setErrors((prev) => ({ ...prev, category: undefined, type: undefined }));
  }, []);

  const handleImage = useCallback(async (index, e) => {
    const rawFile = e.target.files?.[0] ?? null;
    if (!rawFile) return;

    let file = rawFile;

    if (isHeic(rawFile)) {
      setErrors((prev) => ({ ...prev, [`image_${index}`]: undefined }));
      try {
        file = await convertHeicToJpeg(rawFile);
      } catch (err) {
        console.error("[AddListing] HEIC conversion failed:", err);
        setErrors((prev) => ({
          ...prev,
          [`image_${index}`]:
            "Could not process this HEIC photo. Try exporting as JPEG.",
        }));
        toast.error(
          "Could not process this HEIC photo. Try exporting as JPEG.",
        );
        return;
      }
    }

    setForm((prev) => {
      const images = [...prev.images];
      images[index] = file;
      return { ...prev, images };
    });
    setIsDirty(true);
    setErrors((prev) => ({ ...prev, [`image_${index}`]: undefined }));
  }, []);

  const handleVideo = useCallback((e) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;

    // 1) Allowlist check on MIME type and extension
    const allowedTypes = ["video/mp4", "video/webm", "video/quicktime"];
    const allowedExts = [".mp4", ".webm", ".mov"];
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
    const typeOk = allowedTypes.includes(file.type);
    const extOk = allowedExts.includes(ext);
    if (!typeOk && !extOk) {
      const msg = "This video format is not supported. Upload an MP4.";
      setErrors((prev) => ({ ...prev, video: msg }));
      toast.error(msg);
      e.target.value = "";
      return;
    }

    if (file.size > MAX_VIDEO_BYTES) {
      const maxMB = Math.round(MAX_VIDEO_BYTES / 1024 / 1024);
      setErrors((prev) => ({ ...prev, video: `Video exceeds ${maxMB} MB` }));
      toast.error(`Video exceeds ${maxMB} MB. Please upload a smaller file.`);
      e.target.value = "";
      return;
    }

    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    let timeoutId = null;

    const finish = (errMsg) => {
      if (settled) return;
      settled = true;
      if (timeoutId) clearTimeout(timeoutId);
      URL.revokeObjectURL(url);
      if (errMsg) {
        setErrors((prev) => ({ ...prev, video: errMsg }));
        toast.error(errMsg);
      }
      e.target.value = "";
    };

    video.onloadedmetadata = () => {
      if (video.videoWidth === 0 || video.videoHeight === 0) {
        finish("This video cannot be played in browsers. Re-record as MP4 (H.264) or convert it, then upload again.");
        return;
      }
      if (video.duration > MAX_VIDEO_SECONDS) {
        const maxMin = Math.round(MAX_VIDEO_SECONDS / 60);
        finish(`Video must be ${maxMin} minute${maxMin > 1 ? "s" : ""} or shorter`);
        return;
      }
      setForm((prev) => ({ ...prev, video: file }));
      setIsDirty(true);
      setErrors((prev) => ({ ...prev, video: undefined }));
      toast.success("Video added successfully.");
      finish();
    };

    video.onerror = () => {
      finish("Could not read this video file. Try a different format (MP4/H.264 recommended).");
    };

    timeoutId = setTimeout(() => {
      finish("This video cannot be played in browsers. Re-record as MP4 (H.264) or convert it, then upload again.");
    }, 8000);

    video.src = url;
  }, []);

  const triggerDiscard = () => setShowPopup(true);

  const confirmDiscard = () => {
    setForm(EMPTY);
    setErrors({});
    setIsDirty(false);
    setShowPopup(false);
    setServerError(null);
    clearDraft();
    toast.success("Data Discarded");
    if (isEdit && onDone) onDone();
  };

  const clearDraft = () => {
    try {
      localStorage.removeItem(draftKey(isEdit ? prefill?.listing_id : null));
    } catch (err) {
      console.error("[AddListing] draft clear failed:", err);
    }
  };

  const dismissPopup = () => setShowPopup(false);

  const handleBack = () => {
    if (isDirty) {
      setShowPopup(true);
    } else if (isEdit && onDone) {
      onDone();
    } else {
      router.back();
    }
  };

  const FAKE_CEILING_FRACTION = 0.9;
  const FAKE_TAU_MS = 1500;

  const PREP_CEILING_FRACTION = 0.85;
  const PREP_TAU_MS = 8000;

  const startPrepProgress = () => {
    const startedAt = Date.now();
    prepProgressTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const percent = Math.round(
        PREP_CEILING_FRACTION * 100 * (1 - Math.exp(-elapsed / PREP_TAU_MS)),
      );
      setUploadProgress((prev) => {
        if (!prev || prev.stage !== "Preparing upload") return prev;
        return { ...prev, percent };
      });
    }, 150);
  };

  const stopPrepProgress = () => {
    if (prepProgressTimerRef.current) {
      clearInterval(prepProgressTimerRef.current);
      prepProgressTimerRef.current = null;
    }
  };

  const startFakeProgress = (fileId, total) => {
    const startedAt = Date.now();

    const tick = () => {
      const elapsed = Date.now() - startedAt;
      const ceiling = total * FAKE_CEILING_FRACTION;
      const fakeLoaded = ceiling * (1 - Math.exp(-elapsed / FAKE_TAU_MS));

      setFileProgress((prev) => {
        const entry = prev[fileId];
        if (!entry || entry.status !== "uploading") return prev;
        return { ...prev, [fileId]: { ...entry, fakeLoaded } };
      });
    };

    fakeProgressTimersRef.current.set(fileId, setInterval(tick, 150));
  };

  const stopFakeProgress = (fileId) => {
    const timer = fakeProgressTimersRef.current.get(fileId);
    if (timer) {
      clearInterval(timer);
      fakeProgressTimersRef.current.delete(fileId);
    }
  };

  const handleFileProgress = (event) => {
    const prevEntry = fileProgress[event.fileId];
    const now = Date.now();
    const lastAt = lastProgressAtRef.current.get(event.fileId);
    const deltaSeconds = lastAt === undefined ? 0 : (now - lastAt) / 1000;
    lastProgressAtRef.current.set(event.fileId, now);

    const instantSpeed =
      prevEntry && deltaSeconds > 0
        ? Math.max(0, event.loaded - prevEntry.realLoaded) / deltaSeconds
        : 0;
    const speed = (prevEntry?.speed ?? 0) * 0.7 + instantSpeed * 0.3;

    setFileProgress((prev) => ({
      ...prev,
      [event.fileId]: {
        ...prev[event.fileId],
        type: event.type,
        realLoaded: event.loaded,
        total: event.total,
        status: "uploading",
        speed,
      },
    }));
  };

  const uploadStats = useMemo(() => {
    const stats = {
      imagesLoaded: 0,
      imagesTotal: 0,
      imagesSpeed: 0,
      imagesDoneCount: 0,
      imagesTotalCount: 0,
      videoLoaded: 0,
      videoTotal: 0,
      videoSpeed: 0,
      videoDoneCount: 0,
      videoTotalCount: 0,
    };

    for (const entry of Object.values(fileProgress)) {
      const prefix = entry.type === "video" ? "video" : "images";
      const displayedLoaded = Math.max(
        entry.realLoaded ?? 0,
        entry.fakeLoaded ?? 0,
      );
      stats[`${prefix}Loaded`] += displayedLoaded;
      stats[`${prefix}Total`] += entry.total ?? 0;
      if (entry.status === "uploading")
        stats[`${prefix}Speed`] += entry.speed ?? 0;
      if (entry.status === "done") stats[`${prefix}DoneCount`] += 1;
    }

    return {
      ...stats,
      imagesTotalCount: uploadTotals.imagesTotalCount,
      videoTotalCount: uploadTotals.videoTotalCount,
    };
  }, [fileProgress, uploadTotals]);

  const hasSelectedImages = form.images.some(
    (file) => file instanceof File && file.size > 0,
  );

  const hasDescriptionContent = (document) => {
    const getText = (node) => {
      if (!node) return "";
      if (node.type === "text") return node.text ?? "";
      return (node.content ?? []).map(getText).join(" ");
    };

    return Boolean(
      document?.type === "doc" && getText(document).trim().length > 0,
    );
  };

  const validate = () => {
    const errs = {};
    const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

    REQUIRED.forEach((field) => {
      if (!form[field] || String(form[field]).trim() === "") {
        errs[field] = "Required";
      }
    });

    if (!hasDescriptionContent(form.description)) {
      errs.description = "Required";
    }

    if (form.phone && !/^\d{6,15}$/.test(form.phone.replace(/\s/g, ""))) {
      errs.phone = "Enter a valid phone number";
    }

    if (form.price && isNaN(Number(form.price))) {
      errs.price = "Must be a number";
    }

    if (
      form.property_location &&
      !isValidLocation(form.property_location)
    ) {
      errs.property_location = "Must be a valid location";
    }

    form.images.forEach((file, i) => {
      if (isEdit && file === null) return;
      if (!(file instanceof File) || file.size === 0) {
        errs[`image_${i}`] = `Image ${i + 1} is required`;
        toast.warning(`Image ${i + 1} is required`);
      } else if (file.size > MAX_BYTES) {
        errs[`image_${i}`] = `Image ${i + 1} exceeds 10 MB`;
        toast.error(`Image ${i + 1} exceeds 10 MB`);
      }
    });

    if (form.video instanceof File && form.video.size > MAX_VIDEO_BYTES) {
      const maxMB = Math.round(MAX_VIDEO_BYTES / 1024 / 1024);
      errs.video = `Video exceeds ${maxMB} MB`;
      toast.error(`Video exceeds ${maxMB} MB`);
    }

    return errs;
  };

  const handleSubmit = async () => {
    const validationErrors = validate();

    // Validation is the single gate before any listing or upload request.
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    setServerError(null);

    try {
      if (isEdit) {
        const selectedWard = filters.wards.find(
          (w) => w.ward_name === form.ward,
        );

        // Only changed slots go up as files — matches finalize's merge-by-position.
        const fileObjects = form.images
          .map((f, i) =>
            f instanceof File ? { file: f, type: "image", position: i } : null,
          )
          .filter(Boolean);
        if (form.video instanceof File) {
          fileObjects.push({ file: form.video, type: "video", position: 0 });
        }
        const files = fileObjects.map(({ file, type, position }) => ({
          filename: file.name,
          contentType: file.type,
          fileSize: file.size,
          type,
          position,
        }));

        setUploadProgress({ stage: "Preparing upload", percent: 0 });
        onUploadStateChange?.(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
        startPrepProgress();

        // Step 1: PATCH metadata  request upload targets for changed files only.
        const patchRes = await fetch(`/api/v1/listings/${prefill.listing_id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            property_name: form.name,
            ward_name: form.ward,
            ward_id: selectedWard?.ward_id ?? "",
            ward_location: form.ward_location,
            property_location: form.property_location,
            category_name: form.category,
            category_type_name: form.type,
            rent_duration: form.duration,
            property_interior: form.furniture,
            phone_number: form.phone.replace(/\s/g, ""),
            property_price: form.price,
            description: form.description,
            files,
          }),
        });
        const patchText = await patchRes.text();
        let patchJson;
        try {
          patchJson = JSON.parse(patchText);
        } catch {
          stopPrepProgress();
          throw new Error(
            `Non-JSON response (${patchRes.status}): ${patchText.slice(0, 200)}`,
          );
        }
        stopPrepProgress();
        if (!patchRes.ok)
          throw new Error(patchJson.error ?? "Failed to update listing.");

        const uploadTargets = patchJson.uploadTargets ?? [];

        if (uploadTargets.length === 0) {
          // Nothing to upload — text-only edit. Skip straight to completion.
          setUploadProgress({ stage: "Saving", percent: 100 });
          await new Promise((r) => setTimeout(r, 300));
          setUploadProgress({ stage: "Done", percent: 100 });
          await new Promise((r) => setTimeout(r, 300));
        } else {
          setUploadTotals({
            imagesTotalCount: uploadTargets.filter((t) => t.type === "image")
              .length,
            videoTotalCount: uploadTargets.filter((t) => t.type === "video")
              .length,
          });

          setUploadProgress({ stage: "Uploading", percent: 0 });

          const putFile = (target, index) =>
            new Promise((resolve, reject) => {
              const file = fileObjects.find(
                (f) => f.position === target.position && f.type === target.type,
              )?.file;

              const start = () => {
                const xhr = new XMLHttpRequest();
                xhr.open("PUT", target.uploadUrl, true);
                xhr.setRequestHeader("Content-Type", file.type);
                xhr.setRequestHeader(
                  "Cache-Control",
                  "public, max-age=31536000, immutable",
                );

                setFileProgress((prev) => ({
                  ...prev,
                  [target.key]: {
                    type: target.type,
                    realLoaded: 0,
                    fakeLoaded: 0,
                    total: file.size,
                    status: "uploading",
                    speed: 0,
                  },
                }));
                startFakeProgress(target.key, file.size);

                xhr.upload.onprogress = (event) => {
                  handleFileProgress({
                    fileId: target.key,
                    type: target.type,
                    loaded: event.loaded,
                    total: event.total,
                  });
                  onFileProgress?.({
                    fileId: target.key,
                    type: target.type,
                    loaded: event.loaded,
                    total: event.total,
                  });
                };

                xhr.onload = () => {
                  stopFakeProgress(target.key);
                  if (xhr.status >= 200 && xhr.status <= 299) {
                    setFileProgress((prev) => ({
                      ...prev,
                      [target.key]: {
                        ...prev[target.key],
                        status: "done",
                        realLoaded: prev[target.key]?.total,
                      },
                    }));
                    resolve();
                  } else {
                    setFileProgress((prev) => ({
                      ...prev,
                      [target.key]: { ...prev[target.key], status: "failed" },
                    }));
                    reject(
                      new Error(
                        `Upload failed for ${file.name} (status ${xhr.status})`,
                      ),
                    );
                  }
                };

                xhr.onerror = () => {
                  stopFakeProgress(target.key);
                  setFileProgress((prev) => ({
                    ...prev,
                    [target.key]: { ...prev[target.key], status: "failed" },
                  }));
                  reject(
                    new Error(`Network error while uploading ${file.name}`),
                  );
                };

                xhr.send(file);
              };

              if (index === 0) start();
              else setTimeout(start, index * 120);
            });

          await Promise.all(
            uploadTargets.map((target, index) => putFile(target, index)),
          );

          setUploadProgress({ stage: "Saving", percent: 100 });

          const finalizeRes = await fetch("/api/v1/listings/finalize", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              listing_id: prefill.listing_id,
              uploads: uploadTargets.map((t) => ({
                key: t.key,
                publicUrl: t.publicUrl,
                position: t.position,
                type: t.type,
              })),
            }),
          });
          const finalizeJson = await finalizeRes.json();
          if (!finalizeRes.ok)
            throw new Error(finalizeJson.error ?? "Failed to finalize edit.");

           setUploadProgress({ stage: "Done", percent: 100 });
           (await new Promise((r) => setTimeout(r, 300)));
        }

        invalidateMyListingsCache();
        setUploadProgress(null);
        onUploadStateChange?.(false);
        toast.success("Listing updated!");
        clearDraft();
        onDone?.();
      } else {
        const selectedWard = filters.wards.find(
          (w) => w.ward_name === form.ward,
        );

        // Build files metadata array (non-null images  optional video), in the
        // same order as the actual File objects we'll PUT directly to R2 later.
        // Each entry is tagged by type so finalize can split images vs video.
        const fileObjects = form.images
          .filter(Boolean)
          .map((f) => ({ file: f, type: "image" }));
        if (form.video) fileObjects.push({ file: form.video, type: "video" });
        const files = fileObjects.map(({ file, type }) => ({
          filename: file.name,
          contentType: file.type,
          fileSize: file.size,
          type,
        }));

        // Show overlay
        setUploadProgress({ stage: "Preparing upload", percent: 0 });
        onUploadStateChange?.(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
        startPrepProgress();

        // Step 1: POST JSON to /api/v1/listings — listing fields  files metadata.
        console.log("[AddListing] create request body:", {
          property_name: form.name,
          ward_id: selectedWard?.ward_id ?? "",
          ward_name: form.ward,
          category_id: form.category,
          property_type_id: form.type,
          property_price: form.price,
          phone_number: form.phone.replace(/\s/g, ""),
          files: fileObjects.length,
        });
        const listingRes = await fetch("/api/v1/listings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            property_name: form.name,
            ward_name: form.ward,
            ward_id: selectedWard?.ward_id ?? "",
            ward_location: form.ward_location,
            property_location: form.property_location,
            category_name: form.category,
            category_type_name: form.type,
            rent_duration: form.duration,
            property_interior: form.furniture,
            phone_number: form.phone.replace(/\s/g, ""),
            property_price: form.price,
            description: form.description,
            files,
          }),
        });
        const listingJson = await listingRes.json();
        stopPrepProgress();
        if (!listingRes.ok)
          throw new Error(listingJson.error ?? "Failed to create listing.");

        const listingId = listingJson.listing_id;
        const uploadTargets = listingJson.uploadTargets;

        // Pre-flight totals from Step 1's response — known before any XHR
        // fires, so "x of N" readouts are correct before the first byte moves.
        setUploadTotals({
          imagesTotalCount: uploadTargets.filter((t) => t.type === "image")
            .length,
          videoTotalCount: uploadTargets.filter((t) => t.type === "video")
            .length,
        });

        // Step 2: browser PUTs each file directly to its uploadUrl, in parallel.
        // One PUT attempt per file, no retries. Vercel never touches file bytes.
        setUploadProgress({ stage: "Uploading", percent: 0 });

        const putFile = (target, index) =>
          new Promise((resolve, reject) => {
            const file = fileObjects[target.position].file;

            const start = () => {
              const xhr = new XMLHttpRequest();
              xhr.open("PUT", target.uploadUrl, true);
              xhr.setRequestHeader("Content-Type", file.type);
              xhr.setRequestHeader(
                "Cache-Control",
                "public, max-age=31536000, immutable",
              );

              setFileProgress((prev) => ({
                ...prev,
                [target.key]: {
                  type: target.type,
                  realLoaded: 0,
                  fakeLoaded: 0,
                  total: file.size,
                  status: "uploading",
                  speed: 0,
                },
              }));
              startFakeProgress(target.key, file.size);

              xhr.upload.onprogress = (event) => {
                handleFileProgress({
                  fileId: target.key,
                  type: target.type,
                  loaded: event.loaded,
                  total: event.total,
                });
                onFileProgress?.({
                  fileId: target.key,
                  type: target.type,
                  loaded: event.loaded,
                  total: event.total,
                });
              };

              xhr.onload = () => {
                stopFakeProgress(target.key);
                if (xhr.status >= 200 && xhr.status <= 299) {
                  setFileProgress((prev) => ({
                    ...prev,
                    [target.key]: {
                      ...prev[target.key],
                      status: "done",
                      realLoaded: prev[target.key]?.total,
                    },
                  }));
                  resolve();
                } else {
                  setFileProgress((prev) => ({
                    ...prev,
                    [target.key]: {
                      ...prev[target.key],
                      status: "failed",
                    },
                  }));
                  reject(
                    new Error(
                      `Upload failed for ${file.name} (status ${xhr.status})`,
                    ),
                  );
                }
              };

              xhr.onerror = () => {
                stopFakeProgress(target.key);
                setFileProgress((prev) => ({
                  ...prev,
                  [target.key]: {
                    ...prev[target.key],
                    status: "failed",
                  },
                }));
                reject(new Error(`Network error while uploading ${file.name}`));
              };

              xhr.send(file);
            };

            if (index === 0) {
              start();
            } else {
              setTimeout(start, index * 120);
            }
          });

        try {
          await Promise.all(
            uploadTargets.map((target, index) => putFile(target, index)),
          );
        } catch (uploadErr) {
          // At least one file failed — the listing row exists with no media.
          // Clean it up via the guarded cancel route so it doesn't sit orphaned.
          try {
            await fetch(`/api/v1/listings/${listingId}/cancel`, {
              method: "POST",
              credentials: "include",
            });
          } catch (cancelErr) {
            console.error(
              "[AddListing] cleanup after failed upload also failed:",
              cancelErr,
            );
          }
          throw uploadErr;
        }

        // Step 3: POST JSON to /api/v1/listings/finalize with the uploads taken
        // directly from step 1's response — do not reconstruct or guess values.
        setUploadProgress({ stage: "Saving", percent: 100 }); // was 'Confirming'
        const finalizeRes = await fetch("/api/v1/listings/finalize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            listing_id: listingId,
            uploads: uploadTargets.map((t) => ({
              key: t.key,
              publicUrl: t.publicUrl,
              position: t.position,
              type: t.type,
            })),
          }),
        });
        const finalizeJson = await finalizeRes.json();
        if (!finalizeRes.ok)
          throw new Error(finalizeJson.error ?? "Failed to finalize listing.");

        // New listing now exists and will appear in My Listings — invalidate
        // so the next mount of ListingsPanel does a full fetch with skeleton
        // instead of serving stale cached data.
        invalidateMyListingsCache();

        setUploadProgress({ stage: "Confirming", percent: 100 });
        await new Promise((r) => setTimeout(r, 400));

        setUploadProgress({ stage: "Completing", percent: 100 });
        await new Promise((r) => setTimeout(r, 400));

        setUploadProgress({ stage: "Done", percent: 100 });
        await new Promise((r) => setTimeout(r, 400));

        setUploadProgress(null);
        onUploadStateChange?.(false);
        setCheckoutData({
          listingId: listingId,
          categoryName: listingJson.listing_category,
          propertyLabel: listingJson.listing_category,
        });
        onUploadStateChange?.(true);
      }
    } catch (err) {
      stopPrepProgress();
      setServerError(err.message);
      setUploadProgress(null);
      onUploadStateChange?.(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckoutClose = () => {
    setCheckoutData(null);
    onUploadStateChange?.(false);
    setForm(EMPTY);
    setIsDirty(false);
    clearDraft();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCheckoutPaid = () => {
    toast.success("Property posted successfully!");
    handleCheckoutClose();
  };

  return (
    <div className={styles.root}>
      <div className={styles.topBar}>
        <h1 className={styles.pageTitle}>
          {isEdit ? "Edit Listing" : "Post a property"}
        </h1>
        {(isDirty || isEdit) && (
          <div className={styles.topActions}>
            <button className={styles.backBtn} onClick={handleBack}>
              Back
            </button>
            {isDirty && (
              <button className={styles.discardBtn} onClick={triggerDiscard}>
                Discard
              </button>
            )}
          </div>
        )}
      </div>

      {serverError && <p className={styles.errorBanner}>{serverError}</p>}
      {filtersError && (
        <p className={styles.errorBanner}>
          Could not load options: {filtersError}
        </p>
      )}

      <div>
        {uploadProgress ? (
           <UploadOverlay
            onCancel={() => {}}
            uploadProgress={uploadProgress}
            fileProgress={fileProgress}
            uploadStats={uploadStats}
          />
        ) : checkoutData ? (
          <CheckoutPopup
            listingId={checkoutData.listingId}
            categoryName={checkoutData.categoryName}
            propertyLabel={checkoutData.propertyLabel}
            onClose={handleCheckoutClose}
            onPaid={handleCheckoutPaid}
          />
        ) : (
          <>
            <div className={styles.sectionsGrid}>
              <Section title="Details">
                <FieldInput
                  icon="tag"
                  label="Property Name"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  errors={errors}
                  placeholder="e.g. Westlands 2BR Apartment"
                />
                <FieldSelect
                  icon="map"
                  label="Ward Name"
                  name="ward"
                  options={wardOptions}
                  value={form.ward}
                  onChange={handleChange}
                  errors={errors}
                  disabled={filtersLoading}
                />
                <FieldInput
                  icon="map"
                  label="Ward Location"
                  name="ward_location"
                  value={form.ward_location}
                  onChange={handleChange}
                  errors={errors}
                  placeholder="e.g. Opposite Total Petrol Station"
                  hint="Specific street or landmark within the ward"
                />
                <div className={styles.fieldRow}>
                  <Icon d={icons.map} />
                  <div className={styles.fieldBody}>
                    <label
                      className={styles.fieldLabel}
                      htmlFor="property_location">
                      Property Location
                    </label>
                    {webgl2 === false ? (
                      <LocationPasteField
                        value={form.property_location || ""}
                        onChange={(coords) => {
                          setForm((prev) => ({
                            ...prev,
                            property_location: coords,
                          }));
                          setErrors((prev) => ({
                            ...prev,
                            property_location: undefined,
                          }));
                        }}
                      />
                    ) : (
                      <>
                        <div className={styles.locationRow}>
                          <input
                            id="property_location"
                            name="property_location"
                            readOnly
                            value={(() => {
                              const v = form.property_location;
                              if (!v) return "";
                              if (isValidLocation(v)) {
                                const loc = parseLocation(v);
                                if (loc.type === "url")
                                  return "Saved Google Maps link";
                                return formatCoords(loc);
                              }
                              return v;
                            })()}
                            placeholder="No location selected"
                            className={`${styles.fieldInput} ${errors.property_location ? styles.error : ""}`}
                          />
                          <button
                            type="button"
                            className={styles.locationBtn}
                            onClick={() => setShowPicker(true)}>
                            <Icon d={icons.map} />
                            {form.property_location && form.property_location.trim()
                              ? "Change location"
                              : "Pin location"}
                          </button>
                        </div>
                        {showPicker && (
                          <LocationPicker
                            open={showPicker}
                            value={form.property_location || ""}
                            onConfirm={(coords) => {
                              setForm((prev) => ({
                                ...prev,
                                property_location: coords,
                              }));
                              setErrors((prev) => ({
                                ...prev,
                                property_location: undefined,
                              }));
                              setShowPicker(false);
                            }}
                            onClose={() => setShowPicker(false)}
                          />
                        )}
                      </>
                    )}
                    {errors.property_location && (
                      <span className={styles.fieldError}>
                        {errors.property_location}
                      </span>
                    )}
                  </div>
                </div>
                <FieldSelect
                  icon="grid"
                  label="Property Category"
                  name="category"
                  options={categoryOptions}
                  value={form.category}
                  onChange={handleCategoryChange}
                  errors={errors}
                  disabled={filtersLoading}
                />
                <FieldSelect
                  icon="layers"
                  label="Property Type"
                  name="type"
                  options={typeOptions}
                  value={form.type}
                  onChange={handleChange}
                  errors={errors}
                  disabled={!form.category || filtersLoading}
                />
                <FieldSelect
                  icon="clock"
                  label="Rent Duration"
                  name="duration"
                  options={DURATIONS}
                  value={form.duration}
                  onChange={handleChange}
                  errors={errors}
                />
                <FieldSelect
                  icon="sofa"
                  label="Property Furnishing"
                  name="furniture"
                  options={FURNITURE}
                  value={form.furniture}
                  onChange={handleChange}
                  errors={errors}
                />
              </Section>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "1rem",
                }}>
                <Section title="Contact & pricing">
                  <div className={styles.fieldRow}>
                    <Icon d={icons.phone} />
                    <div className={styles.fieldBody}>
                      <label className={styles.fieldLabel} htmlFor="phone">
                        Phone
                      </label>
                      <div className={styles.phoneGroup}>
                        <input
                          value="+254"
                          readOnly
                          className={`${styles.fieldInput} ${styles.phonePrefix}`}
                          aria-label="Country code"
                        />
                        <input
                          id="phone"
                          name="phone"
                          type="tel"
                          value={form.phone}
                          onChange={handleChange}
                          placeholder="7XX XXX XXX"
                          className={`${styles.fieldInput} ${errors.phone ? styles.error : ""}`}
                        />
                      </div>
                      {errors.phone && (
                        <span className={styles.fieldError}>
                          {errors.phone}
                        </span>
                      )}
                    </div>
                  </div>
                  <FieldInput
                    icon="dollar"
                    label="Price (KES)"
                    name="price"
                    type="number"
                    value={form.price}
                    onChange={handleChange}
                    errors={errors}
                    placeholder="e.g. 45000"
                    hint="Monthly rent or sale price"
                  />
                </Section>

                <Section title="Media">
                  <div className={styles.fieldRow}>
                    <Icon d={icons.image} />
                    <div className={styles.fieldBody}>
                      <span className={styles.fieldLabel}>
                        {isEdit
                          ? "Images (upload to replace)"
                          : "Property Images (3 required)"}
                      </span>
                      <div className={styles.imageGroup}>
                        {form.images.map((file, i) => (
                          <div key={i}>
                            <ImageSlot
                              file={file}
                              label={`Img ${i + 1}`}
                              onChange={(e) => handleImage(i, e)}
                            />
                            {errors[`image_${i}`] && (
                              <span className={styles.fieldError}>
                                {errors[`image_${i}`]}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className={styles.fieldRow}>
                    <Icon d={icons.video} />
                    <div className={styles.fieldBody}>
                      <span className={styles.fieldLabel}>Property Video</span>
                      <div className={styles.imageGroup}>
                        <label className={styles.uploadSlot}>
                          <Icon d={icons.video} className={styles.uploadIcon} />
                          <span>
                            {form.video
                              ? form.video.name.slice(0, 10) + "…"
                              : "Upload"}
                          </span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            onChange={handleVideo}
                          />
                        </label>
                      </div>
                      {isEdit && prefill?.video_url && prefill.video_url.toLowerCase().endsWith('.3gp') && (
                        <span className={styles.fieldNotice}>
                          Existing video is .3gp and may not play. Upload an MP4/WebM/MOV replacement.
                        </span>
                      )}
                      {errors.video && (
                        <span className={styles.fieldError}>
                          {errors.video}
                        </span>
                      )}
                    </div>
                  </div>
                </Section>
              </div>
            </div>

            <Section title="Description">
              <div className={styles.fieldRow}>
                <Icon d={icons.align} />
                <div className={styles.fieldBody}>
                  <label
                    className={styles.fieldLabel}
                    htmlFor="description-editor">
                    Property Description
                  </label>

                  <RichTextEditor
                    value={form.description}
                    disabled={submitting}
                    onChange={(description) => {
                      setForm((previous) => ({ ...previous, description }));
                      setIsDirty(true);
                      setErrors((previous) => ({
                        ...previous,
                        description: undefined,
                      }));
                    }}
                  />

                  <span className={styles.fieldHint}>
                    Highlight key features, nearby amenities, access, and other
                    details.
                  </span>

                  {errors.description && (
                    <span className={styles.fieldError}>
                      {errors.description}
                    </span>
                  )}
                </div>
              </div>
            </Section>

            <div className={styles.section} style={{ marginTop: 8 }}>
              <div className={styles.submitRow}>
                <button
                  className={styles.submitBtn}
                  onClick={handleSubmit}
                  disabled={submitting}>
                  {submitting
                    ? isEdit
                      ? "Saving…"
                      : "Posting…"
                    : isEdit
                      ? "SAVE CHANGES"
                      : "POST PROPERTY"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {showPopup && (
        <DiscardPopup onContinue={dismissPopup} onDiscard={confirmDiscard} />
      )}
    </div>
  );
}
