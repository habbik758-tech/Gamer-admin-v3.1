import React from 'react';
import { Clock, Coins, Copy } from 'lucide-react';
import type { TournamentMatch } from '../types';
import {
  formatINR,
  formatMatchCardDateParts,
  getRelativeMatchTiming,
} from '../data/seed';
import { MAP_BANNERS } from '../data/mapBanners';

interface MatchCardProps {
  match: TournamentMatch;
  now: number;
  bannerHeightClass?: string;
  bodyClassName?: string;
  statusRowClassName?: string;
  onCopyCode?: (matchCode: string) => void;
  statusRightSlot?: React.ReactNode;
  children?: React.ReactNode;
}

export function MatchCard({
  match: m,
  now,
  bannerHeightClass = 'h-36',
  bodyClassName = '',
  statusRowClassName = 'gap-2',
  onCopyCode,
  statusRightSlot,
  children,
}: MatchCardProps) {
  const isCompleted = m.status === 'Completed' || m.done;
  const timing = getRelativeMatchTiming(m.time, now);
  const dateParts = formatMatchCardDateParts(m.time);
  const perKillDisplay =
    m.perKill && m.perKill.trim()
      ? m.perKill.trim()
      : m.mode === 'Clash Squad'
        ? 'Win'
        : '—';

  const statusLine = isCompleted
    ? m.winner
      ? `Match completed · Winner ${m.winner}`
      : 'Match completed · Result verifying'
    : m.status === 'Live'
      ? timing.isLive
        ? `${timing.label} · ${m.joined}/${m.slots} slots`
        : `Live now · ${m.joined}/${m.slots} slots`
      : `${timing.label} · ${m.joined}/${m.slots} slots`;

  return (
    <article className="bg-[#0B0B10] border border-[#241D35] hover:border-[#A855F7]/75 rounded-2xl overflow-hidden transition-colors flex flex-col">
      {/* Map Banner with Top Meta Overlay */}
      <div className={`relative ${bannerHeightClass} bg-[#120D1E] overflow-hidden`}>
        <img
          src={MAP_BANNERS[m.map]}
          alt={`${m.map} arena banner`}
          referrerPolicy="no-referrer"
          decoding="async"
          className="w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/30 to-[#0B0B10]"
        />
        <div className="absolute inset-x-0 top-0 px-4 pt-3 flex items-center justify-between gap-2 text-xs font-medium">
          {onCopyCode ? (
            <span className="inline-flex items-center gap-1 min-w-0 truncate">
              <button
                type="button"
                onClick={() => onCopyCode(m.code)}
                title="Copy match code"
                aria-label={`Copy ${m.code}`}
                className="inline-flex items-center gap-1 font-mono font-semibold text-white hover:text-[#C084FC] transition-colors cursor-pointer shrink-0"
              >
                <span>{m.code}</span>
                <Copy className="w-3 h-3 text-white/75" aria-hidden="true" />
              </button>
              <span className="text-[#9C94B8]">·</span>
              <span className="text-[#C084FC] shrink-0">
                #{m.mode.replace(/\s+/g, '')}
              </span>
              <span className="text-[#9C94B8]">·</span>
              <span className="text-white/95 truncate">{m.map}</span>
            </span>
          ) : (
            <span className="truncate">
              <span className="font-mono font-semibold text-white">{m.code}</span>{' '}
              <span className="text-[#9C94B8]">·</span>{' '}
              <span className="text-[#C084FC]">#{m.mode.replace(/\s+/g, '')}</span>{' '}
              <span className="text-[#9C94B8]">·</span>{' '}
              <span className="text-white/95">{m.map}</span>
            </span>
          )}

          <span className="text-right font-mono text-white/95 tabular-nums whitespace-nowrap shrink-0 leading-tight">
            <span className="block text-[11px]">{dateParts.date}</span>
            {dateParts.time ? (
              <span className="block text-[11px] text-[#C084FC]">{dateParts.time}</span>
            ) : null}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div
        className={`px-4 pb-4 -mt-4 relative z-10 flex-1 flex flex-col gap-3.5 ${bodyClassName}`.trim()}
      >
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display font-bold text-2xl tracking-tight text-white leading-tight truncate">
            {m.title}
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
              m.status === 'Completed'
                ? 'text-[#34D399]'
                : m.status === 'Live'
                  ? 'text-[#C084FC]'
                  : 'text-white/90'
            }`}
          >
            {m.status === 'Live' ? (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#C084FC] animate-pulse"
              />
            ) : null}
            <span>{m.status}</span>
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 pt-2.5 border-t border-white/10 tabular-nums">
          <div>
            <div className="text-[11px] text-[#9C94B8]">Prize pool</div>
            <div className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#C084FC]">
              <Coins
                className="w-3.5 h-3.5 text-[#A855F7] shrink-0"
                aria-hidden="true"
              />
              <span>{formatINR(m.prize)}</span>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#9C94B8]">Per kill</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#C084FC] truncate">
              {perKillDisplay}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#9C94B8]">Entry</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-white">
              {m.fee === 0 ? 'Free' : formatINR(m.fee)}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#241D35] space-y-2">
          <div className={`flex items-center justify-between text-xs ${statusRowClassName}`}>
            <div className="inline-flex items-center gap-2 min-w-0 text-[#C084FC] font-medium">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate tabular-nums">{statusLine}</span>
            </div>
            {statusRightSlot}
          </div>

          <div
            role="progressbar"
            aria-label={`Joined players ${m.joined} of ${m.slots}`}
            aria-valuenow={m.joined}
            aria-valuemin={0}
            aria-valuemax={m.slots}
            className="w-full h-1.5 bg-[#181424] rounded-full overflow-hidden"
          >
            <div
              className="h-full bg-gradient-to-r from-[#A855F7] to-[#C084FC] rounded-full transition-all duration-300"
              style={{
                width: `${m.slots > 0 ? Math.min(100, Math.round((m.joined / m.slots) * 100)) : 0}%`,
              }}
            />
          </div>
        </div>

        {children}
      </div>
    </article>
  );
}
