import React, { useState } from 'react';
import {
  Ban,
  Check,
  Coins,
  Copy,
  Eye,
  Minus,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { DepositRecord, PlayerRecord, TournamentMatch } from '../types';
import {
  formatDateTimeShort,
  formatINR,
  formatMatchTime,
  formatPhoneDisplay,
} from '../data/seed';
import { ConfirmDialog } from './ConfirmDialog';

interface PlayersViewProps {
  players: PlayerRecord[];
  matches: TournamentMatch[];
  deposits: DepositRecord[];
  onToggleBan: (id: number) => void;
  onAddPlayer: (ign: string, uid: string, phone: string) => boolean;
  onUpdatePhone: (playerId: number, phone: string) => boolean;
  onAdjustCoins: (
    playerId: number,
    action: 'credit' | 'debit',
    amount: number,
    note: string
  ) => boolean;
  onNotify: (msg: string) => void;
}

type PlayerFilter = 'all' | 'active' | 'banned' | 'winners';

function getInitials(ign: string): string {
  const cleaned = ign.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  if (!cleaned) return 'BZ';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function PlayersView({
  players,
  matches,
  deposits,
  onToggleBan,
  onAddPlayer,
  onUpdatePhone,
  onAdjustCoins,
  onNotify,
}: PlayersViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PlayerFilter>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [newIgn, setNewIgn] = useState('');
  const [newUid, setNewUid] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [coinAmountInput, setCoinAmountInput] = useState('');
  const [coinNoteInput, setCoinNoteInput] = useState('');
  const [banTarget, setBanTarget] = useState<PlayerRecord | null>(null);

  const filtered = players
    .filter((p) => {
      if (filter === 'active' && p.banned) return false;
      if (filter === 'banned' && !p.banned) return false;
      if (filter === 'winners' && p.wins <= 0) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return `${p.ign} ${p.uid} ${p.phone ?? ''}`.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => (filter === 'winners' ? b.wins - a.wins : b.wins - a.wins));

  const selectedPlayer =
    selectedPlayerId !== null
      ? players.find((p) => p.id === selectedPlayerId) ?? null
      : null;

  const selectedPlayerMatches = selectedPlayer
    ? matches.filter(
        (m) =>
          m.registeredPlayerIds.includes(selectedPlayer.id) ||
          m.winnerPlayerId === selectedPlayer.id ||
          m.winner === selectedPlayer.ign
      )
    : [];

  const selectedPlayerDeposits = selectedPlayer
    ? deposits.filter((d) => d.pid === selectedPlayer.id)
    : [];

  const openProfile = (player: PlayerRecord) => {
    setSelectedPlayerId(player.id);
    setEditingPhone(false);
    setPhoneInput(player.phone ?? '');
    setCoinAmountInput('');
    setCoinNoteInput('');
  };

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify(`${label} copied to clipboard.`);
    } catch {
      onNotify(`Failed to copy ${label.toLowerCase()}.`);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onAddPlayer(newIgn.trim(), newUid.trim(), newPhone.trim());
    if (ok) {
      setNewIgn('');
      setNewUid('');
      setNewPhone('');
      setShowAdd(false);
    }
  };

  const handlePhoneSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer) return;
    if (onUpdatePhone(selectedPlayer.id, phoneInput.trim())) {
      setEditingPhone(false);
    }
  };

  const handleCoinAdjust = (action: 'credit' | 'debit') => {
    if (!selectedPlayer) return;
    const ok = onAdjustCoins(
      selectedPlayer.id,
      action,
      Number(coinAmountInput),
      coinNoteInput.trim()
    );
    if (ok) {
      setCoinAmountInput('');
      setCoinNoteInput('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Search, Filter Tabs & Add Player Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-80">
            <Search
              className="w-4 h-4 text-[#9C94B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search IGN, UID, or mobile..."
              aria-label="Search players by IGN, UID, or mobile number"
              className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg pl-9 pr-3.5 py-2 text-sm text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#0B0B10] border border-[#241D35] rounded-lg overflow-x-auto max-w-full">
            {(
              [
                ['all', 'All'],
                ['active', 'Active'],
                ['winners', 'Top Winners'],
                ['banned', 'Banned'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  filter === key
                    ? 'bg-[#A855F7] text-white'
                    : 'text-[#9C94B8] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className={`inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start md:self-auto ${
            showAdd
              ? 'bg-[#0B0B10] border border-[#241D35] text-[#9C94B8] hover:text-white'
              : 'bg-[#A855F7] hover:bg-[#9333EA] text-white shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]'
          }`}
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          <span>{showAdd ? 'Close Form' : 'Add Player'}</span>
        </button>
      </div>

      {/* Add Player Form */}
      {showAdd ? (
        <form
          onSubmit={handleCreate}
          className="bg-[#0B0B10] border border-[#241D35] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] gap-3 items-end"
        >
          <label className="block">
            <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
              In-Game Name (IGN)
            </span>
            <input
              type="text"
              value={newIgn}
              onChange={(e) => setNewIgn(e.target.value)}
              placeholder="e.g. Raistar99"
              className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2 text-sm text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
              Free Fire UID (6-14 digits)
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={newUid}
              onChange={(e) => setNewUid(e.target.value)}
              placeholder="10-digit UID"
              className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2 text-sm font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
              Mobile Number (10 digits)
            </span>
            <input
              type="tel"
              inputMode="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2 text-sm font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
            />
          </label>
          <button
            type="submit"
            className="bg-[#A855F7] hover:bg-[#9333EA] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
          >
            Add Player
          </button>
        </form>
      ) : null}

      {/* Esports Player Roster Cards */}
      {filtered.length === 0 ? (
        <div className="bg-[#0B0B10] border border-[#241D35] rounded-2xl p-10 text-center space-y-3">
          <Users className="w-7 h-7 text-[#C084FC] mx-auto" aria-hidden="true" />
          <p className="text-sm text-[#9C94B8]">
            No players matched your search or filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-start">
          {filtered.map((p) => {
            const playerTag = `BZ-${100 + p.id}`;

            return (
              <article
                key={p.id}
                className="bg-[#0B0B10] border border-[#241D35] hover:border-[#A855F7]/75 rounded-2xl p-4 transition-colors flex flex-col gap-3"
              >
                {/* Header: Name + Tag + Status */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white leading-tight truncate">
                        {p.ign}
                      </h3>
                      <span className="font-mono text-xs font-medium text-[#C084FC] tabular-nums shrink-0">
                        {playerTag}
                      </span>
                    </div>

                    {p.banned ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FB7185] shrink-0">
                        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Banned</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#34D399] shrink-0">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Active</span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#9C94B8] font-mono tabular-nums truncate">
                    Game UID: {p.uid}
                  </p>
                </div>

                {/* Equal 2-Button Action Row */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => openProfile(p)}
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-[#14111E] border border-[#241D35] text-white hover:border-[#A855F7]/70 hover:bg-[#1B1629] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#C084FC]" aria-hidden="true" />
                    <span>View Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBanTarget(p)}
                    className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      p.banned
                        ? 'bg-[#34D399]/10 border-[#34D399]/35 text-[#34D399] hover:bg-[#34D399]/20'
                        : 'bg-[#FB7185]/10 border-[#FB7185]/35 text-[#FB7185] hover:bg-[#FB7185]/20'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{p.banned ? 'Unban Player' : 'Block Player'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Player Profile Modal (Compact, Scrollable Detail View) */}
      {selectedPlayer ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="player-profile-title"
          onClick={() => setSelectedPlayerId(null)}
        >
          <div
            className="w-full max-w-lg bg-[#0B0B10] border border-[#241D35] rounded-2xl p-4 sm:p-5 shadow-[0_24px_80px_-24px_rgba(168,85,247,0.4)] max-h-[86vh] flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#241D35] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#1C1330] to-[#0E0B18] border border-[#2D2246] flex items-center justify-center shrink-0">
                  <span className="font-display font-bold text-base tracking-wide text-[#C084FC]">
                    {getInitials(selectedPlayer.ign)}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 id="player-profile-title" className="text-base sm:text-lg font-bold text-white truncate">
                      {selectedPlayer.ign}
                    </h2>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        selectedPlayer.banned ? 'text-[#FB7185]' : 'text-[#34D399]'
                      }`}
                    >
                      {selectedPlayer.banned ? 'Banned' : 'Active'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-[#9C94B8] mt-0.5 tabular-nums truncate">
                    Joined {formatDateTimeShort(selectedPlayer.joinedAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlayerId(null)}
                aria-label="Close player profile"
                className="text-[#9C94B8] hover:text-white transition-colors cursor-pointer p-1 rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3.5 pr-0.5">
              {/* Identity & Contact Details (Mobile Number + Free Fire UID) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="bg-[#050507] border border-[#241D35] rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#9C94B8]">
                      Mobile Number
                    </span>
                    <div className="flex items-center gap-2">
                      {selectedPlayer.phone && !editingPhone ? (
                        <button
                          type="button"
                          onClick={() => handleCopyText(selectedPlayer.phone, 'Mobile number')}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9C94B8] hover:text-white transition-colors cursor-pointer"
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>Copy</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPhone((prev) => !prev);
                          setPhoneInput(selectedPlayer.phone ?? '');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C084FC] hover:text-white transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>{editingPhone ? 'Cancel' : 'Edit'}</span>
                      </button>
                    </div>
                  </div>

                  {editingPhone ? (
                    <form onSubmit={handlePhoneSave} className="flex items-center gap-2 pt-0.5">
                      <input
                        type="tel"
                        inputMode="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="10-digit mobile"
                        aria-label="Edit player mobile number"
                        className="flex-1 min-w-0 bg-[#0B0B10] border border-[#241D35] rounded-lg px-2.5 py-1 text-xs font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 bg-[#A855F7] hover:bg-[#9333EA] text-white text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors cursor-pointer shrink-0"
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                        <span>Save</span>
                      </button>
                    </form>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-[#C084FC] shrink-0" aria-hidden="true" />
                      <span>{formatPhoneDisplay(selectedPlayer.phone)}</span>
                    </div>
                  )}
                </div>

                <div className="bg-[#050507] border border-[#241D35] rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#9C94B8]">
                      Free Fire UID
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(selectedPlayer.uid, `UID ${selectedPlayer.uid}`)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9C94B8] hover:text-white transition-colors cursor-pointer"
                    >
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Copy</span>
                    </button>
                  </div>
                  <div className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                    {selectedPlayer.uid}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                <div className="bg-[#050507] rounded-xl p-3">
                  <div className="text-[11px] text-[#9C94B8]">Coin Balance</div>
                  <div className="inline-flex items-center gap-1 font-mono text-sm sm:text-base font-bold text-white mt-0.5">
                    <Coins className="w-3.5 h-3.5 text-[#C084FC]" aria-hidden="true" />
                    <span>{selectedPlayer.coins.toLocaleString('en-IN')}</span>
                  </div>
                </div>
                <div className="bg-[#050507] rounded-xl p-3">
                  <div className="text-[11px] text-[#9C94B8]">Winnings</div>
                  <div className="font-mono text-sm sm:text-base font-bold text-[#C084FC] mt-0.5">
                    {formatINR(selectedPlayer.wins)}
                  </div>
                </div>
                <div className="bg-[#050507] rounded-xl p-3">
                  <div className="text-[11px] text-[#9C94B8]">Deposited</div>
                  <div className="font-mono text-sm sm:text-base font-bold text-white mt-0.5">
                    {formatINR(selectedPlayer.totalDeposited)}
                  </div>
                </div>
              </div>

              {/* Add Coin & Debit Coin */}
              <div className="pt-3 border-t border-[#241D35] space-y-2">
                <div className="text-xs font-semibold text-white">
                  Add Coin / Debit Coin
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    step={1}
                    aria-label="Coin amount"
                    value={coinAmountInput}
                    onChange={(e) => setCoinAmountInput(e.target.value)}
                    placeholder="Coins (e.g. 100)"
                    className="bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                  <input
                    type="text"
                    aria-label="Coin adjustment reason"
                    value={coinNoteInput}
                    onChange={(e) => setCoinNoteInput(e.target.value)}
                    placeholder="Note (optional)"
                    className="bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleCoinAdjust('credit')}
                    className="inline-flex items-center justify-center gap-1.5 bg-[#A855F7] hover:bg-[#9333EA] text-white text-xs font-semibold px-3 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Coin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCoinAdjust('debit')}
                    className="inline-flex items-center justify-center gap-1.5 bg-[#FB7185]/15 hover:bg-[#FB7185]/25 border border-[#FB7185]/40 text-[#FB7185] text-xs font-semibold px-3 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Debit Coin</span>
                  </button>
                </div>
              </div>

              {/* Match & Deposit History */}
              <div className="space-y-3 pt-2 border-t border-[#241D35]">
                <div>
                  <h3 className="text-xs font-semibold text-white mb-1.5">
                    Match History
                  </h3>
                  {selectedPlayerMatches.length === 0 ? (
                    <p className="text-xs text-[#9C94B8]">No matches recorded for this player yet.</p>
                  ) : (
                    <div className="divide-y divide-[#241D35]/70">
                      {selectedPlayerMatches.map((m) => {
                        const won = m.winnerPlayerId === selectedPlayer.id || m.winner === selectedPlayer.ign;
                        return (
                          <div key={m.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                <span className="font-mono text-[#C084FC] mr-1.5">{m.code}</span>
                                {m.title}
                              </div>
                              <div className="text-[11px] text-[#9C94B8] tabular-nums">
                                {m.mode} · {m.map} · {formatMatchTime(m.time)}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              {won ? (
                                <span className="inline-flex items-center gap-1 font-mono font-bold text-[#34D399]">
                                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Won {formatINR(m.prize)}</span>
                                </span>
                              ) : (
                                <span className="font-mono text-[#9C94B8]">{m.status}</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {selectedPlayerDeposits.length > 0 ? (
                  <div className="pt-2.5 border-t border-[#241D35]">
                    <h3 className="text-xs font-semibold text-white mb-1.5">
                      Recent Deposits
                    </h3>
                    <div className="divide-y divide-[#241D35]/70">
                      {selectedPlayerDeposits.map((d) => (
                        <div key={d.id} className="py-1.5 flex items-center justify-between text-xs tabular-nums">
                          <span className="font-mono text-[#9C94B8]">
                            {d.ref} · {formatDateTimeShort(d.createdAt)}
                          </span>
                          <span className="font-mono font-bold text-white">
                            +{formatINR(d.amt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={banTarget !== null}
        title={banTarget?.banned ? 'Unban Player?' : 'Ban Player?'}
        message={
          banTarget
            ? banTarget.banned
              ? `Restore tournament access for ${banTarget.ign} (UID ${banTarget.uid})?`
              : `Ban ${banTarget.ign} (UID ${banTarget.uid})? Banned players cannot be selected as match winners or registered into new lobbies.`
            : ''
        }
        confirmLabel={banTarget?.banned ? 'Unban Player' : 'Ban Player'}
        tone={banTarget?.banned ? 'primary' : 'danger'}
        onCancel={() => setBanTarget(null)}
        onConfirm={() => {
          if (banTarget) {
            onToggleBan(banTarget.id);
            setBanTarget(null);
          }
        }}
      />
    </div>
  );
}
