import { useState, useEffect } from "react";
import { Scissors, Menu, X, Download, ShieldCheck } from "lucide-react";

interface HeaderProps {
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  onInstallClick: () => void;
}

export default function Header({ activeSection, onNavigate, onInstallClick }: HeaderProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { label: "Home", id: "home" },
    { label: "Features", id: "features" },
    { label: "Guides & FAQ", id: "guides" },
    { label: "About Us", id: "about" },
    { label: "Privacy Policy", id: "privacy" },
    { label: "Contact Us", id: "contact" },
  ];

  const handleLinkClick = (id: string) => {
    setIsMobileMenuOpen(false);
    onNavigate(id);
  };

  return (
    <header
      id="main-header"
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 border-b ${
        isScrolled
          ? "bg-brand-cream/95 backdrop-blur-md py-3 shadow-md border-brand-gold/20"
          : "bg-transparent py-5 border-transparent"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-12">
          {/* Brand Logo Identity */}
          <div
            id="brand-logo"
            className="flex items-center gap-2 cursor-pointer group"
            onClick={() => handleLinkClick("home")}
          >
            <div className="w-9 h-9 rounded-full bg-brand-charcoal flex items-center justify-center text-brand-cream border border-brand-gold group-hover:bg-brand-gold transition-colors duration-300">
              <Scissors className="w-5 h-5" />
            </div>
            <div>
              <span className="font-serif text-xl font-bold tracking-wide text-brand-charcoal uppercase block">
                TailorShopManager
              </span>
              <span className="text-[9px] tracking-widest text-brand-gold font-mono uppercase block -mt-1">
                Bespoke Tailoring OS
              </span>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav id="desktop-nav" className="hidden lg:flex items-center gap-5 xl:gap-7">
            {navLinks.map((link) => (
              <button
                key={link.id}
                id={`nav-link-${link.id}`}
                onClick={() => handleLinkClick(link.id)}
                className={`text-sm font-sans tracking-wide transition-colors relative py-1 cursor-pointer font-medium whitespace-nowrap ${
                  activeSection === link.id
                    ? "text-brand-gold"
                    : "text-brand-slate hover:text-brand-charcoal"
                }`}
              >
                {link.label}
                {activeSection === link.id && (
                  <span className="absolute bottom-0 left-0 w-full h-[2px] bg-brand-gold rounded-full" />
                )}
              </button>
            ))}
          </nav>

          {/* Action Buttons */}
          <div className="hidden lg:flex items-center gap-2.5">
            <a
              href="/app"
              className="px-4 py-2.5 bg-transparent hover:bg-brand-charcoal text-brand-charcoal hover:text-brand-cream border border-brand-gold rounded font-sans text-[11px] tracking-wider uppercase font-extrabold flex items-center justify-center gap-1.5 transition-all duration-300 cursor-pointer no-underline"
            >
              <Scissors className="w-3.5 h-3.5 text-brand-gold" />
              <span>Web App</span>
            </a>
            <a
              id="header-download-apk-btn"
              href="https://play.google.com/store/apps/details?id=com.tailorshopmanager.tsm"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 bg-[#8B6B3F] hover:bg-[#1B1A18] text-[#FCFAF2] rounded font-sans text-[11px] tracking-wider uppercase font-extrabold flex items-center justify-center gap-1.5 transition-all duration-300 shadow-sm cursor-pointer no-underline"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Get on Google Play</span>
            </a>
          </div>

          {/* Mobile Menu Button */}
          <div className="flex lg:hidden items-center gap-2">
            <button
              id="mobile-menu-toggle"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 text-brand-slate hover:text-brand-charcoal focus:outline-none transition-all flex items-center justify-center"
            >
              {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {isMobileMenuOpen && (
        <div id="mobile-menu-drawer" className="lg:hidden bg-brand-cream border-b border-brand-gold/20 shadow-lg px-4 py-6 space-y-4">
          <div className="flex flex-col gap-3">
            {navLinks.map((link) => (
              <button
                key={link.id}
                id={`mobile-nav-link-${link.id}`}
                onClick={() => handleLinkClick(link.id)}
                className={`text-left px-3 py-2 rounded text-base font-medium font-sans tracking-wide ${
                  activeSection === link.id
                    ? "bg-brand-gold/10 text-brand-gold border-l-4 border-brand-gold"
                    : "text-brand-slate hover:bg-brand-eggshell"
                }`}
              >
                {link.label}
              </button>
            ))}
          </div>
          <div className="pt-4 border-t border-brand-gold/20 flex flex-col gap-2.5 items-center">
            <a
              href="/app"
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-full py-3 bg-transparent border border-brand-gold text-brand-charcoal hover:bg-brand-charcoal hover:text-brand-cream rounded font-sans text-xs tracking-wider uppercase font-extrabold flex items-center justify-center gap-2 transition-all duration-300 cursor-pointer no-underline"
            >
              <Scissors className="w-4 h-4 text-brand-gold" />
              <span>Launch Web App</span>
            </a>
            <a
              id="mobile-menu-download-apk"
              href="https://play.google.com/store/apps/details?id=com.tailorshopmanager.tsm"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-full py-3 bg-[#8B6B3F] hover:bg-[#1B1A18] text-[#FCFAF2] rounded font-sans text-xs tracking-wider uppercase font-extrabold flex items-center justify-center gap-2 transition-all duration-300 shadow-sm cursor-pointer no-underline"
            >
              <Download className="w-4 h-4" />
              <span>Get on Google Play</span>
            </a>
            <span className="text-[10px] font-mono uppercase tracking-widest text-brand-gold font-bold">
              ❖ TailorShopManager OS
            </span>
          </div>
        </div>
      )}
    </header>
  );
}
