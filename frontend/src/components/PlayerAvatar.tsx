"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Icon } from "@/components/icons/registry";

interface PlayerAvatarProps {
  playerId?: number | string;
  playerName: string;
  headshotUrl?: string | null;
  className?: string;
  size?: number;
  priority?: boolean;
}

export function PlayerAvatar({
  playerId,
  playerName,
  headshotUrl,
  className = "",
  size = 56,
  priority = false,
}: PlayerAvatarProps) {
  const [srcIndex, setSrcIndex] = useState(0);

  // Compute initials
  const initials = playerName
    ? playerName
        .split(" ")
        .map((n) => n[0])
        .filter(Boolean)
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "NBA";

  // Tiered CDN sources for NBA headshots
  const sources = [
    headshotUrl || null,
    playerId ? `https://cdn.nba.com/headshots/nba/latest/1040x760/${playerId}.png` : null,
    playerId ? `https://cdn.nba.com/headshots/nba/latest/260x190/${playerId}.png` : null,
    playerId ? `https://ak-static.cms.nba.com/wp-content/uploads/headshots/nba/latest/260x190/${playerId}.png` : null,
  ].filter(Boolean) as string[];

  const currentSrc = sources[srcIndex] || null;

  if (!currentSrc || srcIndex >= sources.length) {
    return (
      <div
        className={`flex items-center justify-center rounded-[var(--radius-card)] border border-border-subtle bg-gradient-to-br from-accent/10 via-surface-2 to-info/10 text-text-primary font-extrabold shadow-soft shrink-0 select-none ${className}`}
        style={{ width: size, height: size }}
      >
        {initials ? (
          <span
            className="font-mono font-black tracking-tight text-text-primary"
            style={{ fontSize: Math.max(size * 0.36, 11) }}
          >
            {initials}
          </span>
        ) : (
          <Icon name="player" className="text-text-muted" style={{ width: size * 0.4, height: size * 0.4 }} />
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 shadow-soft shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <Image
        src={currentSrc}
        alt={playerName}
        fill
        sizes={`${size}px`}
        priority={priority}
        className="object-cover object-top transition-transform hover:scale-105"
        onError={() => setSrcIndex((prev) => prev + 1)}
        unoptimized
      />
    </div>
  );
}
