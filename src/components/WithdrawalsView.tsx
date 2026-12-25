import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  History,
  Search,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type {
  PlayerRecord,
  TransactionKind,
  TransactionRecord,
  WithdrawalRecord,
  WithdrawalStatus,
} from '../types';
import { formatDateTimeShort, formatINR } from '../data/seed';
import { ConfirmDialog } from './ConfirmDialog';

interface WithdrawalsViewProps {
  withdrawals: WithdrawalRecord[];
  players: PlayerRecord[];
  transactions: TransactionRecord[];
  onMarkPaid: (id: number, utr: string) => boolean;
  onReject: (id: number) => void;
  onNotify: (msg: string) => void;
}

type WithdrawalFilter = 'All' | WithdrawalStatus;
type LedgerFilter = 'All' | 'Payouts' | 'Coins' | 'Deposits';

function buildUpiPayUri(upi: string, playerName: string, amount: number): string {
  const params = new URLSearchParams({
    pa: upi,
    pn: playerName,
    am: String(amount),
    cu: 'INR',
    tn: `BattleZone Payout`,
  });
  return `upi://pay?${params.toString()}`;
}

export function WithdrawalsView({
  withdrawals,
  players,
  transactions,
  onMarkPaid,
  onReject,
  onNotify,
}: WithdrawalsViewProps) {
  const [filter, setFilter] = useState<WithdrawalFilter>('All');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [utrInputs, setUtrInputs] = useState<Record<number, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [approveTarget, setApproveTarget] = useState<{
    withdrawal: WithdrawalRecord;
    playerName: string;
    utr: string;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{
    withdrawal: WithdrawalRecord;
    playerName: string;
  } | null>(null);

  const playerMap = useMemo(() => {
    const map = new Map<number, PlayerRecord>();
    for (const p of players) map.set(p.id, p);
    return map;
  }, [players]);

  const summary = useMemo(() => {
    let pendingAmount = 0;
    let pendingCount = 0;
    let paidAmount = 0;
    let paidCount = 0;
    let rejectedCount = 0;

    for (const w of withdrawals) {
      if (w.st === 'Pending') {
        pendingAmount += w.amt;
        pendingCount += 1;
      } else if (w.st === 'Paid') {
        paidAmount += w.amt;
        paidCount += 1;
      } else {
        rejectedCount += 1;
      }
    }

    return {
      pendingAmount,
      pendingCount,
      paidAmount,
      paidCount,
      rejectedCount,
      totalCount: withdrawals.length,
    };
  }, [withdrawals]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return withdrawals.filter((w) => {
      if (filter !== 'All' && w.st !== filter) return false;
      if (!q) return true;
      const p = playerMap.get(w.pid);
      const name = (p?.ign ?? `Player #${w.pid}`).toLowerCase();
      const uid = (p?.uid ?? '').toLowerCase();
      return (
        name.includes(q) ||
        uid.includes(q) ||
        w.upi.toLowerCase().includes(q) ||
        w.ref.toLowerCase().includes(q)
      );
    });
  }, [withdrawals, filter, searchQuery, playerMap]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = transactions.filter((tx) => {
      if (ledgerFilter === 'Payouts' && tx.kind !== 'Payout' && tx.kind !== 'Refund') {
        return false;
      }
      if (
        ledgerFilter === 'Coins' &&
        tx.kind !== 'Coin Credit' &&
        tx.kind !== 'Coin Debit' &&
        tx.kind !== 'Prize'
      ) {
        return false;
      }
      if (ledgerFilter === 'Deposits' && tx.kind !== 'Deposit') {
        return false;
      }
      if (!q) return true;
      return (
        tx.playerName.toLowerCase().includes(q) ||
        tx.ref.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        tx.kind.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const aMs = new Date(a.createdAt).getTime();
      const bMs = new Date(b.createdAt).getTime();
      if (!Number.isNaN(aMs) && !Number.isNaN(bMs) && aMs !== bMs) {
        return bMs - aMs;
      }
      return b.id - a.id;
    });
  }, [transactions, ledgerFilter, searchQuery]);

  const handleCopyText = async (value: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1600);
      onNotify(`${label} copied to clipboard.`);
    } catch {
      onNotify(`Failed to copy ${label}.`);
    }
  };

  const getLedgerTone = (kind: TransactionKind): string => {
    switch (kind) {
      case 'Deposit':
      case 'Prize':
      case 'Coin Credit':
        return 'text-[#34D399]';
      case 'Refund':
        return 'text-[#FBBF24]';
      case 'Payout':
        return 'text-[#C084FC]';
      case 'Coin Debit':
        return 'text-[#FB7185]';
    }
  };

  const formatLedgerAmount = (tx: TransactionRecord): string => {
    const prefix = tx.kind === 'Payout' || tx.kind === 'Coin Debit' ? '-' : '+';
    if (tx.kind === 'Coin Credit' || tx.kind === 'Coin Debit') {
      return `${prefix}${tx.amt.toLocaleString('en-IN')} coins`;
    }
    return `${prefix}${formatINR(tx.amt)}`;
  };

  return (
    <div className="space-y-6">
      {/* Payout Desk Header & Live Summary */}
      <section className="relative bg-[#0B0B10] border border-[#241D35] rounded-2xl overflow-hidden">
        <div
          className="relative p-5 sm:p-6"
          style={{
            background:
              'radial-gradient(110% 90% at 100% 0%, rgba(168, 85, 247, 0.16) 0%, rgba(11, 11, 16, 0) 68%)',
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 w-3 h-3 border-t border-l border-[#A855F7]/45"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 w-3 h-3 border-t border-r border-[#A855F7]/45"
          />

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div>
              <p className="text-xs font-medium text-[#9C94B8]">
                UPI Settlement &amp; Treasury Ledger
              </p>
              <h2 className="font-display italic font-bold text-2xl sm:text-3xl tracking-wide text-white mt-0.5">
                Payout Desk
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-5 sm:gap-8 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#241D35]">
              <div>
                <p className="text-[11px] font-medium text-[#9C94B8]">Pending Queue</p>
                <p className="text-lg sm:text-xl font-bold text-[#FBBF24] font-mono tabular-nums mt-0.5">
                  {formatINR(summary.pendingAmount)}
                </p>
                <p className="text-[11px] text-[#9C94B8] tabular-nums">
                  {summary.pendingCount} {summary.pendingCount === 1 ? 'request' : 'requests'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#9C94B8]">Disbursed</p>
                <p className="text-lg sm:text-xl font-bold text-[#34D399] font-mono tabular-nums mt-0.5">
                  {formatINR(summary.paidAmount)}
                </p>
                <p className="text-[11px] text-[#9C94B8] tabular-nums">
                  {summary.paidCount} settled
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#9C94B8]">Total Volume</p>
                <p className="text-lg sm:text-xl font-bold text-white font-mono tabular-nums mt-0.5">
                  {summary.totalCount}
                </p>
                <p className="text-[11px] text-[#9C94B8] tabular-nums">
                  {summary.rejectedCount} refunded
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#241D35] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-[#050507] border border-[#241D35] rounded-xl overflow-x-auto max-w-full">
              {(
                [
                  ['All', summary.totalCount > 0 ? `All (${summary.totalCount})` : 'All'],
                  [
                    'Pending',
                    summary.pendingCount > 0 ? `Pending (${summary.pendingCount})` : 'Pending',
                  ],
                  ['Paid', summary.paidCount > 0 ? `Approved (${summary.paidCount})` : 'Approved'],
                  [
                    'Rejected',
                    summary.rejectedCount > 0
                      ? `Rejected (${summary.rejectedCount})`
                      : 'Rejected',
                  ],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    filter === key
                      ? 'bg-[#A855F7] text-white'
                      : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="w-3.5 h-3.5 text-[#9C94B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search player, UPI, UTR..."
                aria-label="Search withdrawal requests"
                className="w-full bg-[#050507] border border-[#241D35] rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9C94B8] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Payout Vouchers */}
      {filtered.length === 0 ? (
        <div className="bg-[#0B0B10] border border-[#241D35] rounded-2xl p-10 text-center space-y-2">
          <Wallet className="w-6 h-6 text-[#9C94B8] mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-white">No payout requests match</p>
          <p className="text-xs text-[#9C94B8]">
            {searchQuery
              ? 'Try clearing your search or switching the status filter.'
              : 'No withdrawal requests found in this category.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((w) => {
            const p = playerMap.get(w.pid);
            const playerName = p?.ign ?? `Player #${w.pid}`;
            const utrValue = utrInputs[w.id] ?? '';
            const utrDigits = utrValue.replace(/\D/g, '');
            const isUtrReady = /^\d{12}$/.test(utrDigits);
            const upiCopyKey = `upi-${w.id}`;
            const utrCopyKey = `utr-${w.id}`;

            return (
              <article
                key={w.id}
                className="bg-[#0B0B10] border border-[#241D35] rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div className="p-5 space-y-4">
                  {/* Top Header Strip */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[#9C94B8]">
                        <span className="font-mono tabular-nums text-[#C084FC]">
                          #{String(w.id).padStart(3, '0')}
                        </span>
                        <span aria-hidden="true" className="text-[#5A5273]">
                          ·
                        </span>
                        <span className="tabular-nums truncate">
                          {formatDateTimeShort(w.createdAt)}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white truncate mt-1">
                        {playerName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#9C94B8] mt-0.5">
                        {p ? (
                          <span className="font-mono tabular-nums">UID {p.uid}</span>
                        ) : null}
                        {p ? (
                          <>
                            <span aria-hidden="true" className="text-[#5A5273]">
                              ·
                            </span>
                            <span className="font-mono tabular-nums">
                              Wallet {p.coins} coins
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-display italic font-bold text-3xl leading-none text-white tabular-nums">
                        {formatINR(w.amt)}
                      </p>
                      <div className="mt-2">
                        {w.st === 'Paid' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#34D399]">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Paid</span>
                          </span>
                        ) : w.st === 'Rejected' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FB7185]">
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Rejected</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FBBF24]">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pending Review</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* UPI Destination Row */}
                  <div className="py-3 border-y border-[#241D35] flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#9C94B8]">
                        Destination UPI ID
                      </p>
                      <p className="text-sm font-mono text-white truncate mt-0.5">
                        {w.upi}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyText(w.upi, upiCopyKey, `UPI ID ${w.upi}`)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#241D35] bg-[#050507] text-xs font-semibold text-[#D8B4FE] hover:text-white hover:border-[#A855F7]/70 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedKey === upiCopyKey ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                            <span className="text-[#34D399]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copy UPI</span>
                          </>
                        )}
                      </button>

                      {w.st === 'Pending' ? (
                        <a
                          href={buildUpiPayUri(w.upi, playerName, w.amt)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#241D35] bg-[#171225] text-xs font-semibold text-white hover:border-[#A855F7]/70 transition-colors whitespace-nowrap"
                        >
                          <span>Pay UPI</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#C084FC]" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {/* Action / Settlement Area */}
                  {w.st === 'Pending' ? (
                    <div className="space-y-3">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label
                            htmlFor={`utr-input-${w.id}`}
                            className="text-xs font-medium text-[#9C94B8]"
                          >
                            Verified 12-Digit UTR
                          </label>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              isUtrReady ? 'text-[#34D399]' : 'text-[#9C94B8]'
                            }`}
                          >
                            {utrDigits.length}/12 digits
                          </span>
                        </div>
                        <input
                          id={`utr-input-${w.id}`}
                          type="text"
                          inputMode="numeric"
                          maxLength={12}
                          value={utrValue}
                          onChange={(e) =>
                            setUtrInputs((prev) => ({
                              ...prev,
                              [w.id]: e.target.value.replace(/\D/g, ''),
                            }))
                          }
                          placeholder="Enter 12-digit UTR (e.g. 432198765432)"
                          className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm font-mono tracking-wider text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isUtrReady) {
                              onNotify('Enter a valid 12-digit UTR number before approving.');
                              return;
                            }
                            setApproveTarget({
                              withdrawal: w,
                              playerName,
                              utr: utrDigits,
                            });
                          }}
                          className={`text-xs sm:text-sm font-bold px-3.5 py-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                            isUtrReady
                              ? 'bg-[#A855F7] hover:bg-[#9333EA] text-white shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]'
                              : 'bg-[#171225] text-[#9C94B8] border border-[#241D35] hover:text-white'
                          }`}
                        >
                          Approve &amp; Pay
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setRejectTarget({
                              withdrawal: w,
                              playerName,
                            })
                          }
                          className="text-xs sm:text-sm font-semibold px-3.5 py-2.5 rounded-lg border border-[#241D35] text-[#FDA4AF] hover:border-[#FB7185]/70 hover:bg-[#FB7185]/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Reject &amp; Refund
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9C94B8]">
                      <span className="tabular-nums">
                        {w.processedAt
                          ? `Processed ${formatDateTimeShort(w.processedAt)}`
                          : 'Processed'}
                      </span>
                      {w.st === 'Paid' && w.ref ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(w.ref, utrCopyKey, `UTR ${w.ref}`)
                          }
                          className="inline-flex items-center gap-1.5 font-mono text-white hover:text-[#D8B4FE] cursor-pointer"
                        >
                          <span>UTR {w.ref}</span>
                          {copiedKey === utrCopyKey ? (
                            <Check className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-[#9C94B8]" aria-hidden="true" />
                          )}
                        </button>
                      ) : w.st === 'Rejected' ? (
                        <span className="text-[#FB7185]">Credited back to wallet</span>
                      ) : null}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Transaction History Ledger */}
      <section className="bg-[#0B0B10] border border-[#241D35] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#241D35] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-4 h-4 text-[#C084FC]" aria-hidden="true" />
            <h2 className="text-sm sm:text-base font-semibold text-white">
              Transaction Ledger
            </h2>
            <span className="text-xs font-mono text-[#9C94B8] tabular-nums">
              · {filteredTransactions.length}
            </span>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#050507] border border-[#241D35] rounded-lg overflow-x-auto max-w-full">
            {(['All', 'Payouts', 'Coins', 'Deposits'] as const).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setLedgerFilter(tabKey)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  ledgerFilter === tabKey
                    ? 'bg-[#171225] text-white'
                    : 'text-[#9C94B8] hover:text-white'
                }`}
              >
                {tabKey}
              </button>
            ))}
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#9C94B8]">
            {searchQuery
              ? 'No ledger entries match your search and filter.'
              : 'No wallet transactions match this filter.'}
          </div>
        ) : (
          <>
            {/* Mobile Stacked Ledger */}
            <div className="md:hidden divide-y divide-[#241D35]">
              {filteredTransactions.map((tx) => {
                const tone = getLedgerTone(tx.kind);
                const refCopyKey = `tx-ref-m-${tx.id}`;
                return (
                  <div key={tx.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className={`font-semibold ${tone}`}>{tx.kind}</span>
                          <span aria-hidden="true" className="text-[#5A5273]">
                            ·
                          </span>
                          <span className="text-[#9C94B8] tabular-nums">
                            {formatDateTimeShort(tx.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-white truncate mt-1">
                          {tx.playerName}
                        </p>
                      </div>

                      <span
                        className={`font-mono text-sm font-bold whitespace-nowrap tabular-nums shrink-0 ${tone}`}
                      >
                        {formatLedgerAmount(tx)}
                      </span>
                    </div>

                    <p className="text-xs text-[#9C94B8] leading-relaxed">{tx.note}</p>

                    {tx.ref ? (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] font-mono text-[#9C94B8]">
                          Ref {tx.ref}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(tx.ref, refCopyKey, `Reference ${tx.ref}`)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9C94B8] hover:text-white cursor-pointer"
                        >
                          {copiedKey === refCopyKey ? (
                            <>
                              <Check className="w-3 h-3 text-[#34D399]" aria-hidden="true" />
                              <span className="text-[#34D399]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" aria-hidden="true" />
                              <span>Copy Ref</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table Ledger */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#241D35] text-xs font-medium text-[#9C94B8]">
                    <th className="py-3 px-5">Type</th>
                    <th className="py-3 px-4">Player</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Details</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#241D35]/70 text-xs">
                  {filteredTransactions.map((tx) => {
                    const tone = getLedgerTone(tx.kind);
                    const refCopyKey = `tx-ref-d-${tx.id}`;
                    return (
                      <tr key={tx.id} className="hover:bg-[#13101D] transition-colors">
                        <td className="py-3 px-5 font-semibold whitespace-nowrap">
                          <span className={tone}>{tx.kind}</span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-white whitespace-nowrap">
                          {tx.playerName}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#9C94B8] whitespace-nowrap">
                          {tx.ref ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(tx.ref, refCopyKey, `Reference ${tx.ref}`)
                              }
                              className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
                            >
                              <span>{tx.ref}</span>
                              {copiedKey === refCopyKey ? (
                                <Check className="w-3 h-3 text-[#34D399]" aria-hidden="true" />
                              ) : (
                                <Copy className="w-3 h-3 opacity-60" aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#9C94B8]">{tx.note}</td>
                        <td className="py-3 px-4 text-[#9C94B8] whitespace-nowrap tabular-nums">
                          {formatDateTimeShort(tx.createdAt)}
                        </td>
                        <td
                          className={`py-3 px-5 text-right font-mono font-bold whitespace-nowrap tabular-nums ${tone}`}
                        >
                          {formatLedgerAmount(tx)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <ConfirmDialog
        open={approveTarget !== null}
        title="Confirm Withdrawal Approval"
        message={
          approveTarget
            ? `Mark ${formatINR(approveTarget.withdrawal.amt)} withdrawal for ${approveTarget.playerName} (${approveTarget.withdrawal.upi}) as Paid with verified UTR ${approveTarget.utr}? Duplicate payouts are locked once approved.`
            : ''
        }
        confirmLabel="Confirm Payout"
        onCancel={() => setApproveTarget(null)}
        onConfirm={() => {
          if (approveTarget) {
            onMarkPaid(approveTarget.withdrawal.id, approveTarget.utr);
            setApproveTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={rejectTarget !== null}
        title="Reject & Refund Withdrawal?"
        message={
          rejectTarget
            ? `Reject ${formatINR(rejectTarget.withdrawal.amt)} request from ${rejectTarget.playerName}? The requested balance will be refunded back to the player's coins and winnings.`
            : ''
        }
        confirmLabel="Reject & Refund"
        tone="danger"
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => {
          if (rejectTarget) {
            onReject(rejectTarget.withdrawal.id);
            setRejectTarget(null);
          }
        }}
      />
    </div>
  );
}
