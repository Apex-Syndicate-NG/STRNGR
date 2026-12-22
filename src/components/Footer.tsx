import { BrandLogo } from './BrandLogo';

export type LegalTopic = 'privacy' | 'safety' | 'terms';

interface FooterProps {
  onOpenLegal: (topic: LegalTopic) => void;
  onStartChatting: () => void;
}

export function Footer({ onOpenLegal, onStartChatting }: FooterProps) {
  return (
    <footer className="border-t border-violet-300/10 bg-[#070710]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div className="space-y-2.5">
          <BrandLogo size="sm" showWordmark />
          <p className="text-sm text-slate-400">Stranger connections, reimagined.</p>
        </div>

        <nav className="flex flex-wrap items-center gap-x-7 gap-y-3 text-sm text-slate-400">
          <button
            onClick={() => onOpenLegal('privacy')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Privacy Policy
          </button>
          <button
            onClick={() => onOpenLegal('safety')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Safety Standards
          </button>
          <button
            onClick={() => onOpenLegal('terms')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Terms of Service
          </button>
          <button
            onClick={onStartChatting}
            className="text-cyan-300 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Start Chatting
          </button>
        </nav>
      </div>

      <div className="border-t border-white/5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} STRNGR. Moderated text conversations and group rooms.</span>
          <span>No precise location sharing · Age-group protected matching</span>
        </div>
      </div>
    </footer>
  );
}
