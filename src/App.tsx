import { useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Header from "./components/Header";
import FeaturesList from "./components/FeaturesList";
import AboutUs from "./components/AboutUs";
import PrivacyPolicy from "./components/PrivacyPolicy";
import ContactUs from "./components/ContactUs";
import Footer from "./components/Footer";
import InteractiveDevice from "./components/InteractiveDevice";
import PrivacyPage from "./components/PrivacyPage";
import DeleteAccountPage from "./components/DeleteAccountPage";
import TailorWebApp from "./app/TailorWebApp";
import { Scissors, ShieldCheck, Download, Smartphone, Star, X, Check } from "lucide-react";

function SupportWebsite() {
  const [view, setView] = useState<"landing" | "privacy" | "delete-account">("landing");
  const [activeSection, setActiveSection] = useState("home");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.tailorshopmanager.tsm";

  const handleApkDownload = () => {
    window.open(PLAY_STORE_URL, "_blank", "noopener,noreferrer");
  };

  const handleNavigate = (sectionId: string) => {
    setView("landing");
    setActiveSection(sectionId);
    setTimeout(() => {
      const element = document.getElementById(sectionId);
      if (element) {
        element.scrollIntoView({ behavior: "smooth" });
      }
    }, 100);
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [view]);

  if (view === "privacy") {
    return (
      <div className="animate-fadeIn">
        <PrivacyPage onBack={() => setView("landing")} />
      </div>
    );
  }

  if (view === "delete-account") {
    return (
      <div className="animate-fadeIn">
        <DeleteAccountPage onBack={() => setView("landing")} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-cream text-brand-charcoal font-sans antialiased selection:bg-brand-gold selection:text-white relative">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-[999] px-5 py-3 bg-brand-charcoal text-brand-cream text-xs font-mono font-bold rounded-lg shadow-xl flex items-center gap-3 border border-brand-gold/30 animate-fadeIn">
          <Check className="w-4 h-4 text-brand-gold shrink-0" />
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-zinc-500 hover:text-brand-cream transition ml-2">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <Header
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onInstallClick={handleApkDownload}
      />

      <section id="home" className="pt-32 pb-24 bg-brand-cream border-b border-brand-gold/20 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row gap-12 lg:gap-16 items-center justify-between">
            <div className="flex-1 max-w-2xl text-left">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand-gold/10 border border-brand-gold/30 rounded-full text-[10px] font-mono font-bold text-brand-gold uppercase tracking-wider mb-6">
                <Scissors className="w-3.5 h-3.5" />
                <span>Android App &amp; Live Web App (PWA)</span>
              </div>

              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-brand-charcoal leading-none mb-6">
                The Sartorial <span className="text-brand-gold italic">Operating System</span> for Master Tailors.
              </h1>

              <p className="text-sm sm:text-base text-brand-slate leading-relaxed font-sans mb-8">
                Manage customers, English &amp; Urdu/RTL sizing templates, orders, fabric inventory, staff piecework wages, and clean shareable receipts—with optional Helper permissions, B2B wholesale ledgers, Partner Chat, JSON backups, and live Google Sign-In cloud sync across Android and the Web App.
              </p>

              <div className="flex flex-wrap gap-4 items-center mb-8">
                <a
                  href={PLAY_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3.5 bg-brand-charcoal hover:bg-brand-gold text-brand-cream border border-brand-gold rounded font-sans text-xs tracking-wider uppercase font-extrabold flex items-center justify-center gap-2 transition-all duration-300 shadow-md cursor-pointer no-underline"
                >
                  <Download className="w-4 h-4 text-brand-gold" />
                  <span>Get App on Google Play</span>
                </a>
                <a
                  href="/app"
                  className="px-6 py-3.5 bg-brand-gold hover:bg-brand-charcoal text-brand-cream border border-brand-gold rounded font-sans text-xs tracking-wider uppercase font-extrabold flex items-center justify-center gap-2 transition-all duration-300 shadow-md cursor-pointer no-underline"
                >
                  <Scissors className="w-4 h-4" />
                  <span>Launch Web App</span>
                </a>
              </div>

              <div className="border-t border-brand-gold/20 pt-6 flex flex-wrap gap-x-8 gap-y-3 text-[11px] font-mono text-zinc-500">
                <div className="flex items-center gap-1.5">
                  <div className="flex text-brand-gold">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <Star className="w-3.5 h-3.5 fill-current" />
                  </div>
                  <span>Live Sync on Android &amp; Web App</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand-moss" />
                  <span>Google Sign-In &bull; No Ad Trackers</span>
                </div>
              </div>
            </div>

            <div className="w-full lg:w-auto flex flex-col items-center">
              <span className="text-[10px] font-mono uppercase tracking-widest text-brand-gold font-bold mb-4 flex items-center gap-1.5 bg-brand-gold/10 px-3 py-1 rounded-full">
                <Smartphone className="w-3.5 h-3.5" />
                <span>Live Interactive Simulator</span>
              </span>
              <InteractiveDevice />
            </div>
          </div>
        </div>
      </section>

      <FeaturesList />
      <AboutUs />
      <PrivacyPolicy onOpenFullPolicy={() => setView("privacy")} />
      <ContactUs />
      <Footer onNavigate={handleNavigate} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/app/*" element={<TailorWebApp />} />
        <Route path="/" element={<SupportWebsite />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
