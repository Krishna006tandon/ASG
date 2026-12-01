"use client";

import { useState, useEffect, useCallback } from 'react';
import { getBookCoverUrl } from '@/lib/imageHelper';
import styles from './BookThumbnailGallery.module.css';

export default function BookThumbnailGallery({
  thumbnails = [],
  title = 'Book',
  variant = 'card', // 'card' | 'compact' | 'spotlight'
  badge = null,
  fallback = null,
  wrapperStyle = {},
  enableLightbox = true,
}) {
  const thumbKey = `${title}::${Array.isArray(thumbnails) ? thumbnails.join('|') : ''}`;
  const [prevThumbKey, setPrevThumbKey] = useState(thumbKey);
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState({});
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (thumbKey !== prevThumbKey) {
    setPrevThumbKey(thumbKey);
    setActiveIndex(0);
    setFailedUrls({});
  }

  const validThumbnails = (Array.isArray(thumbnails) ? thumbnails : [])
    .filter((url) => typeof url === 'string' && url.trim() && !failedUrls[url]);

  const safeIndex = activeIndex < validThumbnails.length ? activeIndex : 0;

  const handlePrev = useCallback((e) => {
    if (e) e.stopPropagation();
    if (validThumbnails.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + validThumbnails.length) % validThumbnails.length);
  }, [validThumbnails.length]);

  const handleNext = useCallback((e) => {
    if (e) e.stopPropagation();
    if (validThumbnails.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % validThumbnails.length);
  }, [validThumbnails.length]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowLeft') handlePrev();
      if (e.key === 'ArrowRight') handleNext();
    };
    window.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxOpen, handlePrev, handleNext]);

  const stageVariantClass =
    variant === 'spotlight'
      ? styles.stageSpotlight
      : variant === 'compact'
        ? styles.stageCompact
        : styles.stageCard;

  if (validThumbnails.length === 0) {
    if (fallback) {
      return <div className={styles.wrapper} style={wrapperStyle}>{fallback}</div>;
    }
    return (
      <div className={styles.wrapper} style={wrapperStyle}>
        <div className={`${styles.stage} ${stageVariantClass}`}>
          <span className={styles.fallbackLetter}>{title?.[0] || 'B'}</span>
        </div>
      </div>
    );
  }

  const currentUrl = validThumbnails[safeIndex] || validThumbnails[0];
  const hasMultiple = validThumbnails.length > 1;

  return (
    <div className={styles.wrapper} style={wrapperStyle}>
      <div className={`${styles.stage} ${stageVariantClass}`}>
        <img
          src={getBookCoverUrl(currentUrl)}
          alt={hasMultiple ? `${title} - View ${safeIndex + 1}` : title}
          className={`${styles.mainImage} ${enableLightbox ? styles.clickableImage : ''}`}
          onClick={() => {
            if (enableLightbox) setLightboxOpen(true);
          }}
          onError={() => {
            setFailedUrls((prev) => ({ ...prev, [currentUrl]: true }));
          }}
        />

        {badge}

        {hasMultiple && (
          <>
            <button
              type="button"
              className={`${styles.navBtn} ${styles.prevBtn}`}
              onClick={handlePrev}
              aria-label="Previous thumbnail"
            >
              ‹
            </button>
            <button
              type="button"
              className={`${styles.navBtn} ${styles.nextBtn}`}
              onClick={handleNext}
              aria-label="Next thumbnail"
            >
              ›
            </button>
            <span className={styles.countBadge}>
              {safeIndex + 1} / {validThumbnails.length}
            </span>
          </>
        )}

        {enableLightbox && (
          <button
            type="button"
            className={styles.zoomHint}
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(true);
            }}
            title="View full image"
          >
            🔍 Zoom
          </button>
        )}
      </div>

      {hasMultiple && (
        <div className={styles.thumbStrip}>
          {validThumbnails.map((url, idx) => (
            <button
              key={`${url}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`${styles.thumbBtn} ${idx === safeIndex ? styles.thumbBtnActive : ''}`}
              aria-label={`View thumbnail ${idx + 1}`}
            >
              <img
                src={getBookCoverUrl(url)}
                alt={`${title} thumbnail ${idx + 1}`}
                className={styles.thumbImg}
              />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && (
        <div
          className={styles.lightboxOverlay}
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${title} images`}
        >
          <div className={styles.lightboxHeader} onClick={(e) => e.stopPropagation()}>
            <div className={styles.lightboxTitle}>
              {title} {hasMultiple ? `(${safeIndex + 1} of ${validThumbnails.length})` : ''}
            </div>
            <button
              type="button"
              className={styles.lightboxClose}
              onClick={() => setLightboxOpen(false)}
              aria-label="Close image preview"
            >
              &times;
            </button>
          </div>

          <div className={styles.lightboxStage} onClick={(e) => e.stopPropagation()}>
            {hasMultiple && (
              <button
                type="button"
                className={styles.lightboxNavBtn}
                style={{ left: '12px' }}
                onClick={handlePrev}
                aria-label="Previous image"
              >
                ‹
              </button>
            )}
            <img
              src={getBookCoverUrl(currentUrl)}
              alt={`${title} preview ${safeIndex + 1}`}
              className={styles.lightboxImg}
            />
            {hasMultiple && (
              <button
                type="button"
                className={styles.lightboxNavBtn}
                style={{ right: '12px' }}
                onClick={handleNext}
                aria-label="Next image"
              >
                ›
              </button>
            )}
          </div>

          {hasMultiple && (
            <div className={styles.lightboxStrip} onClick={(e) => e.stopPropagation()}>
              {validThumbnails.map((url, idx) => (
                <button
                  key={`lb-${url}-${idx}`}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`${styles.thumbBtn} ${idx === safeIndex ? styles.thumbBtnActive : ''}`}
                >
                  <img
                    src={getBookCoverUrl(url)}
                    alt={`${title} thumbnail ${idx + 1}`}
                    className={styles.thumbImg}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
