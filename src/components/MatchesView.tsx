import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  KeyRound,
  Lock,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { MatchMap, MatchMode, PlayerRecord, TournamentMatch } from '../types';
import {
  MATCH_MAPS,
  MATCH_MODES,
  formatINR,
  formatLiveClock,
  generateMatchCode,
  getNextMatchSlot,
  getRoomRevealStatus,
  sortMatchesForDisplay,
  toLocalDateTimeInput,
} from '../data/seed';
import { ConfirmDialog } from './ConfirmDialog';
import { MatchCard } from './MatchCard';

interface MatchesViewProps {
  matches: TournamentMatch[];
  players: PlayerRecord[];
  editingId: number | null;
  onSaveMatch: (
    payload: {
      code: string;
      title: string;
      mode: MatchMode;
      map: MatchMap;
      time: string;
      prize: number;
      perKill: string;
      fee: number;
      slots: number;
    },
    editId: number | null
  ) => boolean;
  onStartEdit: (id: number) => void;
  onCancelEdit: () => void;
  onDeleteMatch: (id: number) => void;
  onStartMatch: (id: number) => void;
  onSaveRoom: (id: number, room: string, pass: string) => boolean;
  onDeclareResult: (id: number, winnerPlayerId: number) => boolean;
  onRegisterPlayer: (matchId: number, playerId: number) => boolean;
  onUnregisterPlayer: (matchId: number, playerId: number) => void;
  onNotify: (msg: string) => void;
}

type MatchFilter = 'all' | 'published' | 'live' | 'done';

export function MatchesView({
  matches,
  players,
  editingId,
  onSaveMatch,
  onStartEdit,
  onCancelEdit,
  onDeleteMatch,
  onStartMatch,
  onSaveRoom,
  onDeclareResult,
  onRegisterPlayer,
  onUnregisterPlayer,
  onNotify,
}: MatchesViewProps) {
  const [filter, setFilter] = useState<MatchFilter>('all');
  const [search, setSearch] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [expandedAdminId, setExpandedAdminId] = useState<number | null>(null);

  const [code, setCode] = useState(() =>
    generateMatchCode(matches.map((m) => m.code))
  );
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<MatchMode>('Squad');
  const [map, setMap] = useState<MatchMap>('Bermuda');
  const [time, setTime] = useState(() => getNextMatchSlot(Date.now(), 20));
  const [prize, setPrize] = useState('');
  const [perKill, setPerKill] = useState('');
  const [fee, setFee] = useState('0');
  const [slots, setSlots] = useState('48');

  const [roomInputs, setRoomInputs] = useState<Record<number, { room: string; pass: string }>>({});
  const [winnerInputs, setWinnerInputs] = useState<Record<number, string>>({});
  const [rosterModalMatchId, setRosterModalMatchId] = useState<number | null>(null);
  const [addPlayerToMatchId, setAddPlayerToMatchId] = useState<string>('');

  const [deleteTarget, setDeleteTarget] = useState<TournamentMatch | null>(null);
  const [completeTarget, setCompleteTarget] = useState<{
    match: TournamentMatch;
    winnerId: number;
    winnerIgn: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const matchesRef = useRef(matches);
  matchesRef.current = matches;

  useEffect(() => {
    const currentMatches = matchesRef.current;
    if (editingId !== null) {
      const m = currentMatches.find((item) => item.id === editingId);
      if (m) {
        setShowCreateForm(true);
        setCode(m.code);
        setTitle(m.title);
        setMode(m.mode);
        setMap(m.map);
        setTime(m.time);
        setPrize(String(m.prize));
        setPerKill(m.perKill ?? '');
        setFee(String(m.fee));
        setSlots(String(m.slots));
      }
    } else {
      setCode(generateMatchCode(currentMatches.map((m) => m.code)));
      setTitle('');
      setMode('Squad');
      setMap('Bermuda');
      setTime(getNextMatchSlot(Date.now(), 20));
      setPrize('');
      setPerKill('');
      setFee('0');
      setSlots('48');
    }
  }, [editingId]);

  const isFormOpen = editingId !== null || showCreateForm;

  const getRoomValues = (m: TournamentMatch) =>
    roomInputs[m.id] ?? { room: m.room, pass: m.pass };

  const setRoomField = (m: TournamentMatch, field: 'room' | 'pass', value: string) => {
    const current = getRoomValues(m);
    setRoomInputs((prev) => ({
      ...prev,
      [m.id]: { ...current, [field]: value },
    }));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onSaveMatch(
      {
        code: code.trim(),
        title: title.trim(),
        mode,
        map,
        time: time.trim(),
        prize: Number(prize),
        perKill: perKill.trim(),
        fee: Number(fee),
        slots: Number(slots),
      },
      editingId
    );
    if (ok) {
      if (editingId === null) {
        setCode(generateMatchCode([...matches.map((m) => m.code), code.trim()]));
        setTitle('');
        setTime(getNextMatchSlot(Date.now(), 20));
        setPrize('');
        setPerKill('');
        setFee('0');
        setSlots('48');
      }
      setShowCreateForm(false);
    }
  };

  const handleCopyCode = async (matchCode: string) => {
    try {
      await navigator.clipboard.writeText(matchCode);
      onNotify(`Match code ${matchCode} copied.`);
    } catch {
      onNotify('Failed to copy match code.');
    }
  };

  const activePlayers = players.filter((p) => !p.banned);

  const filteredMatches = sortMatchesForDisplay(
    matches.filter((m) => {
      if (filter === 'published' && m.status !== 'Published') return false;
      if (filter === 'live' && m.status !== 'Live') return false;
      if (filter === 'done' && m.status !== 'Completed' && !m.done) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          m.code.toLowerCase().includes(q) ||
          m.title.toLowerCase().includes(q) ||
          m.mode.toLowerCase().includes(q) ||
          m.map.toLowerCase().includes(q) ||
          m.status.toLowerCase().includes(q)
        );
      }
      return true;
    })
  );

  const rosterMatch =
    rosterModalMatchId !== null
      ? matches.find((m) => m.id === rosterModalMatchId) ?? null
      : null;

  const registeredInRosterMatch = rosterMatch
    ? rosterMatch.registeredPlayerIds
        .map((pid) => players.find((p) => p.id === pid))
        .filter((p): p is PlayerRecord => Boolean(p))
    : [];

  const availableToRegister = rosterMatch
    ? activePlayers.filter((p) => !rosterMatch.registeredPlayerIds.includes(p.id))
    : [];

  return (
    <div className="space-y-5">
      {/* Compact Collapsible Create / Edit Match Panel */}
      <section className="bg-[#0B0B10] border border-[#241D35] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-white">
              {editingId !== null ? 'Edit Match' : 'Create New Match'}
            </h2>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono text-[#9C94B8] tabular-nums truncate mt-0.5">
              <Clock className="w-3 h-3 text-[#C084FC] shrink-0" aria-hidden="true" />
              <span>{formatLiveClock(now)}</span>
            </p>
          </div>

          {editingId !== null ? (
            <button
              type="button"
              onClick={() => {
                onCancelEdit();
                setShowCreateForm(false);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9C94B8] hover:text-white border border-[#241D35] rounded-lg px-3 py-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowCreateForm((prev) => {
                  const next = !prev;
                  if (next) {
                    setTime(getNextMatchSlot(Date.now(), 20));
                  }
                  return next;
                });
              }}
              aria-expanded={isFormOpen}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isFormOpen
                  ? 'border border-[#241D35] text-[#9C94B8] hover:text-white'
                  : 'bg-[#A855F7] hover:bg-[#9333EA] text-white shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]'
              }`}
            >
              {isFormOpen ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Close</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Create Match</span>
                </>
              )}
            </button>
          )}
        </div>

        {isFormOpen ? (
          <form onSubmit={handleFormSubmit} className="mt-4 pt-4 border-t border-[#241D35] space-y-3.5">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="block">
                <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                  Match Code
                </span>
                <div className="relative">
                  <input
                    type="text"
                    readOnly
                    aria-readonly="true"
                    value={code}
                    className="w-full bg-[#060609] border border-[#241D35] rounded-lg pl-3 pr-8 py-1.5 text-xs sm:text-sm font-mono font-semibold text-[#C084FC] cursor-not-allowed focus:outline-none"
                  />
                  <Lock
                    className="w-3 h-3 text-[#9C94B8] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">Mode</span>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as MatchMode)}
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs sm:text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] focus:border-[#A855F7]"
                >
                  {MATCH_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block col-span-2 lg:col-span-1">
                <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                  Match Title
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Sunday Mega Squad"
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs sm:text-sm text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] focus:border-[#A855F7]"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">Map</span>
                <select
                  value={map}
                  onChange={(e) => setMap(e.target.value as MatchMap)}
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs sm:text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] focus:border-[#A855F7]"
                >
                  {MATCH_MAPS.map((mp) => (
                    <option key={mp} value={mp}>
                      {mp}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                  Prize Pool (₹)
                </span>
                <input
                  type="number"
                  min={0}
                  value={prize}
                  onChange={(e) => setPrize(e.target.value)}
                  placeholder="2000"
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs sm:text-sm font-mono tabular-nums text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] focus:border-[#A855F7]"
                />
              </label>

              <label className="block col-span-2 lg:col-span-1">
                <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                  Match Schedule
                </span>
                <input
                  type="datetime-local"
                  min={editingId === null ? toLocalDateTimeInput(now) : undefined}
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs sm:text-sm font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] focus:border-[#A855F7]"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                  Per Kill
                </span>
                <input
                  type="text"
                  value={perKill}
                  onChange={(e) => setPerKill(e.target.value)}
                  placeholder="e.g. ₹20 or Win"
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs sm:text-sm font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] focus:border-[#A855F7]"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                  Entry Fee (₹)
                </span>
                <input
                  type="number"
                  min={0}
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs sm:text-sm font-mono tabular-nums text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] focus:border-[#A855F7]"
                />
              </label>

              <label className="block col-span-2 lg:col-span-1">
                <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                  Total Slots
                </span>
                <input
                  type="number"
                  min={1}
                  value={slots}
                  onChange={(e) => setSlots(e.target.value)}
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3 py-1.5 text-xs sm:text-sm font-mono tabular-nums text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] focus:border-[#A855F7]"
                />
              </label>
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 bg-[#A855F7] hover:bg-[#9333EA] text-white text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{editingId !== null ? 'Save Changes' : 'Create Match'}</span>
              </button>
            </div>
          </form>
        ) : null}
      </section>

      {/* Filter + Search + Match Cards (Same visual card style as Dashboard) */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#0B0B10] border border-[#241D35] rounded-lg self-start overflow-x-auto max-w-full">
            {(
              [
                ['all', 'All'],
                ['live', 'Ongoing'],
                ['published', 'Upcoming'],
                ['done', 'Results'],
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

          <div className="relative w-full md:w-72">
            <Search
              className="w-4 h-4 text-[#9C94B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code (#200), title, map..."
              aria-label="Search matches"
              className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg pl-9 pr-3.5 py-2 text-xs text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
            />
          </div>
        </div>

        {filteredMatches.length === 0 ? (
          <div className="bg-[#0B0B10] border border-[#241D35] rounded-2xl p-10 text-center">
            <p className="text-sm text-[#9C94B8]">No matches found for this filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {filteredMatches.map((m) => {
              const roomVal = getRoomValues(m);
              const hasRoom = Boolean(m.room && m.pass);
              const reveal = getRoomRevealStatus(m.time, hasRoom, now);
              const isCompleted = m.status === 'Completed' || m.done;
              const isAdminPanelOpen = expandedAdminId === m.id;

              return (
                <MatchCard
                  key={m.id}
                  match={m}
                  now={now}
                  onCopyCode={handleCopyCode}
                  statusRightSlot={
                    <span className="font-mono text-[11px] font-semibold text-white/90 tabular-nums shrink-0">
                      {m.joined}/{m.slots}
                    </span>
                  }
                >
                    {/* Admin Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2.5 border-t border-[#241D35]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isCompleted ? (
                          <>
                            {m.status !== 'Live' ? (
                              <button
                                type="button"
                                onClick={() => onStartMatch(m.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-[#A855F7]/15 border border-[#A855F7]/50 text-[#D8B4FE] hover:bg-[#A855F7] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Play className="w-3 h-3" aria-hidden="true" />
                                <span>Start</span>
                              </button>
                            ) : null}

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedAdminId((prev) => (prev === m.id ? null : m.id))
                              }
                              aria-expanded={isAdminPanelOpen}
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                isAdminPanelOpen
                                  ? 'border-[#A855F7] bg-[#A855F7]/15 text-white'
                                  : hasRoom
                                    ? 'border-[#241D35] text-[#34D399] hover:border-[#A855F7]/70'
                                    : 'border-[#241D35] text-[#C084FC] hover:border-[#A855F7]/70'
                              }`}
                            >
                              <KeyRound className="w-3 h-3" aria-hidden="true" />
                              <span>{hasRoom ? 'Room & Result' : 'Set Room'}</span>
                              {isAdminPanelOpen ? (
                                <ChevronUp className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-3 h-3" aria-hidden="true" />
                              )}
                            </button>
                          </>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => {
                            setRosterModalMatchId(m.id);
                            setAddPlayerToMatchId('');
                          }}
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-[#241D35] text-white hover:border-[#A855F7]/70 hover:bg-[#14111E] transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                        >
                          <Users className="w-3 h-3 text-[#C084FC]" aria-hidden="true" />
                          <span>Join Player ({m.joined}/{m.slots})</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!isCompleted ? (
                          <button
                            type="button"
                            onClick={() => {
                              onStartEdit(m.id);
                              setShowCreateForm(true);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            aria-label={`Edit ${m.title}`}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-[#241D35] text-white hover:bg-[#14111E] hover:border-[#A855F7]/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(m)}
                          aria-label={`Delete ${m.title}`}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-[#241D35] text-[#9C94B8] hover:text-[#FB7185] hover:border-[#FB7185]/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    {/* Expandable Room Credentials & Winner Declaration */}
                    {!isCompleted && isAdminPanelOpen ? (
                      <div className="pt-3 border-t border-[#241D35] space-y-3">
                        <div
                          className={`inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums ${
                            reveal.tone === 'emerald'
                              ? 'text-[#34D399]'
                              : reveal.tone === 'gold'
                                ? 'text-[#C084FC]'
                                : reveal.tone === 'red'
                                  ? 'text-[#FB7185] font-semibold'
                                  : 'text-[#9C94B8]'
                          }`}
                        >
                          <KeyRound className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{reveal.statusText}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            aria-label={`Room ID for ${m.title}`}
                            value={roomVal.room}
                            onChange={(e) => setRoomField(m, 'room', e.target.value)}
                            placeholder="Room ID"
                            className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                          />
                          <input
                            type="text"
                            aria-label={`Room Password for ${m.title}`}
                            value={roomVal.pass}
                            onChange={(e) => setRoomField(m, 'pass', e.target.value)}
                            placeholder="Password"
                            className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => onSaveRoom(m.id, roomVal.room.trim(), roomVal.pass.trim())}
                          className="w-full bg-white hover:bg-[#EDE9FE] text-[#050507] text-xs font-bold px-3 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Save Room Credentials
                        </button>

                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <select
                            aria-label={`Select winner for ${m.title}`}
                            value={winnerInputs[m.id] ?? ''}
                            onChange={(e) =>
                              setWinnerInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                            }
                            className="flex-1 bg-[#050507] border border-[#241D35] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                          >
                            <option value="">Select match winner...</option>
                            {activePlayers.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.ign} (UID {p.uid})
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => {
                              const selectedPid = Number(winnerInputs[m.id]);
                              if (!selectedPid) {
                                onNotify('Please select a winning player first.');
                                return;
                              }
                              const winnerObj = activePlayers.find((p) => p.id === selectedPid);
                              if (!winnerObj) return;
                              setCompleteTarget({
                                match: m,
                                winnerId: winnerObj.id,
                                winnerIgn: winnerObj.ign,
                              });
                            }}
                            className="inline-flex items-center justify-center gap-1 bg-[#A855F7] hover:bg-[#9333EA] text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Complete</span>
                          </button>
                        </div>
                      </div>
                    ) : null}
                </MatchCard>
              );
            })}
          </div>
        )}
      </section>

      {/* Registered Players Modal */}
      {rosterMatch ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="roster-modal-title"
          onClick={() => setRosterModalMatchId(null)}
        >
          <div
            className="w-full max-w-lg bg-[#0B0B10] border border-[#241D35] rounded-2xl p-6 shadow-[0_24px_80px_-24px_rgba(168,85,247,0.4)] space-y-5 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#241D35]">
              <div>
                <h2 id="roster-modal-title" className="text-base font-bold text-white">
                  {rosterMatch.code} · Registered Players
                </h2>
                <p className="text-xs text-[#9C94B8] mt-0.5 tabular-nums">
                  {rosterMatch.title} · {rosterMatch.joined}/{rosterMatch.slots} slots filled
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRosterModalMatchId(null)}
                aria-label="Close registered players"
                className="text-[#9C94B8] hover:text-white transition-colors cursor-pointer p-1 rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {!rosterMatch.done ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  aria-label="Add active player to match"
                  value={addPlayerToMatchId}
                  onChange={(e) => setAddPlayerToMatchId(e.target.value)}
                  className="flex-1 bg-[#050507] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                >
                  <option value="">Add active player to lobby...</option>
                  {availableToRegister.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.ign} (UID {p.uid})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const pid = Number(addPlayerToMatchId);
                    if (!pid) {
                      onNotify('Select a player to register.');
                      return;
                    }
                    if (onRegisterPlayer(rosterMatch.id, pid)) {
                      setAddPlayerToMatchId('');
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 bg-[#A855F7] hover:bg-[#9333EA] text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Player</span>
                </button>
              </div>
            ) : null}

            <div className="flex-1 overflow-y-auto divide-y divide-[#241D35]/70">
              {registeredInRosterMatch.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#9C94B8]">
                  No players registered in this match roster yet.
                </p>
              ) : (
                registeredInRosterMatch.map((p, idx) => (
                  <div
                    key={p.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs text-[#9C94B8] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {p.ign}
                        </div>
                        <div className="text-xs font-mono text-[#9C94B8] tabular-nums">
                          UID {p.uid} · {p.coins.toLocaleString('en-IN')} coins
                        </div>
                      </div>
                    </div>

                    {!rosterMatch.done ? (
                      <button
                        type="button"
                        onClick={() => onUnregisterPlayer(rosterMatch.id, p.id)}
                        className="text-xs font-semibold text-[#9C94B8] hover:text-[#FB7185] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Match?"
        message={
          deleteTarget
            ? `Permanently delete ${deleteTarget.code} (${deleteTarget.title})? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Match"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteMatch(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={completeTarget !== null}
        title="Complete Match & Credit Prize?"
        message={
          completeTarget
            ? `Mark ${completeTarget.match.code} (${completeTarget.match.title}) as Completed and credit ${formatINR(completeTarget.match.prize)} to ${completeTarget.winnerIgn}?`
            : ''
        }
        confirmLabel="Complete & Credit"
        onCancel={() => setCompleteTarget(null)}
        onConfirm={() => {
          if (completeTarget) {
            onDeclareResult(completeTarget.match.id, completeTarget.winnerId);
            setCompleteTarget(null);
          }
        }}
      />
    </div>
  );
}
