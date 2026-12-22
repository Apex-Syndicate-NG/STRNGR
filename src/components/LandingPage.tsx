import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Compass, Lock, MessageSquare, ShieldCheck, Users } from 'lucide-react';
import { HERO_IMAGE_PATH, SAFETY_IMAGE_PATH } from '../lib/constants';
import { fetchCommunityStats } from '../services/strngrService';
import type { CommunityStats } from '../types/strngr';
import { BrandLogo } from './BrandLogo';

interface LandingPageProps {
  onStartChatting: () => void;
  onExploreRooms: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export function LandingPage({ onStartChatting, onExploreRooms, onOpenAuth }: LandingPageProps) {
  const [stats, setStats] = useState<CommunityStats | null>(null);
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const [safetyImgError, setSafetyImgError] = useState(false);

  useEffect(() => {
    let active = true;
    fetchCommunityStats().then((result) => {
      if (active) {
        setStats(result);
        setStatsLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const statItems = [
    { label: 'Verified members', value: stats ? stats.totalMembers : 0 },
    { label: 'Conversations started', value: stats ? stats.totalConversations : 0 },
    { label: 'Messages exchanged', value: stats ? stats.totalMessages : 0 },
    { label: 'Moderated group rooms', value: stats ? stats.totalRooms : 0 },
  ];

  return (
    <div className="relative overflow-x-clip">
      {/* Subtle atmospheric ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[1100px] h-[560px] rounded-full opacity-35 blur-[130px]"
        style={{
          background:
            'radial-gradient(circle at 35% 40%, rgba(124, 58, 237, 0.42), rgba(6, 182, 212, 0.22) 55%, transparent 80%)',
        }}
      />

      {/* HERO SECTION */}
      <section className="relative pt-14 pb-16 sm:pt-20 sm:pb-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-3 mb-6"
              >
                <BrandLogo size="md" />
                <span className="text-sm text-slate-400">
                  Stranger connections, reimagined.
                </span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="font-display font-extrabold tracking-tight text-white leading-[1.06] [text-wrap:balance]"
                style={{ fontSize: 'clamp(2.5rem, 4.6vw, 4.1rem)' }}
              >
                Meet someone.{' '}
                <span className="strngr-gradient-text">Start something.</span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="mt-6 text-base sm:text-lg text-slate-300/90 max-w-xl leading-relaxed"
              >
                Discover new people, share conversations and make unexpected connections in calm, moderated text rooms built for real human talk.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="mt-8 flex flex-wrap items-center gap-4"
              >
                <button
                  onClick={onStartChatting}
                  className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl strngr-gradient-btn text-white font-display font-semibold text-sm sm:text-base transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                >
                  START CHATTING
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={onExploreRooms}
                  className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl border border-violet-300/20 hover:border-cyan-400/45 bg-white/[0.03] hover:bg-white/[0.06] text-slate-100 text-sm sm:text-base font-medium transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  Explore Group Rooms
                </button>
              </motion.div>

              <p className="mt-6 text-xs text-slate-500">
                Real-time Firestore messaging · Age-cohort protected · No precise location sharing
              </p>
            </div>

            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 relative min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden strngr-hairline bg-[#0c0d1b]"
            >
              {!heroImgError ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Translucent smoked obsidian glass refracting violet and electric cyan light"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full ambient-grid flex items-center justify-center bg-gradient-to-br from-violet-950/60 via-[#080812] to-cyan-950/50">
                  <BrandLogo size="xl" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#080812]/90 via-transparent to-[#080812]/10"
              />
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 flex items-end justify-between gap-4">
                <div>
                  <p className="font-display text-lg font-semibold text-white">
                    Quiet by default. Alive when you match.
                  </p>
                  <p className="text-sm text-slate-300/80 mt-1">
                    WebRTC video chat (18+) with side-by-side text, plus moderated group rooms.
                  </p>
                </div>
              </div>
            </motion.div>
          </div>

          {/* LIVE COMMUNITY STATS (100% Real Firestore Data) */}
          <div className="mt-12 pt-8 border-t border-violet-300/10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
              <h2 className="font-display text-sm font-semibold text-slate-200">
                Live community activity
              </h2>
              <span className="text-xs text-slate-500">
                {statsLoaded
                  ? 'Directly from STRNGR Cloud Firestore'
                  : 'Loading database totals'}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
              {statItems.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="font-mono text-2xl sm:text-3xl font-semibold text-white tabular-nums">
                    {statsLoaded ? item.value.toLocaleString() : '—'}
                  </div>
                  <div className="text-xs sm:text-sm text-slate-400">{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ABOUT / HOW STRNGR WORKS */}
      <section id="about" className="py-16 sm:py-24 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              Built for real conversations, not chaotic feeds.
            </h2>
            <p className="mt-4 text-slate-400 text-base leading-relaxed">
              Every detail of STRNGR trades anonymity-for-shock-value for thoughtful discovery, fast real-time messaging, and safety guardrails you can rely on.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Large Asymmetric Card 1 */}
            <div className="md:col-span-7 strngr-card strngr-glow-border rounded-2xl p-7 sm:p-8 flex flex-col justify-between transition-all">
              <div>
                <div className="w-10 h-10 rounded-xl bg-violet-500/15 text-violet-300 flex items-center justify-center mb-5">
                  <Compass className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-bold text-white mb-2.5">
                  01. Random or interest-matched pairing
                </h3>
                <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-lg">
                  Jump into an instant spontaneous conversation, or add up to 10 interests—music, startups, gaming, cinema—to match with people searching on the same wavelength.
                </p>
              </div>
              <div className="mt-8 pt-5 border-t border-white/5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
                <span>Live searching state</span>
                <span>·</span>
                <span>One-tap next conversation</span>
                <span>·</span>
                <span>Shared interest highlights</span>
              </div>
            </div>

            {/* Card 2 */}
            <div className="md:col-span-5 strngr-card strngr-glow-border rounded-2xl p-7 sm:p-8 flex flex-col justify-between transition-all">
              <div>
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-300 flex items-center justify-center mb-5">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-bold text-white mb-2.5">
                  02. Real-time messaging
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Powered by Cloud Firestore real-time listeners—live messages, accurate server timestamps, typing indicators, and instant session exit with zero simulated bots.
                </p>
              </div>
              <p className="mt-8 pt-5 border-t border-white/5 text-xs text-slate-400">
                Text-first experience designed for calm, focused dialogue.
              </p>
            </div>

            {/* Card 3 */}
            <div className="md:col-span-5 strngr-card strngr-glow-border rounded-2xl p-7 sm:p-8 flex flex-col justify-between transition-all">
              <div>
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center mb-5">
                  <Users className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-bold text-white mb-2.5">
                  03. Moderated group rooms
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Prefer a group vibe? Join topic rooms for gaming, music, builders, or late-night thoughts—automatically separated into teen and adult tiers.
                </p>
              </div>
              <button
                onClick={onExploreRooms}
                className="mt-8 pt-5 border-t border-white/5 text-left text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                Browse moderated rooms
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Large Asymmetric Card 4 */}
            <div className="md:col-span-7 strngr-card strngr-glow-border rounded-2xl p-7 sm:p-8 flex flex-col justify-between transition-all">
              <div>
                <div className="w-10 h-10 rounded-xl bg-fuchsia-500/15 text-fuchsia-300 flex items-center justify-center mb-5">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-bold text-white mb-2.5">
                  04. Private by architecture
                </h3>
                <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-lg">
                  Emails and birth years live inside owner-only private database records. Your public card only shares your chosen display name, handle, avatar accent, and interests.
                </p>
              </div>
              <div className="mt-8 pt-5 border-t border-white/5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
                <span>Split PII collection</span>
                <span>·</span>
                <span>Contact-info auto redaction</span>
                <span>·</span>
                <span>Zero location tracking</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SAFETY SECTION */}
      <section id="safety" className="py-16 sm:py-24 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 relative min-h-[260px] rounded-2xl overflow-hidden strngr-hairline bg-[#0c0d1b]">
              {!safetyImgError ? (
                <img
                  src={SAFETY_IMAGE_PATH}
                  alt="Smoky crystal prism reflecting violet and cyan edge light"
                  referrerPolicy="no-referrer"
                  onError={() => setSafetyImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-950/60 via-[#080812] to-violet-950/40">
                  <ShieldCheck className="w-16 h-16 text-violet-400/60" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#080812]/80 via-transparent to-transparent"
              />
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-medium text-cyan-300 mb-3">Safety core</p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                Designed to stop problems before they escalate.
              </h2>
              <p className="mt-4 text-slate-400 leading-relaxed max-w-2xl">
                Safety is enforced both in the interface and directly inside Cloud Firestore security rules—so age barriers, message limits, and privacy guarantees hold even outside the browser.
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
                <div className="space-y-1.5 pt-4 border-t border-white/10">
                  <h3 className="font-display font-semibold text-white text-base">
                    Strict age-group isolation
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Database rules prevent matching or joining rooms across incompatible age tiers (13–17 vs. 18+).
                  </p>
                </div>

                <div className="space-y-1.5 pt-4 border-t border-white/10">
                  <h3 className="font-display font-semibold text-white text-base">
                    Automated moderation
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Anti-harassment checks, spam throttling, link limits, and automatic redaction of phone numbers and emails.
                  </p>
                </div>

                <div className="space-y-1.5 pt-4 border-t border-white/10">
                  <h3 className="font-display font-semibold text-white text-base">
                    One-tap report & block
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Flag inappropriate behavior straight to the moderation queue and immediately exclude blocked members.
                  </p>
                </div>

                <div className="space-y-1.5 pt-4 border-t border-white/10">
                  <h3 className="font-display font-semibold text-white text-base">
                    Age-verified video (18+)
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Direct WebRTC video requires explicit camera permission and adult age verification; teens stay in moderated text rooms.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="py-16 sm:py-24 border-t border-white/5">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <div className="flex justify-center mb-6">
            <BrandLogo size="lg" />
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            Ready for a better conversation?
          </h2>
          <p className="mt-4 text-slate-400 text-base max-w-lg mx-auto">
            Create your private profile, verify your age cohort, and meet someone new in seconds.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button
              onClick={onStartChatting}
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl strngr-gradient-btn text-white font-display font-semibold text-sm sm:text-base transition-all cursor-pointer"
            >
              START CHATTING
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onOpenAuth('signup')}
              className="px-6 py-3.5 rounded-xl border border-violet-300/20 hover:border-violet-300/40 text-slate-200 text-sm sm:text-base font-medium transition-all cursor-pointer"
            >
              Create account
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
