import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Flag, Loader2, X } from 'lucide-react';
import { REPORT_REASONS } from '../lib/constants';
import { formatReadableFirestoreError } from '../lib/firebase';
import { blockUserAccount, submitSafetyReport } from '../services/strngrService';
import type { ReportReason } from '../types/strngr';

interface ReportModalProps {
  open: boolean;
  reporterUid: string;
  reportedUid: string;
  reportedName: string;
  contextType: 'conversation' | 'room';
  contextId: string;
  onClose: () => void;
  onReportedAndBlocked?: () => void;
}

export function ReportModal({
  open,
  reporterUid,
  reportedUid,
  reportedName,
  contextType,
  contextId,
  onClose,
  onReportedAndBlocked,
}: ReportModalProps) {
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await submitSafetyReport({
        reporterUid,
        reportedUid,
        reportedName,
        contextType,
        contextId,
        reason,
        details,
      });
      if (alsoBlock && reporterUid !== reportedUid) {
        await blockUserAccount({
          blockerUid: reporterUid,
          blockedUid: reportedUid,
          blockedDisplayName: reportedName,
          reason: `Reported: ${reason}`,
        });
      }
      setSubmitted(true);
      setTimeout(() => {
        setSubmitted(false);
        setDetails('');
        if (alsoBlock && onReportedAndBlocked) {
          onReportedAndBlocked();
        }
        onClose();
      }, 900);
    } catch (err) {
      setError(formatReadableFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md strngr-card rounded-2xl p-6 sm:p-7 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 h-9 w-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Close report modal"
        >
          <X className="w-5 h-5" />
        </button>

        {submitted ? (
          <div className="py-10 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-cyan-400 mx-auto" />
            <h3 className="font-display text-lg font-bold text-white">Report submitted</h3>
            <p className="text-sm text-slate-400">
              {alsoBlock
                ? `${reportedName} has been reported and blocked from future matches.`
                : 'Thank you for helping keep STRNGR safe.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex items-center gap-3 pr-8">
              <div className="h-10 w-10 rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center shrink-0">
                <Flag className="w-5 h-5" />
              </div>
              <div>
                <h2 id="report-modal-title" className="font-display text-lg font-bold text-white">
                  Report {reportedName}
                </h2>
                <p className="text-xs text-slate-400">Reviewed privately by STRNGR moderators.</p>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {REPORT_REASONS.map((item) => (
                <label
                  key={item.id}
                  className={`flex items-start gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                    reason === item.id
                      ? 'bg-violet-500/15 border-violet-400/50'
                      : 'bg-white/[0.02] border-white/10 hover:bg-white/[0.05]'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={item.id}
                    checked={reason === item.id}
                    onChange={() => setReason(item.id)}
                    className="mt-1 accent-cyan-400"
                  />
                  <div>
                    <div className="text-sm font-medium text-white">{item.label}</div>
                    <div className="text-xs text-slate-400">{item.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div>
              <label htmlFor="report-details" className="block text-xs font-medium text-slate-300 mb-1.5">
                Additional context (optional)
              </label>
              <textarea
                id="report-details"
                rows={2}
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Briefly describe what happened..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 resize-none"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="h-4 w-4 rounded accent-rose-400"
              />
              Also block {reportedName} immediately
            </label>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Report
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
