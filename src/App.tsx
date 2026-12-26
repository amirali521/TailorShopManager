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
import TailorGuides from "./components/TailorGuides";
import { AdSenseBanner } from "./app/components/AdSenseBanner";
import TailorWebApp from "./app/TailorWebApp";
import { Scissors, ShieldCheck, Download, Star, X, Check } from "lucide-react";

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

      <section id="home" className="pt-28 lg:pt-32 pb-16 lg:pb-20 bg-brand-cream border-b border-brand-gold/20 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <InteractiveDevice>
            <div className="w-full max-w-2xl text-left flex flex-col justify-center gap-5 sm:gap-6">
              <div className="inline-flex self-start items-center gap-1.5 px-3 py-1 bg-brand-gold/10 border border-brand-gold/30 rounded-full text-[11px] font-mono font-bold text-brand-gold uppercase tracking-wider">
                <Scissors className="w-3.5 h-3.5" />
                <span>Android App &amp; Web App</span>
              </div>

              <h1 className="font-serif text-4xl sm:text-5xl md:text-[2.75rem] lg:text-[3.5rem] font-extrabold tracking-tight text-brand-charcoal leading-[1.08]">
                Everything Your <span className="text-brand-gold italic">Tailoring Shop</span> Needs in One App.
              </h1>

              <p className="text-sm sm:text-base lg:text-[17px] text-brand-slate leading-relaxed font-sans">
                Save customer measurements in English or Urdu, track orders and pending dues, manage fabric stock, calculate staff wages, and print clean receipts. Use it on your Android phone or computer browser — everything stays synced automatically with Google Sign-In.
              </p>

              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs sm:text-sm text-brand-charcoal/90 font-medium">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-brand-moss shrink-0" />
                  <span>English &amp; Urdu sizing cards</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-brand-moss shrink-0" />
                  <span>Quarter-letter receipt printing</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-brand-moss shrink-0" />
                  <span>Fabric stock &amp; profit tracking</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-brand-moss shrink-0" />
                  <span>Staff wages &amp; B2B billing</span>
                </li>
              </ul>

              <div className="flex flex-wrap gap-3 sm:gap-4 items-center pt-1">
                <a
                  href={PLAY_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 sm:px-6 py-3.5 bg-brand-charcoal hover:bg-brand-gold text-brand-cream border border-brand-gold rounded font-sans text-xs tracking-wider uppercase font-extrabold flex items-center justify-center gap-2 transition-all duration-300 shadow-md cursor-pointer no-underline"
                >
                  <Download className="w-4 h-4 text-brand-gold" />
                  <span>Get on Google Play</span>
                </a>
                <a
                  href="/app"
                  className="px-5 sm:px-6 py-3.5 bg-brand-gold hover:bg-brand-charcoal text-brand-cream border border-brand-gold rounded font-sans text-xs tracking-wider uppercase font-extrabold flex items-center justify-center gap-2 transition-all duration-300 shadow-md cursor-pointer no-underline"
                >
                  <Scissors className="w-4 h-4" />
                  <span>Open Web App</span>
                </a>
              </div>

              <div className="border-t border-brand-gold/20 pt-5 flex flex-wrap gap-x-8 gap-y-2.5 text-[11px] font-mono text-zinc-500">
                <div className="flex items-center gap-1.5">
                  <div className="flex text-brand-gold">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <Star className="w-3.5 h-3.5 fill-current" />
                  </div>
                  <span>Synced on Android &amp; Computer</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand-moss" />
                  <span>Protected by Google Sign-In</span>
                </div>
              </div>
            </div>
          </InteractiveDevice>
        </div>
      </section>

      <FeaturesList />
      <AdSenseBanner className="py-4 bg-brand-cream border-b border-brand-gold/15" />
      <TailorGuides />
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
