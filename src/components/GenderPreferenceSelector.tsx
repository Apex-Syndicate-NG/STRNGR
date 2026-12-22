import { Lock } from 'lucide-react';
import { GENDER_OPTIONS, PREFERRED_GENDER_OPTIONS } from '../lib/constants';
import type { Gender, PreferredGender } from '../types/strngr';

interface GenderPreferenceSelectorProps {
  gender: Gender;
  preferredGender: PreferredGender;
  onChangeGender: (val: Gender) => void;
  onChangePreferredGender: (val: PreferredGender) => void;
  compact?: boolean;
}

export function GenderPreferenceSelector({
  gender,
  preferredGender,
  onChangeGender,
  onChangePreferredGender,
  compact = false,
}: GenderPreferenceSelectorProps) {
  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Your Gender */}
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-2">
            Your gender
          </label>
          <div className="grid grid-cols-2 gap-2">
            {GENDER_OPTIONS.map((opt) => {
              const active = gender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeGender(opt.id)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer text-left ${
                    active
                      ? 'bg-violet-500/25 border-violet-400/65 text-white shadow-[0_0_16px_rgba(139,92,246,0.18)]'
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
          <label className="block text-xs font-medium text-slate-300 mb-2">
            Match me with
          </label>
          <div className="grid grid-cols-2 gap-2">
            {PREFERRED_GENDER_OPTIONS.map((opt) => {
              const active = preferredGender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangePreferredGender(opt.id)}
                  title={opt.desc}
                  className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer text-left ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400/65 text-white shadow-[0_0_16px_rgba(34,211,238,0.16)]'
                      : 'bg-[#0a0b18] border-white/10 text-slate-300 hover:border-cyan-300/35 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <p className="flex items-start gap-2 text-[11px] text-slate-500 leading-relaxed">
        <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-violet-400/80" />
        <span>
          Stored privately in your account settings and enforced mutually during matchmaking. Gender selection is never shown to strangers and never replaces 18+ age verification.
        </span>
      </p>
    </div>
  );
}
