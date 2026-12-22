import { X } from 'lucide-react';
import type { LegalTopic } from './Footer';

interface LegalModalProps {
  topic: LegalTopic | null;
  onClose: () => void;
}

const CONTENT: Record<LegalTopic, { title: string; updated: string; sections: { heading: string; body: string }[] }> = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'Effective 2026',
    sections: [
      {
        heading: 'No public personal information',
        body: 'STRNGR separates public chat profiles from private account details. Your email address and birth year are stored in a private owner-only record and are never shown to other members.',
      },
      {
        heading: 'No location tracking',
        body: 'We do not request GPS access, display your city, or share IP addresses or precise coordinates with conversation partners.',
      },
      {
        heading: 'Automatic contact redaction',
        body: 'Our message moderation filter automatically redacts accidental email addresses and phone numbers before they are saved to a conversation or group room.',
      },
      {
        heading: 'Account control',
        body: 'You can edit your display name, handle, interests, and privacy toggles anytime from your Dashboard.',
      },
    ],
  },
  safety: {
    title: 'Safety Standards',
    updated: 'Community Protection Guide',
    sections: [
      {
        heading: 'Age-cohort isolation',
        body: 'During onboarding every member verifies their birth year. Teens (13–17) are isolated at the database rule level from adult queues and rooms. Cross-age matching between minors and adults is strictly blocked.',
      },
      {
        heading: 'Moderated text-first conversations',
        body: 'STRNGR prioritizes moderated 1-on-1 text sessions and topic-based group rooms instead of unrestricted anonymous video streams. Anti-harassment, duplicate-spam, and multi-link filters inspect every outgoing message.',
      },
      {
        heading: 'Instant report and block',
        body: 'Every active conversation and group room includes one-click reporting and blocking. Blocked members are excluded from your future matchmaking immediately.',
      },
      {
        heading: 'Zero tolerance',
        body: 'Harassment, threats, explicit solicitation, impersonation, and attempts to gather personal contact info are violations of STRNGR standards and are queued for moderation review.',
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    updated: 'Effective 2026',
    sections: [
      {
        heading: 'Eligibility',
        body: 'You must be at least 13 years old to create a STRNGR account and provide an accurate birth year so you are placed in the correct age cohort.',
      },
      {
        heading: 'Respectful conduct',
        body: 'You agree not to harass, spam, impersonate others, share illegal content, or attempt to circumvent moderation filters or age-group protections.',
      },
      {
        heading: 'Moderation and enforcement',
        body: 'Messages are checked against automated safety rules and reported conversations may be reviewed by authorized moderators to keep rooms welcoming and safe.',
      },
      {
        heading: 'Service availability',
        body: 'STRNGR uses real-time Cloud Firestore sessions and live matchmaking. Conversations occur exclusively with other real authenticated members currently searching in your age cohort.',
      },
    ],
  },
};

export function LegalModal({ topic, onClose }: LegalModalProps) {
  if (!topic) return null;
  const info = CONTENT[topic];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[85vh] overflow-y-auto strngr-card rounded-2xl p-6 sm:p-8 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h2 id="legal-modal-title" className="font-display text-2xl font-bold text-white">
              {info.title}
            </h2>
            <p className="text-xs text-slate-400 mt-1">{info.updated}</p>
          </div>
          <button
            onClick={onClose}
            className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-6">
          {info.sections.map((section) => (
            <div key={section.heading} className="space-y-1.5 pb-5 border-b border-white/5 last:border-b-0 last:pb-0">
              <h3 className="font-display text-base font-semibold text-slate-100">{section.heading}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{section.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
