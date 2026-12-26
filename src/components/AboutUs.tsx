import { Compass, Landmark, Award } from "lucide-react";

export default function AboutUs() {
  const values = [
    {
      icon: <Award className="w-5 h-5 text-brand-gold" />,
      title: "Clear Sizing Records",
      desc: "Save measurements in English or Urdu using your own templates, and print neat receipts customers can actually read."
    },
    {
      icon: <Compass className="w-5 h-5 text-brand-gold" />,
      title: "Made for Real Shops",
      desc: "Handle orders, pending dues, fabric stock, staff wages, Helpers, and wholesale B2B bills in one place."
    },
    {
      icon: <Landmark className="w-5 h-5 text-brand-gold" />,
      title: "Phone & Computer Sync",
      desc: "Use it on your Android phone at the shop or open it on your computer browser — everything stays synced with Google Sign-In."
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
              ❖ OUR GOAL
            </span>

            <p className="font-serif italic text-2xl text-brand-charcoal mb-6 leading-relaxed relative z-10">
              &ldquo;No more lost notebooks or faded slips — keep every customer&apos;s size, order, and balance easy to find on your phone and computer.&rdquo;
            </p>

            <div className="border-t border-brand-gold/20 pt-4 flex gap-3 items-center">
              <div className="w-9 h-9 rounded-full bg-brand-gold flex items-center justify-center text-[#FCFAF2] font-serif font-bold text-sm">
                T
              </div>
              <div>
                <span className="font-sans font-bold text-xs tracking-wider uppercase text-brand-charcoal block">TailorShopManager</span>
                <span className="font-mono text-[9px] text-zinc-500 block">Android App &amp; Web App</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 text-left">
            <span className="text-xs uppercase font-mono text-brand-gold font-bold tracking-widest block mb-2">
              ❖ WHY WE BUILT IT
            </span>

            <h2 className="font-serif text-3xl sm:text-4xl text-brand-charcoal font-bold tracking-tight mb-6">
              Simple Record Keeping for Busy Tailoring Shops
            </h2>

            <div className="space-y-4 text-sm text-brand-slate leading-relaxed mb-8">
              <p>
                TailorShopManager replaces paper registers with a simple app made specifically for tailors. Save customer sizes, track orders and payments, calculate worker piecework wages, monitor fabric stock profit and loss, and print or share clean slips on WhatsApp.
              </p>
              <p>
                As your shop grows, you can invite Helpers with custom Wage and B2B permissions, keep separate wholesale accounts with supplier or buyer shops, and share customer size cards in Partner Chat — all backed up safely with Google Sign-In and one-click JSON export.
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
