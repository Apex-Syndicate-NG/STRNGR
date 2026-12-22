import { Check, Lock } from 'lucide-react';
import {
  ADULT_PREFERRED_AGE_OPTIONS,
  GENDER_OPTIONS,
  PREFERRED_GENDER_OPTIONS,
} from '../lib/constants';
import type { AdultPreferredAgeGroup, Gender, PreferredGender } from '../types/strngr';

interface GenderPreferenceSelectorProps {
  gender: Gender | null;
  preferredGender: PreferredGender | null;
  onChangeGender: (val: Gender) => void;
  onChangePreferredGender: (val: PreferredGender) => void;
  preferredAgeGroup?: AdultPreferredAgeGroup | null;
  onChangePreferredAgeGroup?: (val: AdultPreferredAgeGroup) => void;
  showAgeGroup?: boolean;
  showRequiredHints?: boolean;
  compact?: boolean;
}

export function GenderPreferenceSelector({
  gender,
  preferredGender,
  onChangeGender,
  onChangePreferredGender,
  preferredAgeGroup = null,
  onChangePreferredAgeGroup,
  showAgeGroup = false,
  showRequiredHints = true,
  compact = false,
}: GenderPreferenceSelectorProps) {
  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      <div
        className={`grid grid-cols-1 gap-5 ${
          showAgeGroup ? 'md:grid-cols-3' : 'md:grid-cols-2'
        }`}
      >
        {/* Your Gender */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label className="text-xs font-medium text-slate-300">Your gender</label>
            {showRequiredHints && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                  gender ? 'text-cyan-300' : 'text-amber-300/90'
                }`}
              >
                {gender ? (
                  <>
                    <Check className="w-3 h-3" />
                    Selected
                  </>
                ) : (
                  'Required'
                )}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {GENDER_OPTIONS.map((opt) => {
              const active = gender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeGender(opt.id)}
                  className={`px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer text-left ${
                    active
                      ? 'bg-violet-500/25 border-violet-400/70 text-white shadow-[0_0_16px_rgba(139,92,246,0.2)]'
                      : 'bg-[#0a0b18] border-white/10 text-slate-300 hover:border-violet-300/35 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Matching Gender */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label className="text-xs font-medium text-slate-300">Match me with</label>
            {showRequiredHints && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                  preferredGender ? 'text-cyan-300' : 'text-amber-300/90'
                }`}
              >
                {preferredGender ? (
                  <>
                    <Check className="w-3 h-3" />
                    Selected
                  </>
                ) : (
                  'Required'
                )}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {PREFERRED_GENDER_OPTIONS.map((opt) => {
              const active = preferredGender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangePreferredGender(opt.id)}
                  title={opt.desc}
                  className={`px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer text-left ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400/70 text-white shadow-[0_0_16px_rgba(34,211,238,0.18)]'
                      : 'bg-[#0a0b18] border-white/10 text-slate-300 hover:border-cyan-300/35 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Age Group (Adults 18+ only) */}
        {showAgeGroup && onChangePreferredAgeGroup && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="text-xs font-medium text-slate-300">
                Preferred age group (18+)
              </label>
              {showRequiredHints && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                    preferredAgeGroup ? 'text-cyan-300' : 'text-amber-300/90'
                  }`}
                >
                  {preferredAgeGroup ? (
                    <>
                      <Check className="w-3 h-3" />
                      Selected
                    </>
                  ) : (
                    'Required'
                  )}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {ADULT_PREFERRED_AGE_OPTIONS.map((opt) => {
                const active = preferredAgeGroup === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangePreferredAgeGroup(opt.id)}
                    title={opt.desc}
                    className={`px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer text-left ${
                      active
                        ? 'bg-indigo-500/25 border-cyan-400/65 text-white shadow-[0_0_16px_rgba(99,102,241,0.2)]'
                        : 'bg-[#0a0b18] border-white/10 text-slate-300 hover:border-indigo-300/40 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <p className="flex items-start gap-2 text-[11px] text-slate-500 leading-relaxed">
        <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-violet-400/80" />
        <span>
          {showAgeGroup
            ? 'Stored privately in your account settings and enforced mutually during matchmaking. Minimum age for adult matching is 18+, and preferences are never shown to strangers.'
            : 'Stored privately in your account settings and enforced mutually during matchmaking. Teen accounts (13–17) stay strictly inside the teen cohort.'}
        </span>
      </p>
    </div>
  );
}
