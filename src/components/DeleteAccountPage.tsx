import { ArrowLeft, ShieldAlert, Mail, Users, CheckCircle, Download } from "lucide-react";

interface DeleteAccountPageProps {
  onBack: () => void;
}

export default function DeleteAccountPage({ onBack }: DeleteAccountPageProps) {
  return (
    <div className="min-h-screen bg-[#F6F4EB] text-brand-charcoal font-sans antialiased py-16 px-4 flex flex-col justify-between">
      <div className="max-w-3xl mx-auto w-full bg-white border-2 border-[#8B6B3F]/20 rounded-xl shadow-lg p-8 sm:p-12 relative paper-grain text-left">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-gold hover:text-brand-charcoal transition mb-8 cursor-pointer bg-transparent border-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Landing</span>
        </button>

        <header className="border-b border-zinc-200 pb-6 mb-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-50 border border-red-200 rounded-full text-[10px] font-mono font-bold text-red-700 uppercase tracking-widest mb-4">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Data Protection Compliance</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-extrabold tracking-tight text-brand-charcoal">
            Account &amp; User Data Deletion Guide
          </h1>
          <p className="text-xs text-brand-slate mt-2 font-mono uppercase tracking-wider">
            Android &amp; Web App (PWA) &bull; Last Updated: December 21, 2026
          </p>
        </header>

        <main className="space-y-8 text-sm sm:text-base leading-relaxed text-zinc-600">
          <section className="space-y-3">
            <h2 className="font-serif text-lg font-bold text-brand-charcoal flex items-center gap-2">
              <span className="text-brand-gold">1.</span>
              <span>Export Your Backup First</span>
            </h2>
            <p className="text-zinc-600 text-sm">
              Your customers, sizing templates, orders, fabric inventory, and staff wage ledgers belong to you. Before deleting your account, you can download a copy anytime via <strong className="inline-flex items-center gap-1"><Download className="w-3.5 h-3.5 text-brand-gold" /> Profile &rarr; JSON Backup &rarr; Export File</strong>.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="font-serif text-lg font-bold text-brand-charcoal flex items-center gap-2">
              <span className="text-brand-gold">2.</span>
              <span className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-brand-gold" />
                <span>Request Permanent Account Deletion</span>
              </span>
            </h2>
            <p className="text-zinc-600 text-sm">
              To permanently delete your TailorShopManager Google-linked account and synced cloud workspace (across both Android and Web App/PWA), send a deletion request from your registered email:
            </p>

            <div className="bg-red-50/50 border border-red-100 rounded-lg p-5 space-y-3 text-xs sm:text-sm">
              <span className="font-bold text-red-950 uppercase font-mono tracking-wide block">
                Include in your email:
              </span>
              <ul className="space-y-1.5 text-zinc-700 pl-4 list-disc font-medium">
                <li><strong>Subject Line:</strong> TailorShopManager - Account Deletion Request</li>
                <li><strong>Account Email:</strong> Your Google Sign-In email address.</li>
                <li><strong>Shop / Proprietor Name:</strong> Your configured profile or shop name (if any).</li>
              </ul>

              <div className="pt-2 border-t border-red-200/50 text-zinc-600">
                Send to: <br />
                <a
                  href="mailto:amiralikh.khan02@gmail.com?subject=TailorShopManager%20-%20Account%20Deletion%20Request"
                  className="inline-block mt-1 font-mono font-extrabold text-red-700 underline text-sm hover:text-red-800 transition"
                >
                  amiralikh.khan02@gmail.com
                </a>
              </div>
            </div>

            <p className="text-[11px] text-zinc-500 italic">
              Once ownership is verified, your private cloud records, directory listing, and active Helper links are permanently deleted within 48 to 72 hours.
            </p>
          </section>

          <section className="space-y-3 bg-[#FBF9F3] p-5 rounded-xl border border-brand-gold/15">
            <h2 className="font-serif text-lg font-bold text-brand-charcoal flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-gold" />
              <span>3. Disconnect Helper Mode Only</span>
            </h2>
            <p className="text-zinc-600 text-sm">
              If you are connected as a Helper under another shop and simply want to return to your own workspace without deleting your account, tap <strong>Leave Helper</strong> inside your Profile screen.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg font-bold text-brand-charcoal flex items-center gap-2">
              <span className="text-brand-gold">4.</span>
              <span>What Gets Deleted vs. Retained</span>
            </h2>
            <p className="text-zinc-600 text-sm">
              Deleting your account removes your private workspace (customers, measurements, templates, orders, ledgers, payments, inventory, employees, wage records, B2B catalog, directory entry, and Helper links). Uninstalling the Android app or clearing browser storage removes local cached data and PIN settings. Copies of chat messages, accepted B2B entries, or accepted shared sizing cards held inside another independent shop&apos;s records may remain visible to that partner, and safety reports may be retained to prevent abuse.
            </p>
          </section>
        </main>

        <footer className="border-t border-zinc-100 mt-12 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-zinc-400 gap-4">
          <div className="flex items-center gap-1.5 font-mono">
            <CheckCircle className="w-4 h-4 text-[#4F5D2F]" />
            <span>Transparent Data Erasure Policy</span>
          </div>
          <span>&copy; 2026 TailorShopManager. All Rights Reserved.</span>
        </footer>
      </div>
    </div>
  );
}
