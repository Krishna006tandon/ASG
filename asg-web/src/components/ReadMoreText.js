"use client";

import { useState, useRef, useEffect } from 'react';

export default function ReadMoreText({
  text,
  lines = 3,
  className = '',
  style = {},
  textStyle = {},
  buttonColor = '#7942B5',
  stopPropagation = false,
  expandLabel = 'Read more',
  collapseLabel = 'Read less',
}) {
  const [prevText, setPrevText] = useState(text);
  const [expanded, setExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const textRef = useRef(null);

  if (text !== prevText) {
    setPrevText(text);
    setExpanded(false);
    setIsTruncated(false);
  }

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;

    const checkOverflow = () => {
      if (!expanded && textRef.current) {
        // +2px tolerance for sub-pixel rounding across browsers
        setIsTruncated(textRef.current.scrollHeight > textRef.current.clientHeight + 2);
      }
    };

    const rafId = requestAnimationFrame(checkOverflow);

    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(checkOverflow);
      observer.observe(el);
    }
    window.addEventListener('resize', checkOverflow);

    return () => {
      cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', checkOverflow);
    };
  }, [text, lines, expanded]);

  if (!text) return null;

  const clampStyle = expanded
    ? {
        margin: 0,
        whiteSpace: 'pre-line',
        wordBreak: 'break-word',
        ...textStyle,
      }
    : {
        margin: 0,
        display: '-webkit-box',
        WebkitLineClamp: lines,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        whiteSpace: 'pre-line',
        wordBreak: 'break-word',
        ...textStyle,
      };

  const handleToggle = (e) => {
    if (stopPropagation) {
      e.stopPropagation();
    }
    setExpanded((prev) => !prev);
  };

  return (
    <div className={className} style={style}>
      <p ref={textRef} style={clampStyle}>
        {text}
      </p>
      {(isTruncated || expanded) && (
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={expanded}
          style={{
            background: 'none',
            border: 'none',
            padding: '0.25rem 0 0 0',
            margin: 0,
            color: buttonColor,
            fontSize: '0.84rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            textDecoration: 'underline',
            textUnderlineOffset: '2px',
          }}
        >
          {expanded ? collapseLabel : expandLabel}
        </button>
      )}
    </div>
  );
}
