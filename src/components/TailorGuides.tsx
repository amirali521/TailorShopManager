import { useState } from "react";
import { BookOpen, ChevronDown, HelpCircle, CheckCircle2, Smartphone, Globe, Printer, ShieldCheck } from "lucide-react";

const GUIDE_ROWS = [
  {
    garment: "Shalwar Kameez",
    urdu: "شلوار قمیص",
    keyMeasurements: "Length (لمبائی), Chest (چھاتی), Shoulder (تیرا), Sleeve (آستین), Collar (کالر), Waist (کمر), Shalwar Length, Bottom (پائنچہ)",
    tip: "Record collar preference (Ban / Collar / Round) and cuff/pocket style as dropdown or checkbox demands for faster cutting.",
  },
  {
    garment: "Dress Shirt",
    urdu: "شرٹ",
    keyMeasurements: "Neck, Shoulder, Chest, Waist, Hip, Shirt Length, Sleeve Length, Bicep, Wrist/Cuff",
    tip: "Add 0.5–1 in ease at chest depending on slim vs. regular fit, and note tuck-in or straight hem in Style Demands.",
  },
  {
    garment: "Waistcoat",
    urdu: "واسکٹ",
    keyMeasurements: "Front Length, Back Length, Chest, Waist, Shoulder, Armhole, Neck Depth",
    tip: "Measure over the exact shirt or kameez the client will wear underneath to keep armhole and front buttons crisp.",
  },
  {
    garment: "Trouser / Pant",
    urdu: "پینٹ / ٹراؤزر",
    keyMeasurements: "Waist, Hip, Outseam Length, Inseam, Thigh, Knee, Bottom Opening, Front/Back Rise",
    tip: "Keep belt-loop, pleat, and turn-up cuff notes separated in Style Demands so cutters see them at a glance.",
  },
];

const WORKFLOW_STEPS = [
  {
    icon: <Smartphone className="w-5 h-5" />,
    title: "1. Set Up Templates Once",
    desc: "Use prebuilt English and Urdu/RTL templates or build your own garment cards with numeric, dropdown, text, and checkbox fields.",
  },
  {
    icon: <Globe className="w-5 h-5" />,
    title: "2. Sync Android & Web App",
    desc: "Sign in with Google on the Android app and Web App/PWA so customer sizing cards, orders, inventory, and wages stay synced live.",
  },
  {
    icon: <Printer className="w-5 h-5" />,
    title: "3. Track Orders & Print Slips",
    desc: "Log stitching and fabric bills, record partial or full payments, and print clean quarter-letter receipts or share images on WhatsApp.",
  },
  {
    icon: <ShieldCheck className="w-5 h-5" />,
    title: "4. Scale with Helpers & B2B",
    desc: "Invite trusted Helpers with scoped Wage or B2B permissions, track stock profit/loss, and back up your entire shop in one JSON file.",
  },
];

const FAQ_ITEMS = [
  {
    q: "Does TailorShopManager work on both Android and desktop computers?",
    a: "Yes. Install the native Android app from Google Play for mobile shop use, and launch or install the Web App (PWA) directly on your laptop or desktop browser. Both connect to the same Google Sign-In cloud account for real-time syncing.",
  },
  {
    q: "Can I create Urdu and English measurement templates?",
    a: "Yes. Every template name, measurement field, style demand, and customer note supports both English and Urdu (RTL) text so cutters and staff can read sizing slips in the language they prefer.",
  },
  {
    q: "What receipt sizes and sharing options are supported?",
    a: "TailorShopManager generates clean branded receipt images for sizing tickets, order bills, payment slips, staff wage statements, and B2B material invoices. You can copy text, download or share images via WhatsApp, or print directly in compact quarter-letter format.",
  },
  {
    q: "How do fabric inventory profit and loss records work?",
    a: "Add your materials with purchase and selling prices. Whenever you sell fabric on a customer bill or B2B wholesale order, the app automatically updates stock counts and tracks total stock value, sales revenue, and profit or loss inside the Inventory Record tab.",
  },
  {
    q: "Are Helper accounts kept separate from B2B partners?",
    a: "Yes. Helpers are invited team members with explicit permissions (None, Add Only, or Add & Edit) for Wages and B2B access, while they cannot delete records or view private owner debt summaries. B2B partners are linked supplier or buyer shops with their own separate wholesale ledger.",
  },
  {
    q: "Is TailorShopManager free to use, and how are ads handled?",
    a: "Core tailoring features are available for free on Android and the Web App. Free versions may display standard Google AdMob ads (Android) or Google AdSense display banners (Web) when available. Your private customer measurements, phone numbers, and ledger records are never sold or shared with advertisers.",
  },
];

export default function TailorGuides() {
  const [openFaq, setOpenFaq] = useState<number>(0);

  return (
    <section id="guides" className="py-20 bg-brand-cream border-b border-brand-gold/20 scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* How It Works */}
        <div>
          <div className="text-center max-w-3xl mx-auto mb-12">
            <span className="text-xs uppercase font-mono text-brand-gold font-bold tracking-widest block mb-2">
              ❖ HOW IT WORKS
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl text-brand-charcoal font-bold tracking-tight mb-3">
              Run Your Tailoring Shop in Four Simple Steps
            </h2>
            <p className="text-sm sm:text-base text-brand-slate">
              Whether you work at the cutting table on Android or manage bills and prints from a shop laptop, your records stay unified.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {WORKFLOW_STEPS.map((step, i) => (
              <div
                key={i}
                className="bg-brand-eggshell border border-brand-gold/25 rounded-xl p-6 text-left kraft-shadow flex flex-col gap-3"
              >
                <div className="w-10 h-10 rounded-lg bg-brand-charcoal text-brand-gold flex items-center justify-center border border-brand-gold/40">
                  {step.icon}
                </div>
                <h3 className="font-serif text-lg font-bold text-brand-charcoal">{step.title}</h3>
                <p className="text-xs text-brand-slate leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Standard Tailoring Measurement Guide */}
        <div className="bg-brand-eggshell border border-brand-gold/30 rounded-xl p-6 sm:p-10 kraft-shadow">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div className="text-left max-w-2xl">
              <span className="text-[10px] uppercase font-mono text-brand-moss font-bold tracking-widest inline-flex items-center gap-1.5 bg-brand-moss/10 px-2.5 py-0.5 rounded-full mb-2">
                <BookOpen className="w-3 h-3" />
                Practical Shop Reference
              </span>
              <h3 className="font-serif text-2xl sm:text-3xl text-brand-charcoal font-bold tracking-tight">
                Bilingual Measurement Guide (English &amp; Urdu)
              </h3>
              <p className="text-sm text-brand-slate mt-1.5 leading-relaxed">
                A quick reference for standard garment attributes and fitting notes you can store inside TailorShopManager sizing cards to minimize alterations and speed up order turnaround.
              </p>
            </div>
            <a
              href="/app"
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded bg-brand-gold hover:bg-brand-charcoal text-brand-cream text-xs font-mono font-bold uppercase tracking-wider transition no-underline"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Open Template Builder</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {GUIDE_ROWS.map((row) => (
              <div
                key={row.garment}
                className="bg-brand-cream border border-brand-gold/20 rounded-xl p-5 text-left space-y-2"
              >
                <div className="flex items-center justify-between gap-2 border-b border-dashed border-brand-gold/25 pb-2">
                  <h4 className="font-serif text-base font-bold text-brand-charcoal">{row.garment}</h4>
                  <span className="text-xs font-serif text-brand-gold font-semibold" dir="rtl">
                    {row.urdu}
                  </span>
                </div>
                <p className="text-xs text-brand-charcoal/90 leading-relaxed">
                  <strong className="font-semibold">Key Fields:</strong> {row.keyMeasurements}
                </p>
                <p className="text-[11px] text-brand-slate leading-relaxed">
                  <strong className="text-brand-moss font-semibold">Cutting Tip:</strong> {row.tip}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ Accordion */}
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <span className="text-[10px] uppercase font-mono text-brand-gold font-bold tracking-widest inline-flex items-center gap-1.5 bg-brand-gold/10 px-2.5 py-0.5 rounded-full mb-2">
              <HelpCircle className="w-3 h-3" />
              Frequently Asked Questions
            </span>
            <h3 className="font-serif text-2xl sm:text-3xl text-brand-charcoal font-bold tracking-tight">
              Common Questions About Android, Web &amp; Sync
            </h3>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="bg-brand-eggshell border border-brand-gold/25 rounded-xl overflow-hidden text-left"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-brand-cream/60 transition"
                  >
                    <span className="font-serif text-sm sm:text-base font-bold text-brand-charcoal">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-brand-gold shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-1 text-xs sm:text-sm text-brand-slate leading-relaxed border-t border-brand-gold/15">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
