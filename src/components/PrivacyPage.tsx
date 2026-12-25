import { Shield, FileText, ArrowLeft, Lock, Trash2, Database, Users, MessageSquare, Download } from "lucide-react";

interface PrivacyPageProps {
  onBack: () => void;
}

export default function PrivacyPage({ onBack }: PrivacyPageProps) {
  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#1B1A18] font-sans antialiased selection:bg-[#8B6B3F] selection:text-white">
      <div className="h-1.5 w-full bg-[#8B6B3F]" />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex items-center justify-between mb-10 border-b border-[#E5DECE] pb-6">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-xs uppercase font-bold tracking-wider text-[#8B6B3F] hover:text-[#1B1A18] transition p-1 cursor-pointer bg-transparent border-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go Back</span>
          </button>

          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#8B6B3F]" />
            <span className="font-mono text-xs uppercase tracking-widest text-[#8B6B3F] font-bold">
              Android &amp; Web App Policy
            </span>
          </div>
        </div>

        <div className="space-y-6 text-left">
          <div className="space-y-2">
            <h1 className="font-serif text-3xl sm:text-4xl text-[#1B1A18] font-extrabold tracking-tight">
              Privacy Policy &amp; Data Practices
            </h1>
            <p className="text-xs font-mono text-zinc-500">
              TailorShopManager (com.tailorshopmanager.tsm &amp; Web App/PWA) &bull; Last Updated: December 25, 2026
            </p>
          </div>

          <div className="p-6 bg-[#F5F2EB] border border-[#E5DECE] rounded-lg">
            <span className="font-mono text-[10px] text-[#8B6B3F] uppercase tracking-wider font-extrabold block mb-2">
              Summary Statement
            </span>
            <p className="text-sm font-serif italic text-zinc-700 leading-relaxed">
              &ldquo;TailorShopManager keeps your customers, measurements, orders, inventory, staff wages, and optional B2B ledgers synced across Android and the Web App using Google Sign-In and Firebase. We never sell your data, run ad-broker trackers, or share customer measurements without your explicit action.&rdquo;
            </p>
          </div>

          <div className="prose prose-stone max-w-none text-zinc-700 space-y-8 pt-4">
            <section className="space-y-3">
              <h3 className="font-serif text-lg font-bold text-[#1B1A18] flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded bg-[#8B6B3F]/10 text-[#8B6B3F] text-xs font-mono">01</span>
                Information You Store in TailorShopManager
              </h3>
              <ul className="list-disc pl-5 text-sm space-y-1.5 font-sans text-zinc-600">
                <li><strong>Account &amp; Shop Profile:</strong> Google Sign-In email/UID, display name, optional proprietor phone/address, and optional shop branding shown on receipts and in the in-app partner directory.</li>
                <li><strong>Customers &amp; Sizing:</strong> Customer contact details, notes, custom English &amp; Urdu/RTL sizing templates, fields, and saved measurement profiles.</li>
                <li><strong>Orders, Ledgers &amp; Stock:</strong> Order status tracking, billing ledgers, payment records, fabric inventory quantities, rates, and shareable receipts.</li>
                <li><strong>Staff Wages:</strong> Worker directory, piece-rate work entries, wage payment records, and payout slips.</li>
                <li><strong>Local App Preferences:</strong> Optional 4&ndash;6 digit App PIN lock, theme selection, and offline browser/device cache.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h3 className="font-serif text-lg font-bold text-[#1B1A18] flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded bg-[#8B6B3F]/10 text-[#8B6B3F] text-xs font-mono">02</span>
                Cloud Sync &amp; Google Firebase Security
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-2">
                <div className="p-4 border border-[#E5DECE] rounded bg-white space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#8B6B3F] uppercase font-mono">
                    <Lock className="w-4 h-4" />
                    <span>Google Sign-In Auth</span>
                  </div>
                  <p className="text-xs text-zinc-600">
                    Authentication uses Google OAuth 2.0 via Firebase Auth. Your Google password is never accessible to TailorShopManager.
                  </p>
                </div>
                <div className="p-4 border border-[#E5DECE] rounded bg-white space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#8B6B3F] uppercase font-mono">
                    <Database className="w-4 h-4" />
                    <span>Scoped Firestore Workspace</span>
                  </div>
                  <p className="text-xs text-zinc-600">
                    Shop records are encrypted in transit (HTTPS/TLS) and stored under your unique account ID, protected by database security rules.
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="font-serif text-lg font-bold text-[#1B1A18] flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded bg-[#8B6B3F]/10 text-[#8B6B3F] text-xs font-mono">03</span>
                Optional Collaboration &amp; Partner Chat
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-2">
                <div className="p-4 border border-[#E5DECE] rounded bg-white space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#8B6B3F] uppercase font-mono">
                    <Users className="w-4 h-4" />
                    <span>Helpers &amp; B2B Ledgers</span>
                  </div>
                  <p className="text-xs text-zinc-600">
                    Invite Helpers with granular Wage and B2B permissions (None, Add Only, Add &amp; Edit), or link B2B partners to share wholesale invoices and payments. Revoke access anytime.
                  </p>
                </div>
                <div className="p-4 border border-[#E5DECE] rounded bg-white space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#8B6B3F] uppercase font-mono">
                    <MessageSquare className="w-4 h-4" />
                    <span>Partner Chat &amp; Safety</span>
                  </div>
                  <p className="text-xs text-zinc-600">
                    Basic business profile info appears in the registered directory for partner discovery. Shared customer sizing cards are saved only when accepted. Block &amp; Report controls are built in.
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="font-serif text-lg font-bold text-[#1B1A18] flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded bg-[#8B6B3F]/10 text-[#8B6B3F] text-xs font-mono">04</span>
                Advertising (AdSense &amp; AdMob) &amp; User-Initiated Sharing
              </h3>
              <p className="text-sm leading-relaxed text-zinc-600">
                We do not sell, rent, or transfer your private customer measurements, phone numbers, or financial ledgers to advertisers or data brokers. To support free access, the web app and landing pages may display ads served by <strong>Google AdSense</strong> and the Android app may display ads served by <strong>Google AdMob</strong>. Google and its partners may use cookies or device identifiers to serve ads based on your visits to this and other websites. You can manage or opt out of personalized ads anytime via{' '}
                <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="text-[#8B6B3F] underline font-medium">Google Ad Settings</a>.
              </p>
              <p className="text-sm leading-relaxed text-zinc-600">
                Receipts and sizing details are shared via WhatsApp, clipboard, system share, or printing only when you explicitly initiate those actions. Android notifications use Firebase Cloud Messaging strictly for workspace alerts (such as invites, B2B updates, and shared cards).
              </p>
            </section>

            <section className="space-y-3">
              <h3 className="font-serif text-lg font-bold text-[#1B1A18] flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded bg-[#8B6B3F]/10 text-[#8B6B3F] text-xs font-mono">05</span>
                Backups, Retention &amp; Account Deletion
              </h3>
              <div className="bg-white border border-[#E5DECE] p-4 rounded text-sm space-y-2 text-zinc-600 font-mono">
                <div className="flex items-center gap-2 text-xs font-bold text-zinc-700">
                  <Download className="w-4 h-4 text-emerald-600" />
                  <span>Unified JSON Backup: Export &amp; restore shop profile and records anytime</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold text-zinc-700">
                  <Trash2 className="w-4 h-4 text-rose-600" />
                  <span>Account Deletion: Request full removal via amiralikh.khan02@gmail.com</span>
                </div>
              </div>
              <p className="text-xs text-zinc-500">
                Full policy URL: <a href="/privacy.html" className="text-[#8B6B3F] underline font-semibold">/privacy.html</a> &bull; Deletion guide: <a href="/delete-account.html" className="text-[#8B6B3F] underline font-semibold">/delete-account.html</a>
              </p>
            </section>

            <div className="pt-8 border-t border-[#E5DECE] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="text-left">
                <p className="text-xs font-bold uppercase text-zinc-400 font-mono">Contact Support</p>
                <a href="mailto:amiralikh.khan02@gmail.com" className="text-sm font-serif font-bold text-[#8B6B3F] hover:underline">
                  amiralikh.khan02@gmail.com
                </a>
              </div>

              <button
                onClick={onBack}
                className="px-6 py-2.5 bg-[#8B6B3F] hover:bg-[#1B1A18] text-white font-mono text-xs uppercase tracking-wider font-extrabold cursor-pointer transition rounded"
              >
                Back to Home
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
