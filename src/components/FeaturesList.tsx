import { useState } from "react";
import {
  Ruler,
  Ticket,
  Users,
  Layers,
  Handshake,
  MessageSquare,
  Sparkles,
  FileJson,
  Shield,
} from "lucide-react";
import { SIZING_TEMPLATES } from "../types";

export default function FeaturesList() {
  const [selectedExplorerTemplate, setSelectedExplorerTemplate] = useState<string>("dress_shirt");

  const coreFeatures = [
    {
      id: "sizing",
      icon: <Ruler className="w-6 h-6" />,
      title: "Custom Sizing & Urdu/RTL Templates",
      badge: "Templates",
      description:
        "Save multiple measurement profiles per customer using prebuilt or fully custom templates with dropdown, checkbox, text, numeric, and global notes fields.",
      bullets: [
        "Full English and Urdu / RTL field label support",
        "Add unlimited custom sizing templates & fields",
        "Multiple saved profiles per customer",
        "Fast search across customers & phone numbers",
      ],
    },
    {
      id: "tickets",
      icon: <Ticket className="w-6 h-6" />,
      title: "Orders, Ledgers & Clean Receipts",
      badge: "Receipts",
      description:
        "Track orders from Pending to Delivered or Returned, manage advances and customer due balances, and share crisp receipts without clutter.",
      bullets: [
        "Customer orders, payments & balance ledgers",
        "Copy, Share, Print & one-tap WhatsApp delivery",
        "Receipts for measurements, orders, wages & B2B bills",
        "Optional shop branding header on every slip",
      ],
    },
    {
      id: "inventory",
      icon: <Layers className="w-6 h-6" />,
      title: "Fabric Inventory & Profit Tracking",
      badge: "Stock",
      description:
        "Monitor fabric rolls and material quantities with buy and sell rates, low-stock visibility, and a dedicated B2B Stock Profit & Loss overview inside Inventory.",
      bullets: [
        "Track fabric stock quantities & unit rates",
        "Quick stock updates with synced history",
        "B2B Stock Profit & Loss summary in Inventory",
        "Safe soft-delete recovery structure",
      ],
    },
    {
      id: "staff",
      icon: <Users className="w-6 h-6" />,
      title: "Staff Station & Piecework Wages",
      badge: "Wages",
      description:
        "Register tailors and helpers, record piece-rate work entries in seconds, track unpaid balances, and generate payout slips for clear record keeping.",
      bullets: [
        "Worker directory & piecework rate logging",
        "Real-time earned, paid & due balance calculations",
        "Shareable wage payout & work receipts",
        "Period-filtered summaries for quick review",
      ],
    },
    {
      id: "collab",
      icon: <Handshake className="w-6 h-6" />,
      title: "Helpers & Optional B2B Material Ledger",
      badge: "Team & B2B",
      description:
        "Invite trusted Helpers with granular Wage and B2B permissions, or toggle the B2B Material Ledger to manage wholesale billing with linked partner shops.",
      bullets: [
        "Separate Helper rights: None, Add Only, Add & Edit",
        "Switch or revoke Helper links anytime cleanly",
        "Linked supplier/buyer catalog, invoices & payments",
        "Strict separation between Helpers and B2B partners",
      ],
    },
    {
      id: "chat",
      icon: <MessageSquare className="w-6 h-6" />,
      title: "Partner Chat, Card Sharing & Backups",
      badge: "Sync & Chat",
      description:
        "Message registered tailoring partners, send customer sizing cards that save only when accepted, block or report safely, and export unified JSON backups anytime.",
      bullets: [
        "Built-in directory, 1-to-1 chat & live alerts",
        "Accept/decline shared customer sizing cards",
        "Block & Report moderation controls included",
        "Full JSON export/import + local 4–6 digit PIN lock",
      ],
    },
  ];

  const activeExplorer = SIZING_TEMPLATES.find((t) => t.id === selectedExplorerTemplate) || SIZING_TEMPLATES[0];

  return (
    <section id="features" className="py-20 bg-brand-eggshell border-b border-brand-gold/20 scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <span className="text-xs uppercase font-mono text-brand-gold font-bold tracking-widest block mb-2">
            ❖ ATELIER APPARATUS
          </span>
          <h2 className="font-serif text-4xl sm:text-5xl text-brand-charcoal font-bold tracking-tight mb-4">
            Complete App Features
          </h2>
          <p className="text-base text-brand-slate">
            Everything built into the TailorShopManager Android app and live Web App/PWA—synced under your Google account so your shop stays organized on every screen.
          </p>
          <div className="w-24 h-0.5 bg-brand-gold mx-auto mt-6" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
          {coreFeatures.map((feat) => (
            <div
              key={feat.id}
              className="bg-brand-cream border border-brand-gold/30 p-7 rounded-xl shadow-xs hover:shadow-md transition-all duration-300 relative group flex flex-col justify-between kraft-shadow"
            >
              <div>
                <span className="absolute top-4 right-4 bg-brand-gold/10 text-brand-gold text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full uppercase">
                  {feat.badge}
                </span>

                <div className="w-12 h-12 rounded bg-brand-charcoal text-brand-cream flex items-center justify-center mb-5 group-hover:bg-brand-gold transition-colors duration-300 border border-brand-gold">
                  {feat.icon}
                </div>

                <h3 className="font-serif text-xl font-bold text-brand-charcoal mb-2.5">
                  {feat.title}
                </h3>

                <p className="text-sm text-brand-slate mb-5 leading-relaxed">
                  {feat.description}
                </p>
              </div>

              <ul className="space-y-2 border-t border-brand-gold/15 pt-4 text-xs text-brand-slate text-left">
                {feat.bullets.map((bullet, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-brand-moss mt-0.5 select-none text-[10px]">✔</span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-16">
          <div className="bg-brand-cream border border-brand-gold/25 rounded-xl p-5 flex items-center gap-4 text-left">
            <div className="w-10 h-10 rounded-lg bg-brand-gold/10 text-brand-gold flex items-center justify-center shrink-0">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-serif font-bold text-sm text-brand-charcoal">Unified JSON Backup &amp; Restore</h4>
              <p className="text-xs text-brand-slate">
                Export or restore your shop profile, customers, templates, measurements, inventory, ledgers, orders, payments, and staff records in one file.
              </p>
            </div>
          </div>
          <div className="bg-brand-cream border border-brand-gold/25 rounded-xl p-5 flex items-center gap-4 text-left">
            <div className="w-10 h-10 rounded-lg bg-brand-moss/10 text-brand-moss flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-serif font-bold text-sm text-brand-charcoal">PIN Lock, Light/Dark Modes &amp; PWA Install</h4>
              <p className="text-xs text-brand-slate">
                Protect each device with an optional 4–6 digit local PIN, switch between light and dark themes, and install the Web App to your home screen.
              </p>
            </div>
          </div>
        </div>

        {/* BLUEPRINT TEMPLATE EXPLORER */}
        <div id="sizing-explorer-widget" className="bg-brand-cream border border-brand-gold/30 rounded-xl overflow-hidden kraft-shadow p-6 sm:p-10 scroll-mt-20">
          <div className="flex flex-col lg:flex-row gap-8">
            <div className="lg:w-2/5 text-left flex flex-col justify-between">
              <div>
                <span className="text-[10px] uppercase font-mono text-brand-moss font-bold tracking-widest inline-flex items-center gap-1 bg-brand-moss/10 px-2.5 py-0.5 rounded-full mb-3">
                  <Sparkles className="w-3 h-3" />
                  Sizing Blueprints Explorer
                </span>

                <h3 className="font-serif text-2xl sm:text-3xl text-brand-charcoal font-bold tracking-tight mb-3">
                  Traditional Sizing Specifications
                </h3>

                <p className="text-sm text-brand-slate mb-6">
                  Traditional bespoke fashion requires distinct tracking profiles. Explore sample configurations compatible with the Android and Web App template builder.
                </p>
              </div>

              <div className="space-y-1.5 bg-brand-eggshell/50 p-2 rounded-lg border border-brand-gold/15">
                {SIZING_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => setSelectedExplorerTemplate(tpl.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded text-xs font-bold transition-all text-left cursor-pointer ${
                      selectedExplorerTemplate === tpl.id
                        ? "bg-brand-gold text-[#FCFAF2] shadow-xs"
                        : "text-brand-slate hover:bg-brand-eggshell"
                    }`}
                  >
                    <span>{tpl.name}</span>
                    {tpl.urduName && (
                      <span className="font-serif font-normal opacity-85 text-[10px]">
                        {tpl.urduName}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:w-3/5 text-left flex flex-col bg-[#FCFAF2] p-6 rounded-xl border border-brand-gold/20">
              <div className="flex flex-col sm:flex-row justify-between items-start gap-2 mb-4 border-b border-dashed border-brand-gold/30 pb-3">
                <div>
                  <h4 className="font-serif text-lg font-bold text-brand-charcoal">
                    {activeExplorer.name} {activeExplorer.urduName ? `(${activeExplorer.urduName})` : ""}
                  </h4>
                  <p className="text-xs text-brand-slate mt-0.5">{activeExplorer.description}</p>
                </div>
                <span className="text-[10px] bg-[#4F5D2F]/10 text-[#4F5D2F] font-mono px-2.5 py-1 rounded font-bold shrink-0">
                  {activeExplorer.fields.length} Sizing Attributes
                </span>
              </div>

              <p className="text-[10px] uppercase font-mono text-brand-gold font-bold mb-3">
                SAMPLE COORDINATES SUPPORTED IN ANDROID &amp; WEB APP:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
                {activeExplorer.fields.map((field, idx) => (
                  <div
                    key={idx}
                    className="bg-brand-cream border border-brand-gold/10 p-3 rounded flex items-center justify-between text-xs hover:border-brand-gold/20 transition-all"
                  >
                    <span className="font-sans font-medium text-brand-slate">{field.label}</span>
                    <span className="font-mono text-zinc-400 text-[10px] flex items-center gap-1 bg-zinc-100 px-2 py-0.5 rounded">
                      <span>Sample:</span>
                      <strong className="text-brand-charcoal">{field.value}″</strong>
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-auto border border-dashed border-[#4F5D2F]/30 bg-[#4F5D2F]/5 p-3 rounded text-[11px] text-brand-slate flex gap-2">
                <span className="text-brand-moss font-bold shrink-0">Tip:</span>
                <span>
                  Both the Android app and Web App/PWA support custom dropdowns, checkboxes (Yes/No), text notes, and numeric inputs in English or Urdu/RTL—and let you share saved sizing cards over Partner Chat.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
