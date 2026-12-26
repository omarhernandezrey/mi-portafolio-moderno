"use client";

import { useEffect, useRef, useState } from "react";
import { ThumbsUp } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { ReactionType } from "@/lib/feed";
import { FEED_ACTION_CLASS } from "./actionStyles";

export const REACTIONS: { type: ReactionType; emoji: string; labelKey: string }[] = [
  { type: "like", emoji: "👍", labelKey: "feed.reaction.like" },
  { type: "love", emoji: "❤️", labelKey: "feed.reaction.love" },
  { type: "haha", emoji: "😆", labelKey: "feed.reaction.haha" },
  { type: "wow", emoji: "😮", labelKey: "feed.reaction.wow" },
  { type: "sad", emoji: "😢", labelKey: "feed.reaction.sad" },
  { type: "angry", emoji: "😠", labelKey: "feed.reaction.angry" },
];

const storageKey = (postId: string) => `feedReaction:${postId}`;
const LONG_PRESS_MS = 450;
const CLOSE_DELAY_MS = 300;

export default function ReactionButton({
  postId,
  onLikesCountChange,
}: {
  postId: string;
  onLikesCountChange?: (count: number) => void;
}) {
  const { t } = useTranslation();
  const [myReaction, setMyReaction] = useState<ReactionType | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggered = useRef(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey(postId));
      if (stored) setMyReaction(stored as ReactionType);
    } catch {
      // Storage inaccesible (privado/bloqueado) — degradamos sin recordar la reacción.
    }
  }, [postId]);

  const send = async (reaction: ReactionType) => {
    if (busy) return;
    setBusy(true);
    setPickerOpen(false);
    const previous = myReaction;
    const removing = previous === reaction;
    setMyReaction(removing ? null : reaction);

    try {
      const res = await fetch(`/api/feed/posts/${postId}/like`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reaction }),
      });
      if (!res.ok) throw new Error("reaction failed");
      const data = await res.json();
      const finalReaction = (data.reaction ?? null) as ReactionType | null;
      setMyReaction(finalReaction);
      if (typeof data.likes_count === "number") onLikesCountChange?.(data.likes_count);
      try {
        if (finalReaction) localStorage.setItem(storageKey(postId), finalReaction);
        else localStorage.removeItem(storageKey(postId));
      } catch {
        // Ídem: sin persistencia local, la UI sigue funcionando igual.
      }
    } catch {
      setMyReaction(previous);
    } finally {
      setBusy(false);
    }
  };

  const openPicker = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setPickerOpen(true);
  };
  const scheduleClose = () => {
    closeTimer.current = setTimeout(() => setPickerOpen(false), CLOSE_DELAY_MS);
  };

  const handleTouchStart = () => {
    longPressTriggered.current = false;
    touchTimer.current = setTimeout(() => {
      longPressTriggered.current = true;
      setPickerOpen(true);
    }, LONG_PRESS_MS);
  };
  const handleTouchEnd = () => {
    if (touchTimer.current) clearTimeout(touchTimer.current);
  };
  const handleClick = () => {
    if (longPressTriggered.current) {
      longPressTriggered.current = false;
      return;
    }
    send(myReaction ?? "like");
  };

  const active = REACTIONS.find((r) => r.type === myReaction);
  const label = t(active?.labelKey ?? "feed.reaction.like");

  return (
    <div className="relative" onMouseLeave={scheduleClose}>
      {pickerOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setPickerOpen(false)} />
          <div
            onMouseEnter={openPicker}
            className="absolute bottom-full left-0 z-20 mb-2 flex items-center rounded-card border border-[color:var(--site-line-strong)] bg-card-bg p-1 shadow-e3"
          >
            {REACTIONS.map((r) => (
              <button
                key={r.type}
                type="button"
                onClick={() => send(r.type)}
                title={t(r.labelKey)}
                aria-label={t(r.labelKey)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-field text-xl leading-none transition-transform duration-fast hover:scale-110"
              >
                {r.emoji}
              </button>
            ))}
          </div>
        </>
      )}

      <button
        type="button"
        onClick={handleClick}
        onMouseEnter={openPicker}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        disabled={busy}
        title={label}
        aria-pressed={Boolean(active)}
        data-active={Boolean(active)}
        className={FEED_ACTION_CLASS}
      >
        {active ? (
          <span aria-hidden="true" className="text-lg leading-none">
            {active.emoji}
          </span>
        ) : (
          <ThumbsUp size={18} aria-hidden="true" />
        )}
        <span>{label}</span>
      </button>
    </div>
  );
}
