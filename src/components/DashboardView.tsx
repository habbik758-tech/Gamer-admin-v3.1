import { useEffect, useState } from 'react';
import {
  Clock,
  CreditCard,
  Plus,
  Swords,
  Users,
} from 'lucide-react';
import type { BattleZoneData, TabId } from '../types';
import {
  formatINR,
  formatLiveClock,
  sortMatchesForDisplay,
} from '../data/seed';
import { MatchCard } from './MatchCard';

interface DashboardViewProps {
  data: BattleZoneData;
  isLoading: boolean;
  onNavigate: (tab: TabId) => void;
  onEditMatch: (id: number) => void;
}

export function DashboardView({
  data,
  isLoading,
  onNavigate,
  onEditMatch,
}: DashboardViewProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const upcomingMatchesCount = data.matches.filter(
    (m) => m.status !== 'Completed' && !m.done
  ).length;
  const liveMatchesCount = data.matches.filter((m) => m.status === 'Live').length;
  const completedCount = data.matches.filter(
    (m) => m.status === 'Completed' || m.done
  ).length;
  const bannedPlayersCount = data.players.filter((p) => p.banned).length;

  const pendingWithdrawals = data.pay.filter((p) => p.st === 'Pending');
  const pendingAmount = pendingWithdrawals.reduce((sum, w) => sum + w.amt, 0);
  const totalDeposits = data.deposits.reduce((sum, d) => sum + d.amt, 0);

  const kpiCards: {
    id: string;
    label: string;
    value: string;
    sub: string;
    accent: string;
    icon: typeof Swords;
    target: TabId;
  }[] = [
    {
      id: 'upcoming-matches',
      label: 'Upcoming Matches',
      value: String(upcomingMatchesCount),
      sub: `${liveMatchesCount} live · ${completedCount} completed`,
      accent: 'text-[#C084FC]',
      icon: Swords,
      target: 'Matches',
    },
    {
      id: 'registered-players',
      label: 'Registered Players',
      value: String(data.players.length),
      sub: `${bannedPlayersCount} banned accounts`,
      accent: 'text-white',
      icon: Users,
      target: 'Players',
    },
    {
      id: 'pending-withdrawals',
      label: 'Pending Withdrawals',
      value: String(pendingWithdrawals.length),
      sub: `${formatINR(pendingAmount)} awaiting payout`,
      accent: pendingWithdrawals.length > 0 ? 'text-[#C084FC]' : 'text-[#34D399]',
      icon: Clock,
      target: 'Withdrawals',
    },
    {
      id: 'total-deposits',
      label: 'Total Deposits',
      value: formatINR(totalDeposits),
      sub: `${data.deposits.length} verified deposits`,
      accent: 'text-white',
      icon: CreditCard,
      target: 'Players',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Compact 4-Card Statistics Grid (2 columns mobile, 4 columns desktop) */}
      <section
        aria-label="Dashboard statistics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {isLoading
          ? Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-[#0B0B10] border border-[#241D35] rounded-xl p-3.5 sm:p-4 space-y-2 animate-pulse"
              >
                <div className="h-3 w-24 bg-[#181424] rounded" />
                <div className="h-6 w-16 bg-[#1F1930] rounded" />
                <div className="h-2.5 w-28 bg-[#181424] rounded" />
              </div>
            ))
          : kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigate(card.target)}
                  className="group bg-[#0B0B10] border border-[#241D35] hover:border-[#A855F7] hover:bg-[#110D1C] rounded-xl p-3.5 sm:p-4 flex flex-col justify-between gap-2 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-[11px] sm:text-xs font-medium text-[#9C94B8] group-hover:text-white transition-colors truncate">
                      {card.label}
                    </span>
                    <Icon
                      className="w-3.5 h-3.5 text-[#C084FC] shrink-0"
                      aria-hidden="true"
                    />
                  </div>

                  <div
                    className={`font-mono font-bold text-xl sm:text-2xl leading-tight tracking-tight tabular-nums ${card.accent}`}
                  >
                    {card.value}
                  </div>

                  <div className="text-[11px] text-[#9C94B8] tabular-nums truncate w-full">
                    {card.sub}
                  </div>
                </button>
              );
            })}
      </section>

      {/* Created Matches Feed */}
      <section aria-label="Created matches" className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-white">Matches</h2>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono text-[#9C94B8] tabular-nums mt-0.5 truncate">
              <Clock className="w-3 h-3 text-[#C084FC] shrink-0" aria-hidden="true" />
              <span>{formatLiveClock(now)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('Matches')}
            className="inline-flex items-center gap-1.5 bg-[#A855F7] hover:bg-[#9333EA] text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Create Match</span>
          </button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-[#0B0B10] border border-[#241D35] rounded-2xl overflow-hidden animate-pulse"
              >
                <div className="h-36 bg-[#141020]" />
                <div className="p-4 space-y-3">
                  <div className="h-6 w-40 bg-[#1F1930] rounded" />
                  <div className="grid grid-cols-3 gap-3">
                    <div className="h-8 bg-[#181424] rounded" />
                    <div className="h-8 bg-[#181424] rounded" />
                    <div className="h-8 bg-[#181424] rounded" />
                  </div>
                  <div className="h-4 w-48 bg-[#181424] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : data.matches.length === 0 ? (
          <div className="bg-[#0B0B10] border border-[#241D35] rounded-2xl p-8 text-center space-y-3">
            <Swords className="w-7 h-7 text-[#C084FC] mx-auto" aria-hidden="true" />
            <p className="text-sm text-[#9C94B8]">
              No matches created yet. Create a match to display it on the dashboard.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('Matches')}
              className="inline-flex items-center gap-1.5 bg-[#A855F7] hover:bg-[#9333EA] text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create First Match</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {sortMatchesForDisplay(data.matches).map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                now={now}
                bannerHeightClass="h-36 sm:h-40"
                bodyClassName="justify-between"
                statusRowClassName="gap-3"
                statusRightSlot={
                  <button
                    type="button"
                    onClick={() => {
                      onEditMatch(m.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-xs font-semibold text-white hover:text-[#C084FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Manage
                  </button>
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
