import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Check, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ageGroupFromBirthYear,
  AVATAR_COLOR_OPTIONS,
  avatarGradientClass,
  CURATED_INTERESTS,
  sanitizeHandle,
} from '../lib/constants';
import { formatReadableFirestoreError } from '../lib/firebase';
import { createUserProfileWithVerification } from '../services/strngrService';
import type { AvatarColor, ChatPreference } from '../types/strngr';
import { BrandLogo } from './BrandLogo';

interface OnboardingFlowProps {
  onComplete: () => void;
}

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const { user, logout, refreshProfile } = useAuth();
  const initialName = user?.displayName?.slice(0, 32) || '';
  const initialHandle = sanitizeHandle(initialName || user?.email?.split('@')[0] || 'member');

  const [displayName, setDisplayName] = useState(initialName);
  const [handle, setHandle] = useState(initialHandle.length >= 3 ? initialHandle : '');
  const [birthYearInput, setBirthYearInput] = useState('');
  const [bio, setBio] = useState('');
  const [avatarColor, setAvatarColor] = useState<AvatarColor>('violet');
  const [interests, setInterests] = useState<string[]>(['Music', 'Technology']);
  const [chatPreference, setChatPreference] = useState<ChatPreference>('both');
  const [acceptedSafety, setAcceptedSafety] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!user) return null;

  const toggleInterest = (tag: string) => {
    setInterests((prev) => {
      if (prev.includes(tag)) return prev.filter((item) => item !== tag);
      if (prev.length >= 10) return prev;
      return [...prev, tag];
    });
  };

  const parsedYear = Number(birthYearInput);
  const ageCheck = birthYearInput.length === 4 ? ageGroupFromBirthYear(parsedYear) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    const cleanHandle = sanitizeHandle(handle);
    if (cleanHandle.length < 3) {
      setError('Handle must be at least 3 letters, numbers, or underscores.');
      return;
    }
    const verified = ageGroupFromBirthYear(parsedYear);
    if (!verified.valid || !verified.ageGroup) {
      setError(verified.message || 'Please enter a valid birth year.');
      return;
    }
    if (!acceptedSafety) {
      setError('Please confirm that you agree to STRNGR safety guidelines and accurate age verification.');
      return;
    }

    setSubmitting(true);
    try {
      await createUserProfileWithVerification({
        uid: user.uid,
        email: user.email || '',
        displayName,
        handle: cleanHandle,
        bio,
        avatarColor,
        interests,
        birthYear: parsedYear,
        ageGroup: verified.ageGroup,
        chatPreference,
      });
      refreshProfile();
      onComplete();
    } catch (err) {
      setError(formatReadableFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] py-12 px-4 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-2xl strngr-card rounded-2xl p-6 sm:p-10 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-8">
          <div className="flex items-center gap-3.5">
            <BrandLogo size="md" />
            <div>
              <h1 className="font-display text-2xl font-bold text-white">Set up your STRNGR profile</h1>
              <p className="text-sm text-slate-400 mt-0.5">
                Private by design. Verify your age cohort before joining any chat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className="text-xs text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign out
          </button>
        </div>

        {error && (
          <div className="mb-6 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Identity Preview + Color Picker */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-white/5">
            <div
              className={`h-16 w-16 rounded-2xl bg-gradient-to-br ${avatarGradientClass(
                avatarColor
              )} flex items-center justify-center font-display text-2xl font-bold text-white shrink-0`}
            >
              {(displayName.trim()[0] || 'S').toUpperCase()}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-300">Avatar accent</p>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAvatarColor(opt.id)}
                    className={`h-8 w-8 rounded-full bg-gradient-to-br ${opt.bg} flex items-center justify-center transition-transform cursor-pointer ${
                      avatarColor === opt.id ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                    }`}
                    aria-label={`Select ${opt.label} accent`}
                  >
                    {avatarColor === opt.id && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Core Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="onb-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Display name
              </label>
              <input
                id="onb-name"
                type="text"
                maxLength={32}
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Jordan"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
              />
            </div>

            <div>
              <label htmlFor="onb-handle" className="block text-xs font-medium text-slate-300 mb-1.5">
                Username handle
              </label>
              <input
                id="onb-handle"
                type="text"
                maxLength={24}
                required
                value={handle}
                onChange={(e) => setHandle(sanitizeHandle(e.target.value))}
                placeholder="e.g. midnight_reader"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 font-mono"
              />
            </div>
          </div>

          {/* Age Verification */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label htmlFor="onb-birthyear" className="block text-xs font-medium text-slate-300 mb-1.5">
                Birth year (kept private, locks age cohort)
              </label>
              <input
                id="onb-birthyear"
                type="number"
                min={1900}
                max={new Date().getFullYear()}
                required
                value={birthYearInput}
                onChange={(e) => setBirthYearInput(e.target.value.slice(0, 4))}
                placeholder="e.g. 2001"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 font-mono tabular-nums"
              />
              {ageCheck && (
                <p
                  className={`text-xs mt-1.5 ${
                    ageCheck.valid ? 'text-cyan-300' : 'text-rose-300'
                  }`}
                >
                  {ageCheck.valid
                    ? `Verified cohort: ${ageCheck.ageGroup} (${ageCheck.ageGroup === '13-17' ? 'Teen rooms only' : 'Adult rooms only'})`
                    : ageCheck.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="onb-pref" className="block text-xs font-medium text-slate-300 mb-1.5">
                Default matching preference
              </label>
              <select
                id="onb-pref"
                value={chatPreference}
                onChange={(e) => setChatPreference(e.target.value as ChatPreference)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white focus:outline-none focus:border-cyan-400/60"
              >
                <option value="both">Both random & interests</option>
                <option value="interests">Prioritize shared interests</option>
                <option value="random">Pure random matching</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="onb-bio" className="block text-xs font-medium text-slate-300 mb-1.5">
              Short bio (optional, avoid sharing contact info)
            </label>
            <textarea
              id="onb-bio"
              rows={2}
              maxLength={200}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="A sentence about what you love talking about..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 resize-none"
            />
          </div>

          {/* Interest Picker */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-300">Interests</span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">{interests.length}/10</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {CURATED_INTERESTS.map((tag) => {
                const selected = interests.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleInterest(tag)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-violet-500/25 text-white border border-violet-400/60'
                        : 'bg-white/[0.03] text-slate-400 border border-white/10 hover:text-slate-200 hover:bg-white/[0.07]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Safety Pledge */}
          <label className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.025] border border-violet-300/12 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedSafety}
              onChange={(e) => setAcceptedSafety(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-cyan-400 cursor-pointer"
            />
            <span className="text-xs text-slate-300 leading-relaxed">
              I confirm my birth year is accurate, I will not share personal contact details or harass others, and I understand STRNGR enforces strict age-group separation and moderated text conversations.
            </span>
          </label>

          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              Email & birth year stay private
            </span>

            <button
              type="submit"
              disabled={submitting || (ageCheck !== null && !ageCheck.valid)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl strngr-gradient-btn text-white text-sm font-semibold transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Complete Setup
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
