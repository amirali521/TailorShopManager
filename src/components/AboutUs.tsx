import { Compass, Landmark, Award } from "lucide-react";

export default function AboutUs() {
  const values = [
    {
      icon: <Award className="w-5 h-5 text-brand-gold" />,
      title: "Artisanal Precision",
      desc: "Supports traditional English and Urdu/RTL tailoring terms, custom templates, and crisp receipts built for bespoke craftsmanship."
    },
    {
      icon: <Compass className="w-5 h-5 text-brand-gold" />,
      title: "Built for Real Workshops",
      desc: "From customer sizing and order status tracking to piecework wages, fabric stock, Helpers, and wholesale B2B billing."
    },
    {
      icon: <Landmark className="w-5 h-5 text-brand-gold" />,
      title: "Android & Web Sync",
      desc: "Use TailorShopManager on your Android phone or launch the installable Web App/PWA on any browser with Google Sign-In live sync."
    }
  ];

  return (
    <section id="about" className="py-24 bg-brand-eggshell border-b border-brand-gold/20 scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 text-left bg-brand-cream border border-brand-gold/30 p-8 rounded-xl shadow-xs relative kraft-shadow overflow-hidden">
            <span className="absolute -bottom-6 -right-6 text-brand-gold/10 pointer-events-none scale-150">
              <Compass className="w-40 h-40" />
            </span>

            <span className="text-xs font-mono text-brand-gold font-bold tracking-widest block mb-4 uppercase">
              ❖ DESIGN PHILOSOPHY
            </span>

            <p className="font-serif italic text-2xl text-brand-charcoal mb-6 leading-relaxed relative z-10">
              &ldquo;Your bespoke materials are premium; your measurements are exact; your shop workspace should match that same discipline on phone and web.&rdquo;
            </p>

            <div className="border-t border-brand-gold/20 pt-4 flex gap-3 items-center">
              <div className="w-9 h-9 rounded-full bg-brand-gold flex items-center justify-center text-[#FCFAF2] font-serif font-bold text-sm">
                T
              </div>
              <div>
                <span className="font-sans font-bold text-xs tracking-wider uppercase text-brand-charcoal block">TailorShopManager</span>
                <span className="font-mono text-[9px] text-zinc-500 block">Android App &amp; Web App (PWA)</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 text-left">
            <span className="text-xs uppercase font-mono text-brand-gold font-bold tracking-widest block mb-2">
              ❖ PRESERVING TRADITION
            </span>

            <h2 className="font-serif text-3xl sm:text-4xl text-brand-charcoal font-bold tracking-tight mb-6">
              For Modern Tailors Preserving Traditional Excellence
            </h2>

            <div className="space-y-4 text-sm text-brand-slate leading-relaxed mb-8">
              <p>
                TailorShopManager replaces fragile paper ledgers with a unified workspace designed specifically for tailoring shops. Keep customer measurements organized, track orders and payments, calculate piecework wages, monitor fabric stock profit and loss, and share clean slips directly over WhatsApp or print.
              </p>
              <p>
                When your shop grows, invite Helpers with exact Wage and B2B permissions, link wholesale B2B partner shops for shared material ledgers, and collaborate over Partner Chat with one-tap customer sizing card sharing—all backed by Google Sign-In cloud sync and unified JSON backups.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {values.map((v, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    {v.icon}
                    <h4 className="font-serif font-bold text-sm text-brand-charcoal">{v.title}</h4>
                  </div>
                  <p className="text-[11px] text-brand-slate tracking-wide leading-relaxed">
                    {v.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
