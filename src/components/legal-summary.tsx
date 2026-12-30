"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import s from "./legal.module.css";

/** Where the eye reads, from the top of the window. */
const READING_LINE = 0.3;

/**
 * The summary, drawn like a board: the pawn stands on the section being read.
 * A column on a computer, a bar that stays at the top on a phone.
 */
export function LegalSummary({ items }: { items: { id: string; title: string }[] }) {
  const [current, setCurrent] = useState(0);
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLOListElement>(null);
  /** The section just chosen: a short one near the end never reaches the top. */
  const chosen = useRef<number | null>(null);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      if (chosen.current !== null) {
        setCurrent(chosen.current);
        return;
      }
      const { innerHeight, scrollY } = window;
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
      const passed = items.filter(({ id }) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        return top !== undefined && top <= innerHeight * READING_LINE;
      }).length;
      setCurrent(atEnd && scrollY > 0 ? items.length - 1 : Math.max(0, passed - 1));
    };
    const later = () => {
      frame ||= requestAnimationFrame(read);
    };
    /** The reader moves by hand again. */
    const free = () => {
      chosen.current = null;
    };
    const close = (event: Event) => {
      if (event.target instanceof Node && nav.current?.contains(event.target)) return;
      setOpen(false);
    };

    later();
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    const byHand = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
    byHand.forEach((name) => window.addEventListener(name, free, { passive: true }));
    document.addEventListener("pointerdown", close);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
      byHand.forEach((name) => window.removeEventListener(name, free));
      document.removeEventListener("pointerdown", close);
    };
  }, [items]);

  // The list may be longer than the window: the pawn stays in sight.
  useEffect(() => {
    const box = list.current;
    const place = box?.children[current];
    if (!box || !(place instanceof HTMLElement)) return;
    box.scrollTop = place.offsetTop - box.clientHeight / 2 + place.offsetHeight / 2;
  }, [current, open]);

  const choose = (index: number) => {
    chosen.current = index;
    setCurrent(index);
    setOpen(false);
  };

  return (
    <nav
      ref={nav}
      aria-label="Sommaire"
      className={s.summary}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-label={`Sommaire. Tu lis : ${items[current]?.title}`}
        onClick={() => setOpen(!open)}
      >
        <span className={s.place}>
          {current + 1}
          <small> sur {items.length}</small>
        </span>
        <span className={s.now}>{items[current]?.title}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      <ol ref={list} role="list" data-open={open || undefined}>
        {items.map(({ id, title }, index) => (
          <li key={id} data-state={index < current ? "read" : index === current ? "here" : undefined}>
            <a href={`#${id}`} aria-current={index === current ? "location" : undefined} onClick={() => choose(index)}>
              <span aria-hidden="true" className={s.square}>
                {index === current ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a small drawing
                  <img src="/pieces/pion-rouge.svg" alt="" />
                ) : (
                  index + 1
                )}
              </span>
              {title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
