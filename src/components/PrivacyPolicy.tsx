import { useState } from "react";
import { ShieldCheck, Cloud, Users, EyeOff, Eye } from "lucide-react";

interface PrivacyPolicyProps {
  onOpenFullPolicy?: () => void;
}

export default function PrivacyPolicy({ onOpenFullPolicy }: PrivacyPolicyProps) {
  const [activeCheck, setActiveCheck] = useState<"sync" | "access" | "ads">("sync");

  const corePolicies = [
    {
      id: "sync",
      icon: <Cloud className="w-5 h-5 text-[#4F5D2F]" />,
      title: "Google Sign-In & Encrypted Firebase Sync",
      desc: "Sign in with Google to keep customers, measurements, orders, inventory, and staff wages synchronized across the Android app and Web App/PWA over encrypted HTTPS/TLS connections.",
      fact: "Records are isolated under your Google account ID and protected by database security rules."
    },
    {
      id: "access",
      icon: <Users className="w-5 h-5 text-[#4F5D2F]" />,
      title: "Permission-Controlled Helpers & B2B Sharing",
      desc: "Share access only when you choose: assign Helpers granular Wage and B2B permissions (None, Add Only, Add & Edit), link B2B partners for wholesale bills, or send customer sizing cards over chat.",
      fact: "Revoke Helper access or block unwanted chat contacts anytime from your workspace."
    },
    {
      id: "ads",
      icon: <EyeOff className="w-5 h-5 text-[#4F5D2F]" />,
      title: "Private Shop Data & Transparent Ads",
      desc: "We never sell, rent, or share your customer records, measurements, or ledgers with advertisers. Free versions may show Google AdSense (web) or Google AdMob (Android) ads using standard advertising cookies or device identifiers.",
      fact: "Manage ad personalization anytime in Google Ad Settings. Export JSON backups or delete your account anytime."
    }
  ];

  const selectedPolicy = corePolicies.find((p) => p.id === activeCheck) || corePolicies[0];

  return (
    <section id="privacy" className="py-24 bg-brand-cream border-b border-brand-gold/20 scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 text-left">
            <span className="text-xs uppercase font-mono text-[#4F5D2F] font-bold tracking-widest inline-flex items-center gap-1.5 bg-brand-moss/10 px-3 py-1 rounded-full mb-3">
              <ShieldCheck className="w-4 h-4 text-brand-moss" />
              Privacy &amp; Data Safety
            </span>

            <h2 className="font-serif text-3xl sm:text-4xl text-brand-charcoal font-bold tracking-tight mb-4">
              Your Client&apos;s Measures Stay Under Your Control
            </h2>

            <p className="text-sm text-brand-slate mb-8 leading-relaxed">
              TailorShopManager protects your bespoke shop data with Google Sign-In, scoped Firestore security rules, local PIN locking, and user-controlled sharing for Helpers, B2B partners, and Partner Chat.
            </p>

            <div className="space-y-4">
              {corePolicies.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setActiveCheck(p.id as "sync" | "access" | "ads")}
                  className={`p-4 border rounded-xl transition-all cursor-pointer text-left ${
                    activeCheck === p.id
                      ? "bg-brand-cream border-brand-gold/60 ring-1 ring-brand-gold/15 shadow-xs"
                      : "bg-[#FCFAF2]/50 border-brand-gold/15 hover:bg-[#FCFAF2] hover:border-brand-gold/30"
                  }`}
                >
                  <div className="flex gap-3.5">
                    <div className="w-9 h-9 rounded-full bg-brand-moss/10 flex items-center justify-center shrink-0">
                      {p.icon}
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-sm text-brand-charcoal flex items-center gap-1.5">
                        <span>{p.title}</span>
                        {activeCheck === p.id && <span className="w-1.5 h-1.5 bg-brand-moss rounded-full inline-block animate-pulse" />}
                      </h4>
                      <p className="text-xs text-brand-slate mt-1 block">{p.desc}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 text-left">
            <div className="bg-brand-eggshell border border-brand-gold/30 p-6 sm:p-8 rounded-xl shadow-md relative kraft-shadow overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-brand-moss/5 rounded-bl-full pointer-events-none" />

              <div className="text-center mb-6 border-b pb-4 border-brand-gold/20">
                <ShieldCheck className="w-12 h-12 text-[#4F5D2F] mx-auto mb-2" />
                <h3 className="font-mono text-sm tracking-widest uppercase font-bold text-brand-charcoal">
                  Data Protection Summary
                </h3>
                <span className="text-[9px] font-mono text-[#4F5D2F] font-bold uppercase tracking-wider mt-1 bg-brand-moss/10 px-2.5 py-0.5 rounded-full inline-block">
                  Android &amp; Web App (PWA)
                </span>
              </div>

              <div className="bg-brand-cream border border-brand-gold/25 p-4 rounded-lg text-xs space-y-4">
                <div className="flex justify-between items-center border-b pb-2 text-[10px] text-zinc-400 font-mono">
                  <span>CONTROL</span>
                  <span className="text-brand-gold font-bold">STATUS</span>
                </div>

                <div className="space-y-3 font-mono text-[11px]">
                  <div className="flex justify-between items-center text-zinc-700">
                    <span>Authentication:</span>
                    <span className="font-bold text-[#4F5D2F]">Google Sign-In</span>
                  </div>

                  <div className="flex justify-between items-center text-zinc-700">
                    <span>Cloud Transport:</span>
                    <span className="font-bold text-brand-gold">HTTPS / TLS Sync</span>
                  </div>

                  <div className="flex justify-between items-center text-zinc-700">
                    <span>Advertising:</span>
                    <span className="font-bold text-[#4F5D2F]">Google AdSense / AdMob</span>
                  </div>

                  <div className="flex justify-between items-center text-zinc-700">
                    <span>Data Portability:</span>
                    <span className="font-bold text-zinc-800">JSON Export / Import</span>
                  </div>

                  <div className="flex justify-between items-center text-zinc-700">
                    <span>Device Lock:</span>
                    <span className="font-bold text-zinc-800">Local 4&ndash;6 Digit PIN</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-dashed border-zinc-200">
                  <span className="text-[9px] text-zinc-400 font-bold block uppercase mb-1 font-mono">
                    Spotlight Detail:
                  </span>
                  <p className="text-[11px] text-[#4F5D2F] leading-tight font-serif italic">
                    &ldquo;{selectedPolicy.fact}&rdquo;
                  </p>
                </div>
              </div>

              <div className="mt-5 text-[10px] text-brand-slate text-center leading-relaxed">
                Updated December 25, 2026 to cover Google AdSense (Web) &amp; AdMob (Android) disclosures, Partner Chat, Helper permissions, B2B ledgers, and JSON backups.
              </div>

              <div className="mt-6 flex flex-col gap-2">
                <a
                  href="/privacy.html"
                  className="w-full py-3 bg-[#8B6B3F] hover:bg-brand-charcoal text-[#FCFAF2] rounded font-sans text-xs tracking-wider uppercase font-extrabold flex items-center justify-center gap-2 transition-all duration-300 cursor-pointer shadow hover:shadow-md border-0 no-underline"
                >
                  <Eye className="w-4 h-4 text-brand-cream" />
                  <span>Read Full Privacy Policy</span>
                </a>
                <div className="flex items-center justify-center gap-4 pt-1 text-[11px] font-mono">
                  {onOpenFullPolicy && (
                    <button
                      type="button"
                      onClick={onOpenFullPolicy}
                      className="text-[#8B6B3F] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      Quick View
                    </button>
                  )}
                  <a href="/delete-account.html" className="text-red-700 hover:underline">
                    Data Deletion Guide
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
