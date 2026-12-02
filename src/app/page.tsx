/**
 * Public marketing home page ("Next-Generation Insurance Management") with links to sign up, log in or open Customers.
 */
'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ShieldCheck,
  Shield,
  Star,
  BookOpen,
  Zap,
  Clock,
  Headphones,
  Check,
  ArrowRight,
  LayoutGrid,
  TrendingUp,
  Receipt,
  Users,
  User,
  FileText,
  MapPin,
  Phone,
  Mail,
  Sparkles,
  Calendar,
  Globe,
  LogIn,
  X,
  Instagram,
  Twitter,
  Linkedin,
  Building,
  Building2,
  Lock,
  RotateCcw,
  Tag,
  Percent
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Import images from src/images
import logoImg from '@/images/brand/insuraa-logo.png';
import whiteLogoImg from '@/images/brand/insuraa-logo-white.png';
import heroImg from '@/images/hero_img.png';
import getInTouchImg from '@/images/get_in_touch.png';
import footerBalloonsImg from '@/images/footer_imgs.png';
import { OptionalTag, RequiredMark } from '../components/ui/FieldLabel';

// WhatsApp icon component (matching official WhatsApp branding)
function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

export default function HomePage() {
  const { isAuthenticated, loading } = useAuth();

  // Contact form state
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    message: '',
  });
  const [formSubmitted, setFormSubmitted] = useState(false);

  // Inquiry Modal state
  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);
  const [modalFormData, setModalFormData] = useState({
    fullName: '',
    phone: '',
    message: '',
  });
  const [modalSubmitted, setModalSubmitted] = useState(false);

  // Checkout Modal State
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<'Silver' | 'Gold' | 'Platinum'>('Silver');
  const [policyCount, setPolicyCount] = useState(50);
  const [billingCycle, setBillingCycle] = useState<'Monthly' | 'Quarterly' | 'Yearly'>('Yearly');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [isPhoneVerified, setIsPhoneVerified] = useState(false);
  const [showOtpInput, setShowOtpInput] = useState(false);
  const [otpValue, setOtpValue] = useState('');
  const [isPaid, setIsPaid] = useState(false);

  // Form State matching screenshot
  const [checkoutForm, setCheckoutForm] = useState({
    fullName: 'Vala Bhavik',
    email: 'bhavik@gmail.com',
    companyName: 'Insuraa',
    gstNumber: '',
    phone: '8909928293',
    companyAddress: '',
    pincode: '395006',
    city: 'Surat',
    state: 'Gujarat',
    country: 'India',
  });

  const openCheckoutModal = (plan: 'Silver' | 'Gold' | 'Platinum' | 'Free' = 'Silver') => {
    if (plan === 'Free' || plan === 'Silver') {
      setSelectedPlan('Silver');
      setPolicyCount(50);
    } else if (plan === 'Gold') {
      setSelectedPlan('Gold');
      setPolicyCount(501);
    } else if (plan === 'Platinum') {
      setSelectedPlan('Platinum');
      setPolicyCount(1001);
    }
    setIsCheckoutOpen(true);
  };

  const handleSelectPlan = (plan: 'Silver' | 'Gold' | 'Platinum') => {
    setSelectedPlan(plan);
    if (plan === 'Silver' && (policyCount < 50 || policyCount > 500)) {
      setPolicyCount(50);
    } else if (plan === 'Gold' && (policyCount < 501 || policyCount > 1000)) {
      setPolicyCount(501);
    } else if (plan === 'Platinum' && policyCount < 1001) {
      setPolicyCount(1001);
    }
  };

  const handleDecrement = () => {
    if (selectedPlan === 'Silver') {
      setPolicyCount((prev) => Math.max(50, prev - 10));
    } else if (selectedPlan === 'Gold') {
      setPolicyCount((prev) => Math.max(501, prev - 50));
    } else {
      setPolicyCount((prev) => Math.max(1001, prev - 100));
    }
  };

  const handleIncrement = () => {
    if (selectedPlan === 'Silver') {
      setPolicyCount((prev) => Math.min(500, prev + 10));
    } else if (selectedPlan === 'Gold') {
      setPolicyCount((prev) => Math.min(1000, prev + 50));
    } else {
      setPolicyCount((prev) => prev + 100);
    }
  };

  const getPlanRate = (plan: 'Silver' | 'Gold' | 'Platinum') => {
    switch (plan) {
      case 'Silver': return 0.3;
      case 'Gold': return 0.25;
      case 'Platinum': return 0.2;
    }
  };

  const rate = getPlanRate(selectedPlan);
  const multiplier = billingCycle === 'Yearly' ? 12 : billingCycle === 'Quarterly' ? 3 : 1;
  const baseSubtotal = policyCount * rate * multiplier;
  const discount = appliedCoupon === 'WELCOME10' ? baseSubtotal * 0.1 : 0;
  const subtotalAfterDiscount = baseSubtotal - discount;
  const gst = subtotalAfterDiscount * 0.18;
  const total = (subtotalAfterDiscount + gst).toFixed(1);

  const handleApplyCoupon = (code?: string) => {
    const c = (code || couponCode).trim().toUpperCase();
    if (c === 'WELCOME10') {
      setAppliedCoupon('WELCOME10');
      setCouponCode('WELCOME10');
    }
  };

  const handleVerifyPhone = () => {
    setShowOtpInput(true);
  };

  const handleConfirmOtp = () => {
    if (otpValue.length >= 4 || otpValue === '1234') {
      setIsPhoneVerified(true);
      setShowOtpInput(false);
    }
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalFormData.fullName || !modalFormData.phone) return;
    setModalSubmitted(true);
    const text = encodeURIComponent(
      `Hello Insuraa Team,\n\nName: ${modalFormData.fullName}\nMobile: ${modalFormData.phone}\nMessage: ${modalFormData.message || 'I would like to inquire about Insuraa.'}`
    );
    window.open(`https://wa.me/918866779008?text=${text}`, '_blank');
    setTimeout(() => {
      setModalSubmitted(false);
      setModalFormData({ fullName: '', phone: '', message: '' });
      setIsInquiryModalOpen(false);
    }, 3000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName || !formData.phone) return;
    setFormSubmitted(true);
    const text = encodeURIComponent(
      `Hello Insuraa Team,\n\nName: ${formData.fullName}\nMobile: ${formData.phone}\nMessage: ${formData.message || 'I would like to know more about Insuraa.'}`
    );
    window.open(`https://wa.me/918866779008?text=${text}`, '_blank');
    setTimeout(() => {
      setFormSubmitted(false);
      setFormData({ fullName: '', email: '', phone: '', message: '' });
    }, 4000);
  };

  return (
    <div className="ins-mkt min-h-screen bg-white text-slate-900 font-sans antialiased selection:bg-blue-600 selection:text-white relative">
      {/* Floating Sticky Tab on Left Edge */}
      <button
        type="button"
        onClick={() => setIsInquiryModalOpen(true)}
        className="fixed left-0 top-1/2 -translate-y-1/2 z-40 ins-force-light bg-[#1e2653] hover:bg-[#253069] text-white px-2.5 sm:px-3 py-5 rounded-r-2xl shadow-2xl shadow-indigo-950/40 flex flex-col items-center gap-2 cursor-pointer transition-all duration-200 group active:scale-95 border-r border-t border-b border-white/10"
        title="Inquiry Now"
      >
        <div className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400 mb-1">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
        </div>
        <span className="[writing-mode:vertical-rl] rotate-180 text-xs sm:text-[13px] font-bold tracking-wider text-white">
          Inquiry Now
        </span>
      </button>

      {/* Floating WhatsApp Action Button on Bottom Right with Continuous Animation */}
      <div className="fixed bottom-6 right-6 z-40 flex items-center justify-center">
        {/* Continuous Ping Ripple Ring */}
        <span className="absolute inline-flex h-12 w-12 rounded-full ins-force-light bg-[#25D366] opacity-70 animate-ping pointer-events-none"></span>
        <a
          href="https://wa.me/918866779008?text=Hello%20Insuraa%20Team%2C%20I%20am%20interested%20in%20a%20demo"
          target="_blank"
          rel="noopener noreferrer"
          className="relative ins-force-light bg-[#25D366] hover:bg-[#20ba59] text-white p-3.5 sm:p-4 rounded-full shadow-2xl shadow-emerald-500/40 hover:scale-110 active:scale-95 transition-transform duration-200 flex items-center justify-center animate-whatsapp-float group"
          title="Chat with us on WhatsApp"
        >
          <WhatsAppIcon className="w-6 h-6 fill-white text-white" />
          <span className="max-w-0 overflow-hidden whitespace-nowrap group-hover:max-w-xs transition-all duration-300 ease-in-out text-xs font-semibold px-0 group-hover:px-2">
            Chat With Us
          </span>
        </a>
      </div>

      {/* Inquiry Modal Popup (Matches image) */}
      {isInquiryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsInquiryModalOpen(false);
          }}
        >
          <div className="relative bg-white rounded-[28px] p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-100 my-8">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setIsInquiryModalOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--mkt-green-50)] border border-[var(--mkt-green-200)] text-[rgb(var(--mkt-green-ink))] text-xs font-semibold tracking-wide">
              <WhatsAppIcon className="w-3.5 h-3.5 fill-[#10b981]" />
              <span>INSTANT WHATSAPP CONNECT</span>
            </div>

            {/* Title & Subtitle */}
            <h3 className="text-2xl font-bold text-slate-900 mt-3 mb-1">Send Us a Message</h3>
            <p className="text-xs sm:text-[13px] text-slate-500 font-normal mb-5 leading-relaxed">
              Fill in your details below and we will connect with you directly on WhatsApp.
            </p>

            {modalSubmitted ? (
              <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-center space-y-2">
                <Check className="w-8 h-8 mx-auto text-emerald-600" />
                <h4 className="text-sm font-bold">Thank You! Redirecting to WhatsApp...</h4>
                <p className="text-xs text-emerald-600">
                  Opening chat with our support team on WhatsApp.
                </p>
              </div>
            ) : (
              <form onSubmit={handleModalSubmit} className="space-y-4">
                {/* Full Name */}
                <div>
                  <label className="block text-xs sm:text-[13px] font-semibold text-slate-800 mb-1.5">
                    Full Name <RequiredMark />
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      placeholder="Enter your full name"
                      value={modalFormData.fullName}
                      onChange={(e) => setModalFormData({ ...modalFormData, fullName: e.target.value })}
                      className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10b981]/20 focus:border-[#10b981] text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 font-normal transition-all"
                    />
                  </div>
                </div>

                {/* Mobile Number */}
                <div>
                  <label className="block text-xs sm:text-[13px] font-semibold text-slate-800 mb-1.5">
                    Mobile Number <RequiredMark />
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      required
                      placeholder="Enter 10-digit mobile number"
                      value={modalFormData.phone}
                      onChange={(e) => setModalFormData({ ...modalFormData, phone: e.target.value })}
                      className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10b981]/20 focus:border-[#10b981] text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 font-normal transition-all"
                    />
                  </div>
                </div>

                {/* Message */}
                <div>
                  <label className="block text-xs sm:text-[13px] font-semibold text-slate-800 mb-1.5">
                    Message <RequiredMark />
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Write your message or inquiry here..."
                    value={modalFormData.message}
                    onChange={(e) => setModalFormData({ ...modalFormData, message: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10b981]/20 focus:border-[#10b981] text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 font-normal transition-all resize-none"
                  />
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  className="w-full py-3.5 px-6 rounded-xl ins-force-light bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-2 active:scale-[0.99]"
                >
                  <WhatsAppIcon className="w-4 h-4 fill-white" />
                  <span>Send Message via WhatsApp</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          HEADER / NAVBAR
         ========================================================================= */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-100 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center space-x-2">
            <Image
              src={logoImg}
              alt="Insuraa Logo"
              width={160}
              height={44}
              className="h-8 sm:h-9 w-auto object-contain"
              priority
            />
          </Link>

          {/* Nav Links */}
          <nav className="hidden md:flex items-center space-x-9 text-md font-medium text-slate-600">
            <a href="#features" className="hover:text-slate-900 transition-colors">
              Features
            </a>
            <a href="#solutions" className="hover:text-slate-900 transition-colors">
              Solutions
            </a>
            <a href="#pricing" className="hover:text-slate-900 transition-colors">
              Pricing
            </a>
            <a href="#contact" className="hover:text-slate-900 transition-colors">
              Contact Us
            </a>
          </nav>

          {/* Right Action Buttons */}
          <div className="flex items-center space-x-3">
            {!loading && isAuthenticated ? (
              <Link
                href="/customers"
                className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl ins-force-light bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-all shadow-sm"
              >
                <span>Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/customer/login"
                  className="hidden sm:inline-flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 rounded-xl transition-all"
                >
                  <span>Customer Login</span>
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 text-xs sm:text-sm font-semibold text-[rgb(var(--mkt-indigo))] bg-[var(--mkt-indigo-50)] hover:bg-[var(--mkt-indigo-100)] border border-[var(--mkt-indigo-100)] rounded-xl transition-all shadow-sm"
                >
                  <LogIn className="w-4 h-4 text-[rgb(var(--mkt-indigo))]" />
                  <span>Login</span>
                </Link>
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl ins-force-light bg-[#20B286] hover:bg-[#1a9d75] text-white text-xs sm:text-sm font-semibold transition-all shadow-sm"
                >
                  <Sparkles className="w-4 h-4 text-white" />
                  <span>Start Free Trial</span>
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      {/* =========================================================================
          HERO SECTION
         ========================================================================= */}
      <section className="relative pt-12 pb-14 lg:pt-16 lg:pb-16 overflow-hidden bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Content */}
            <div className="lg:col-span-6 space-y-6 text-left">
              {/* Badge */}
              <div className="inline-flex items-center px-4 py-1.5 rounded-full bg-[var(--mkt-blue-50)] border border-[var(--mkt-blue-100)] uppercase text-[rgb(var(--mkt-navy))] text-xs font-semibold tracking-normal">
                Built for Insurance Agents &amp; Brokers
              </div>

              {/* Headline */}
              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-slate-900 leading-[1.18] ">
                Never Miss a Renewal Again.{' '}
                <span className="block text-[rgb(var(--mkt-navy))] mt-1 ">
                  Grow Your Insurance
                </span>
                <span className="block text-[rgb(var(--mkt-navy))]">
                  Business Faster.
                </span>
              </h1>

              {/* Subtext */}
              <p className="text-sm sm:text-base text-slate-600 max-w-lg leading-relaxed">
                Manage customers, policies, renewals, and follow-ups from one dashboard, and send WhatsApp reminders.
              </p>

              {/* CTA Buttons */}
              <div className="pt-2 flex flex-wrap items-center gap-4">
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl ins-force-light bg-[#2d3591] hover:bg-[#232a76] text-white text-sm font-semibold shadow-md shadow-indigo-950/20 transition-all active:scale-[0.98]"
                >
                  <BookOpen className="w-4 h-4 text-white" />
                  <span>Book a Free Demo</span>
                  <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center ml-0.5">
                    <ArrowRight className="w-3 h-3 text-white" />
                  </span>
                </a>

                <a
                  href="#features"
                  className="inline-flex items-center px-6 py-3.5 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl transition-all shadow-sm"
                >
                  Explore Features
                </a>
              </div>
            </div>

            {/* Right Hero Image Card */}
            <div className="lg:col-span-6 relative">
              <div className="relative mx-auto max-w-lg lg:max-w-none">
                <div className="bg-white rounded-[26px] p-4 sm:p-6 border border-slate-200/80 shadow-[0_15px_45px_rgba(0,0,0,0.06)]">
                  <Image
                    src={heroImg}
                    alt="Insuraa Agency Dashboard Showcase"
                    width={612}
                    height={408}
                    className="w-full h-auto object-contain"
                    priority
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Hero Bottom Trust Bar */}
          <div className="mt-16 pt-8 border-t border-slate-200">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 items-center justify-between text-slate-700">
              <div className="flex items-center space-x-2.5 justify-center md:justify-start">
                <Shield className="w-5 h-5 text-[rgb(var(--mkt-navy))] shrink-0" />
                <span className="text-xs sm:text-[13px] font-medium">Secure &amp; Reliable</span>
              </div>

              <div className="flex items-center space-x-2.5 justify-center md:justify-start">
                <Zap className="w-5 h-5 text-[rgb(var(--mkt-navy))] shrink-0" />
                <span className="text-xs sm:text-[13px] font-medium">Easy to Use</span>
              </div>

              <div className="flex items-center space-x-2.5 justify-center md:justify-start">
                <Users className="w-5 h-5 text-[rgb(var(--mkt-navy))] shrink-0" />
                <span className="text-xs sm:text-[13px] font-medium">Trusted by 1000+ Businesses</span>
              </div>

              <div className="flex items-center space-x-2.5 justify-center md:justify-start">
                <Star className="w-5 h-5 text-[rgb(var(--mkt-navy))] shrink-0" />
                <span className="text-xs sm:text-[13px] font-medium">Dedicated Support</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          FEATURES SECTION ("Everything You Need to Run Your Agency")
         ========================================================================= */}
      <section id="features" className="py-20 bg-[var(--mkt-surface)] relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Pill Badge */}
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--mkt-sky-50)] border border-[var(--mkt-sky-100)] text-[#2563eb] text-xs font-semibold tracking-wide mb-4">
            <Sparkles className="w-3.5 h-3.5 text-teal-500" />
            <span className="text-[rgb(var(--mkt-navy))]">INSURAA CORE FEATURES</span>
          </div>

          {/* Heading */}
          <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
            Everything You Need to{' '}
            <span className="text-[rgb(var(--mkt-navy))]">Run Your Agency</span>
          </h2>

          {/* 8 Feature Cards Grid */}
          <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-left">
            {/* Card 1: Smart Dashboard */}
            <div className="group relative overflow-hidden bg-white rounded-[22px] p-6 border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(37,99,235,0.1)] hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#29388f] via-[#5352ed] to-[#38bdf8] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-[#3b82f6] flex items-center justify-center mb-5 group-hover:bg-blue-100/80 transition-colors">
                <LayoutGrid className="w-5 h-5" />
              </div>
              <h3 className="text-[17px] font-bold text-slate-900 mb-2">Smart Dashboard</h3>
              <p className="text-[13px] text-slate-500 leading-normal">
                Get a complete view of your business with real-time insights and key metrics.
              </p>
            </div>

            {/* Card 2: CRM & Leads */}
            <div className="group relative overflow-hidden bg-white rounded-[22px] p-6 border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(37,99,235,0.1)] hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#29388f] via-[#5352ed] to-[#38bdf8] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 text-[#9333ea] flex items-center justify-center mb-5 group-hover:bg-purple-100/80 transition-colors">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="text-[17px] font-bold text-slate-900 mb-2">CRM &amp; Leads</h3>
              <p className="text-[13px] text-slate-500 leading-normal">
                Capture, track and manage prospective leads from multiple channels.
              </p>
            </div>

            {/* Card 3: Policy Management */}
            <div className="group relative overflow-hidden bg-white rounded-[22px] p-6 border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(37,99,235,0.1)] hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#29388f] via-[#5352ed] to-[#38bdf8] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 text-[#0284c7] flex items-center justify-center mb-5 group-hover:bg-sky-100/80 transition-colors">
                <FileText className="w-5 h-5" />
              </div>
              <h3 className="text-[17px] font-bold text-slate-900 mb-2">Policy Management</h3>
              <p className="text-[13px] text-slate-500 leading-normal">
                Issue, manage and track all insurance policies in one secure place.
              </p>
            </div>

            {/* Card 4: AI Policy Upload */}
            <div className="group relative overflow-hidden bg-white rounded-[22px] p-6 border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(37,99,235,0.1)] hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#29388f] via-[#5352ed] to-[#38bdf8] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-[#10b981] flex items-center justify-center mb-5 group-hover:bg-emerald-100/80 transition-colors">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-[17px] font-bold text-slate-900 mb-2">AI Policy Upload</h3>
              <p className="text-[13px] text-slate-500 leading-normal">
                Upload policy PDFs to auto-extract customer, policy and vehicle details in seconds.
              </p>
            </div>

            {/* Card 5: Renewal Reminders */}
            <div className="group relative overflow-hidden bg-white rounded-[22px] p-6 border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(37,99,235,0.1)] hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#29388f] via-[#5352ed] to-[#38bdf8] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 text-[#f59e0b] flex items-center justify-center mb-5 group-hover:bg-amber-100/80 transition-colors">
                <Calendar className="w-5 h-5" />
              </div>
              <h3 className="text-[17px] font-bold text-slate-900 mb-2">Renewal Reminders</h3>
              <p className="text-[13px] text-slate-500 leading-normal">
                Never miss a renewal with automated alerts and notifications.
              </p>
            </div>

            {/* Card 7: Instant Quotations */}
            <div className="group relative overflow-hidden bg-white rounded-[22px] p-6 border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(37,99,235,0.1)] hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#29388f] via-[#5352ed] to-[#38bdf8] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-100 text-[#8b5cf6] flex items-center justify-center mb-5 group-hover:bg-violet-100/80 transition-colors">
                <Receipt className="w-5 h-5" />
              </div>
              <h3 className="text-[17px] font-bold text-slate-900 mb-2">Instant Quotations</h3>
              <p className="text-[13px] text-slate-500 leading-normal">
                Compare Health and Motor quotes side-by-side with customized IDV and add-ons.
              </p>
            </div>

            {/* Card 8: Renewal & Reports */}
            <div className="group relative overflow-hidden bg-white rounded-[22px] p-6 border border-slate-200/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(37,99,235,0.1)] hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#29388f] via-[#5352ed] to-[#38bdf8] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-[#6366f1] flex items-center justify-center mb-5 group-hover:bg-indigo-100/80 transition-colors">
                <TrendingUp className="w-5 h-5" />
              </div>
              <h3 className="text-[17px] font-bold text-slate-900 mb-2">Renewal &amp; Reports</h3>
              <p className="text-[13px] text-slate-500 leading-normal">
                Monitor Renewal, generate reports and make better decisions.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          PRICING SECTION ("Choose The Best Plan, For Your Agency")
         ========================================================================= */}
      <section id="pricing" className="py-20 bg-white relative">
        <div className="max-w-[1540px] mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Pill Badge */}
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] border border-[rgb(var(--mkt-navy)/0.20)] text-[rgb(var(--mkt-navy))] text-xs font-medium tracking-wide mb-4">
            <Sparkles className="w-3.5 h-3.5 text-[rgb(var(--mkt-navy))]" />
            <span>INSURAA CORE FEATURES</span>
          </div>

          {/* Heading */}
          <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
            Choose The Best Plan, <span className="text-[rgb(var(--mkt-navy))]">For Your Agency</span>
          </h2>
          <p className="mt-3 text-slate-500 text-xs sm:text-sm  flex items-center justify-center flex-wrap gap-1 font-normal">
            <span>Start your</span>
            <span className="px-2.5 py-0.5 rounded-md bg-[rgb(var(--mkt-navy)/0.1)] text-[rgb(var(--mkt-navy))] font-medium border border-[rgb(var(--mkt-navy)/0.25)] text-xs">
              7-day free trial
            </span>
            <span>and experience all the features risk-free.</span>
          </p>

          {/* 4 Pricing Cards (Wider width, clean semi-bold typography, #2d3591 theme) */}
          <div className="mt-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 xl:gap-7 items-stretch">
            {/* 1. Free */}
            <div className="bg-white rounded-[24px] p-7 sm:p-8 border border-slate-200/90 shadow-[0_2px_14px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:border-slate-300 transition-all text-left">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xl font-bold text-slate-900">Free</h3>
                  <span className="text-xs font-medium text-slate-500 bg-slate-100/90 px-3 py-1 rounded-full">
                    + policies
                  </span>
                </div>

                <div className="mb-1">
                  <span className="text-4xl font-bold text-slate-900">₹0</span>
                  <span className="text-sm text-slate-400 font-normal ml-1.5">/policy/mo</span>
                </div>
                <p className="text-xs text-slate-500 mb-6 font-normal">Starts at ₹0/mo for + policies</p>

                <div className="space-y-3.5 text-[14px] text-slate-700 border-t border-slate-100 pt-5 font-medium">
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Leads &amp; Clients</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Policy Renewal Tracking</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Health, Motor &amp; Life Quotes</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>WhatsApp Alert Support</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Multiple Insurance Companies</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Policy Document Management</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Secure Document Storage</span>
                  </div>
                </div>

                <div className="text-right text-xs text-slate-500 font-semibold mt-5">
                  + 5 More
                </div>
              </div>

              <div className="pt-7">
                <button
                  type="button"
                  onClick={() => openCheckoutModal('Free')}
                  className="w-full inline-flex items-center justify-center py-3 px-4 rounded-xl bg-[rgb(var(--mkt-navy)/0.1)] hover:bg-[rgb(var(--mkt-navy)/0.15)] text-[rgb(var(--mkt-navy))] text-sm font-semibold transition-all border border-[rgb(var(--mkt-navy)/0.25)] shadow-sm active:scale-[0.99] cursor-pointer"
                >
                  Get Started
                </button>
              </div>
            </div>

            {/* 2. Silver */}
            <div className="bg-white rounded-[24px] p-7 sm:p-8 border border-slate-200/90 shadow-[0_2px_14px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:border-slate-300 transition-all text-left">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xl font-bold text-slate-900">Silver</h3>
                  <span className="text-xs font-medium text-slate-500 bg-slate-100/90 px-3 py-1 rounded-full">
                    50 - 500 policies
                  </span>
                </div>

                <div className="mb-1">
                  <span className="text-4xl font-bold text-slate-900">₹0.3</span>
                  <span className="text-sm text-slate-400 font-normal ml-1.5">/policy/mo</span>
                </div>
                <p className="text-xs text-slate-500 mb-6 font-normal">₹15 - ₹150/mo based on policies</p>

                <div className="space-y-3.5 text-[14px] text-slate-700 border-t border-slate-100 pt-5 font-medium">
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Leads &amp; Clients</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Policy Renewal Tracking</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Health, Motor &amp; Life Quotes</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>WhatsApp Alert Support</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Multiple Insurance Companies</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Policy Document Management</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Secure Document Storage</span>
                  </div>
                </div>

                <div className="text-right text-xs text-slate-500 font-semibold mt-5">
                  + 5 More
                </div>
              </div>

              <div className="pt-7">
                <button
                  type="button"
                  onClick={() => openCheckoutModal('Silver')}
                  className="w-full inline-flex items-center justify-center py-3 px-4 rounded-xl bg-[rgb(var(--mkt-navy)/0.1)] hover:bg-[rgb(var(--mkt-navy)/0.15)] text-[rgb(var(--mkt-navy))] text-sm font-semibold transition-all border border-[rgb(var(--mkt-navy)/0.25)] shadow-sm active:scale-[0.99] cursor-pointer"
                >
                  Get Started
                </button>
              </div>
            </div>

            {/* 3. Gold (Featured / Most Popular) */}
            <div className="ins-force-light bg-[#18214d] text-white rounded-[24px] p-7 sm:p-8 shadow-2xl shadow-indigo-950/25 flex flex-col justify-between relative transform lg:-translate-y-2 border-2 border-indigo-400/40 text-left">
              {/* Best Match Top Badge */}
              <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-white text-[rgb(var(--mkt-navy))] text-[11px] font-bold uppercase tracking-wider px-4 py-1 rounded-full shadow-md border border-slate-100">
                BEST MATCH
              </div>

              <div>
                <div className="flex items-center justify-between mb-3 mt-1">
                  <h3 className="text-xl font-bold text-white">Gold</h3>
                  <span className="text-xs font-semibold text-indigo-200 bg-indigo-900/80 border border-indigo-500/40 px-3 py-1 rounded-full">
                    501 - 1,000 policies
                  </span>
                </div>

                <div className="mb-1">
                  <span className="text-4xl font-bold text-white">₹0.25</span>
                  <span className="text-sm text-indigo-200/80 font-normal ml-1.5">/policy/mo</span>
                </div>
                <p className="text-xs text-indigo-200/80 mb-6 font-normal">₹125 - ₹250/mo based on policies</p>

                <div className="space-y-3.5 text-[14px] text-indigo-100 border-t border-indigo-800/60 pt-5 font-medium">
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-indigo-900/90 border border-indigo-400/40 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-indigo-200 stroke-[2.5]" />
                    </div>
                    <span>Leads &amp; Clients</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-indigo-900/90 border border-indigo-400/40 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-indigo-200 stroke-[2.5]" />
                    </div>
                    <span>Policy Renewal Tracking</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-indigo-900/90 border border-indigo-400/40 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-indigo-200 stroke-[2.5]" />
                    </div>
                    <span>Health, Motor &amp; Life Quotes</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-indigo-900/90 border border-indigo-400/40 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-indigo-200 stroke-[2.5]" />
                    </div>
                    <span>WhatsApp Alert Support</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-indigo-900/90 border border-indigo-400/40 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-indigo-200 stroke-[2.5]" />
                    </div>
                    <span>Multiple Insurance Companies</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-indigo-900/90 border border-indigo-400/40 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-indigo-200 stroke-[2.5]" />
                    </div>
                    <span>Policy Document Management</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-indigo-900/90 border border-indigo-400/40 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-indigo-200 stroke-[2.5]" />
                    </div>
                    <span>Secure Document Storage</span>
                  </div>
                </div>

                <div className="text-right text-xs text-cyan-300 font-semibold mt-5">
                  + 5 More
                </div>
              </div>

              <div className="pt-7">
                <button
                  type="button"
                  onClick={() => openCheckoutModal('Gold')}
                  className="w-full inline-flex items-center justify-center py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-[rgb(var(--mkt-navy))] text-sm font-bold shadow-md transition-all active:scale-[0.99] cursor-pointer"
                >
                  Get Started
                </button>
              </div>
            </div>

            {/* 4. Platinum */}
            <div className="bg-white rounded-[24px] p-7 sm:p-8 border border-slate-200/90 shadow-[0_2px_14px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:border-slate-300 transition-all text-left">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xl font-bold text-slate-900">Platinum</h3>
                  <span className="text-xs font-medium text-slate-500 bg-slate-100/90 px-3 py-1 rounded-full">
                    1,001+ policies
                  </span>
                </div>

                <div className="mb-1">
                  <span className="text-4xl font-bold text-slate-900">₹0.2</span>
                  <span className="text-sm text-slate-400 font-normal ml-1.5">/policy/mo</span>
                </div>
                <p className="text-xs text-slate-500 mb-6 font-normal">Starts at ₹200/mo for 1001+ policies</p>

                <div className="space-y-3.5 text-[14px] text-slate-700 border-t border-slate-100 pt-5 font-medium">
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Leads &amp; Clients</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Policy Renewal Tracking</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Health, Motor &amp; Life Quotes</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>WhatsApp Alert Support</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Multiple Insurance Companies</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Policy Document Management</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-[rgb(var(--mkt-navy)/0.1)] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[rgb(var(--mkt-navy))] stroke-[2.5]" />
                    </div>
                    <span>Secure Document Storage</span>
                  </div>
                </div>

                <div className="text-right text-xs text-slate-500 font-semibold mt-5">
                  + 5 More
                </div>
              </div>

              <div className="pt-7">
                <button
                  type="button"
                  onClick={() => openCheckoutModal('Platinum')}
                  className="w-full inline-flex items-center justify-center py-3 px-4 rounded-xl bg-[rgb(var(--mkt-navy)/0.1)] hover:bg-[rgb(var(--mkt-navy)/0.15)] text-[rgb(var(--mkt-navy))] text-sm font-semibold transition-all border border-[rgb(var(--mkt-navy)/0.25)] shadow-sm active:scale-[0.99] cursor-pointer"
                >
                  Get Started
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHECKOUT PLAN MODAL (Matches media_1793265666997_9350badb.jpg)
         ========================================================================= */}
      {isCheckoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCheckoutOpen(false);
          }}
        >
          <div className="relative bg-white rounded-[26px] sm:rounded-[30px] p-5 sm:p-8 max-w-5xl w-full shadow-2xl border border-slate-100 my-6 max-h-[92vh] overflow-y-auto text-left">
            {/* Close Button Top Right */}
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors z-10"
              aria-label="Close checkout modal"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Grid layout: Left Column (7 cols), Right Column (5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* LEFT COLUMN: Steps 1 & 2 */}
              <div className="lg:col-span-7 space-y-6">
                {/* ---------------- 1 Select Your Plan ---------------- */}
                <div>
                  <div className="flex items-center gap-2.5 mb-3.5">
                    <div className="w-6 h-6 rounded-full ins-force-light bg-[#1e2653] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </div>
                    <h3 className="text-base font-bold text-slate-900">Select Your Plan</h3>
                  </div>

                  {/* 3 Plans Selection */}
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                    {/* Silver Plan Card */}
                    <div
                      onClick={() => handleSelectPlan('Silver')}
                      className={`cursor-pointer rounded-2xl p-3 sm:p-3.5 transition-all flex items-center justify-between border ${selectedPlan === 'Silver'
                          ? 'border-2 border-[rgb(var(--mkt-navy))] bg-blue-50/25 shadow-sm'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                    >
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">Silver</h4>
                        <p className="text-[10px] sm:text-[11px] text-slate-500">50 - 500 policies</p>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${selectedPlan === 'Silver'
                            ? 'ins-force-light bg-[#2d3591] text-white'
                            : 'border border-slate-300'
                          }`}
                      >
                        {selectedPlan === 'Silver' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </div>

                    {/* Gold Plan Card */}
                    <div
                      onClick={() => handleSelectPlan('Gold')}
                      className={`cursor-pointer rounded-2xl p-3 sm:p-3.5 transition-all flex items-center justify-between border ${selectedPlan === 'Gold'
                          ? 'border-2 border-[rgb(var(--mkt-navy))] bg-blue-50/25 shadow-sm'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                    >
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">Gold</h4>
                        <p className="text-[10px] sm:text-[11px] text-slate-500">501 - 1,000 policies</p>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${selectedPlan === 'Gold'
                            ? 'ins-force-light bg-[#2d3591] text-white'
                            : 'border border-slate-300'
                          }`}
                      >
                        {selectedPlan === 'Gold' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </div>

                    {/* Platinum Plan Card */}
                    <div
                      onClick={() => handleSelectPlan('Platinum')}
                      className={`cursor-pointer rounded-2xl p-3 sm:p-3.5 transition-all flex items-center justify-between border ${selectedPlan === 'Platinum'
                          ? 'border-2 border-[rgb(var(--mkt-navy))] bg-blue-50/25 shadow-sm'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                    >
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">Platinum</h4>
                        <p className="text-[10px] sm:text-[11px] text-slate-500">1,001+ policies</p>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${selectedPlan === 'Platinum'
                            ? 'ins-force-light bg-[#2d3591] text-white'
                            : 'border border-slate-300'
                          }`}
                      >
                        {selectedPlan === 'Platinum' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </div>
                  </div>

                  {/* Number of Policies & Billing Cycle Row */}
                  <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {/* Number of policies */}
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <label className="text-xs font-semibold text-slate-700">Number of Policies</label>
                        <span className="text-[11px] text-slate-500 font-medium">₹{rate}/policy/mo</span>
                      </div>
                      <div className="flex items-center">
                        <div className="inline-flex items-center border border-slate-200 rounded-xl bg-white shadow-sm overflow-hidden">
                          <button
                            type="button"
                            onClick={handleDecrement}
                            className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 active:bg-slate-100 font-bold transition-colors text-sm"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            value={policyCount}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 0;
                              setPolicyCount(val);
                            }}
                            className="w-16 h-8 text-center text-xs sm:text-sm font-bold text-slate-900 border-x border-slate-200 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleIncrement}
                            className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 active:bg-slate-100 font-bold transition-colors text-sm"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 mt-2 text-[11px] text-emerald-600 font-medium">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Includes {policyCount} free AI OCR credits</span>
                      </div>
                    </div>

                    {/* Billing Cycle Tabs */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1.5">Billing Cycle</label>
                      <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 border border-slate-200 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => setBillingCycle('Monthly')}
                          className={`px-3 py-1.5 rounded-lg transition-all ${billingCycle === 'Monthly'
                              ? 'ins-force-light bg-[#1e2653] text-white font-bold shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          Monthly
                        </button>
                        <button
                          type="button"
                          onClick={() => setBillingCycle('Quarterly')}
                          className={`px-3 py-1.5 rounded-lg transition-all ${billingCycle === 'Quarterly'
                              ? 'ins-force-light bg-[#1e2653] text-white font-bold shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          Quarterly
                        </button>
                        <button
                          type="button"
                          onClick={() => setBillingCycle('Yearly')}
                          className={`px-3 py-1.5 rounded-lg transition-all ${billingCycle === 'Yearly'
                              ? 'ins-force-light bg-[#1e2653] text-white font-bold shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          Yearly
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ---------------- 2 Billing Details ---------------- */}
                <div className="pt-2">
                  <div className="flex items-center gap-2.5 mb-3.5">
                    <div className="w-6 h-6 rounded-full ins-force-light bg-[#1e2653] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </div>
                    <h3 className="text-base font-bold text-slate-900">Billing Details</h3>
                  </div>

                  <div className="space-y-3.5">
                    {/* Row 1: Full Name & Email */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Full Name <RequiredMark />
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={checkoutForm.fullName}
                            onChange={(e) => setCheckoutForm({ ...checkoutForm, fullName: e.target.value })}
                            placeholder="Vala Bhavik"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email <RequiredMark />
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="email"
                            required
                            value={checkoutForm.email}
                            onChange={(e) => setCheckoutForm({ ...checkoutForm, email: e.target.value })}
                            placeholder="bhavik@gmail.com"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Company Name & GST Number */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Company Name <RequiredMark />
                        </label>
                        <div className="relative">
                          <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={checkoutForm.companyName}
                            onChange={(e) => setCheckoutForm({ ...checkoutForm, companyName: e.target.value })}
                            placeholder="Insuraa"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          GST Number <OptionalTag />
                        </label>
                        <div className="relative">
                          <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={checkoutForm.gstNumber}
                            onChange={(e) => setCheckoutForm({ ...checkoutForm, gstNumber: e.target.value })}
                            placeholder="E.G. 24BAGPV9685P2ZG"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all uppercase"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Row 3: Phone Number with Verify SMS */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700">
                          Phone Number <RequiredMark />
                        </label>
                        <span className="text-[11px] text-blue-600 font-medium">
                          Verify Your Mobile Number Through SMS
                        </span>
                      </div>
                      <div className="relative flex items-center">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 border-r border-slate-200 pr-2">
                          +91
                        </div>
                        <input
                          type="tel"
                          required
                          value={checkoutForm.phone}
                          onChange={(e) => setCheckoutForm({ ...checkoutForm, phone: e.target.value })}
                          placeholder="8909928293"
                          className="w-full pl-14 pr-20 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyPhone}
                          className={`absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${isPhoneVerified
                              ? 'bg-emerald-50 text-emerald-600 font-bold'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                        >
                          {isPhoneVerified ? '✓ Verified' : 'Verify'}
                        </button>
                      </div>

                      {/* OTP Input if opened */}
                      {showOtpInput && !isPhoneVerified && (
                        <div className="mt-2 p-2.5 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between gap-2">
                          <span className="text-xs text-blue-900 font-medium">Enter 4-digit SMS OTP (1234):</span>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={4}
                              value={otpValue}
                              onChange={(e) => setOtpValue(e.target.value)}
                              placeholder="1234"
                              className="w-20 px-2 py-1 text-center font-bold text-xs rounded-lg border border-blue-300 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleConfirmOtp}
                              className="px-3 py-1 rounded-lg ins-force-light bg-[#1e2653] text-white text-xs font-bold"
                            >
                              Confirm
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Row 4: Company Address */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Company Address <RequiredMark />
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          required
                          value={checkoutForm.companyAddress}
                          onChange={(e) => setCheckoutForm({ ...checkoutForm, companyAddress: e.target.value })}
                          placeholder="Enter Company Address"
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                        />
                      </div>
                    </div>

                    {/* Row 5: Pincode & City */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Pincode <RequiredMark />
                        </label>
                        <div className="relative">
                          <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={checkoutForm.pincode}
                            onChange={(e) => setCheckoutForm({ ...checkoutForm, pincode: e.target.value })}
                            placeholder="e.g. 395006"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          City <RequiredMark />
                        </label>
                        <div className="relative">
                          <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={checkoutForm.city}
                            onChange={(e) => setCheckoutForm({ ...checkoutForm, city: e.target.value })}
                            placeholder="e.g. Surat"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Row 6: State & Country */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          State <RequiredMark />
                        </label>
                        <div className="relative">
                          <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={checkoutForm.state}
                            onChange={(e) => setCheckoutForm({ ...checkoutForm, state: e.target.value })}
                            placeholder="e.g. Gujarat"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Country <RequiredMark />
                        </label>
                        <div className="relative">
                          <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={checkoutForm.country}
                            onChange={(e) => setCheckoutForm({ ...checkoutForm, country: e.target.value })}
                            placeholder="India"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Price Details & Payment */}
              <div className="lg:col-span-5 bg-slate-50/70 rounded-2xl p-4 sm:p-5 border border-slate-200/90 space-y-4">
                {/* Header */}
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>Price Details</span>
                </div>

                {/* Plan Badge */}
                <div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                    <span>👑</span>
                    <span>{selectedPlan} - {policyCount} Policies - {billingCycle}</span>
                  </div>
                </div>

                {/* Breakdown List */}
                <div className="space-y-2 text-xs text-slate-600 pt-1 font-medium">
                  <div className="flex items-center justify-between">
                    <span>{policyCount} policies × ₹{rate} × {multiplier} mo</span>
                    <span className="font-semibold text-slate-800">Rs.{baseSubtotal}</span>
                  </div>
                  {appliedCoupon && (
                    <div className="flex items-center justify-between text-emerald-600 font-semibold">
                      <span>Coupon Discount (10%)</span>
                      <span>- Rs.{discount.toFixed(1)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span>GST (18%)</span>
                    <span className="font-semibold text-slate-800">Rs.{gst.toFixed(1)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-slate-500">
                    <span>Subtotal</span>
                    <span className="font-semibold text-slate-700">Rs.{subtotalAfterDiscount}</span>
                  </div>
                </div>

                {/* Total */}
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-base font-bold text-slate-900">Total</span>
                  <span className="text-xl font-extrabold text-[rgb(var(--mkt-navy))]">Rs.{total}</span>
                </div>

                {/* Coupon Code Section */}
                <div className="pt-1">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Percent className="w-3.5 h-3.5 text-blue-600" />
                    <span>Have a coupon code?</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      placeholder="Enter coupon code (e.g. WELCOME10)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyCoupon()}
                      className="px-4 py-2 rounded-xl ins-force-light bg-[#1e2653] hover:bg-[#28336d] text-white text-xs font-bold transition-colors"
                    >
                      Apply
                    </button>
                  </div>

                  {/* Available Coupon Card */}
                  <div className="mt-2.5 p-2.5 rounded-xl border border-blue-200/80 bg-blue-50/60 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Tag className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-blue-900">WELCOME10</div>
                        <div className="text-[11px] text-blue-600 font-medium">10% off on your plan quote</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyCoupon('WELCOME10')}
                      className="text-xs font-bold text-blue-700 hover:text-blue-900"
                    >
                      {appliedCoupon === 'WELCOME10' ? '✓ Applied' : 'Apply'}
                    </button>
                  </div>
                </div>

                {/* 100% Secure Payment Badge */}
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="text-xs font-bold text-emerald-900">100% Secure Payment</h5>
                    <p className="text-[11px] text-emerald-700 font-normal">
                      Your payment details are encrypted and safe.
                    </p>
                  </div>
                </div>

                {/* Pay Now Button */}
                <button
                  type="button"
                  disabled={!isPhoneVerified && !isPaid}
                  onClick={() => setIsPaid(true)}
                  className={`w-full py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-all ${isPhoneVerified || isPaid
                      ? 'ins-force-light bg-[#1e2653] hover:bg-[#28336d] text-white cursor-pointer active:scale-[0.99]'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                >
                  <Lock className="w-4 h-4" />
                  <span>{isPaid ? 'Payment Successful ✓' : `Pay Now — Rs.${total}`}</span>
                </button>

                {/* Warnings below Pay Now */}
                <div className="space-y-1 text-center">
                  {!isPhoneVerified && (
                    <p className="text-[11px] text-amber-700 font-medium flex items-center justify-center gap-1">
                      <span>⚠️</span>
                      <span>Please verify your phone number with SMS OTP to enable payment</span>
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400 font-medium flex items-center justify-center gap-1">
                    <span>🔒</span>
                    <span>Secured by SSL + Razorpay</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Trust Badges (4 items matching bottom of image) */}
            <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {/* 1. Secure & Encrypted */}
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h6 className="text-xs font-bold text-slate-800">Secure &amp; Encrypted</h6>
                  <p className="text-[11px] text-slate-500">Your data is 100% secure</p>
                </div>
              </div>

              {/* 2. Instant Activation */}
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h6 className="text-xs font-bold text-slate-800">Instant Activation</h6>
                  <p className="text-[11px] text-slate-500">Get started immediately</p>
                </div>
              </div>

              {/* 3. 24/7 Support */}
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Headphones className="w-4 h-4" />
                </div>
                <div>
                  <h6 className="text-xs font-bold text-slate-800">24/7 Support</h6>
                  <p className="text-[11px] text-slate-500">We&apos;re here to help</p>
                </div>
              </div>

              {/* 4. Money Back Guarantee */}
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h6 className="text-xs font-bold text-slate-800">Money Back Guarantee</h6>
                  <p className="text-[11px] text-slate-500">7-day money back guarantee</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          GET IN TOUCH WITH OUR TEAM
         ========================================================================= */}
      <section id="contact" className="py-20 bg-[var(--mkt-surface-2)] relative">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Pill Badge */}
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--mkt-blue-50)] border border-[var(--mkt-blue-100)] text-[rgb(var(--mkt-navy))] text-xs font-semibold tracking-wide mb-4">
            <Mail className="w-3.5 h-3.5 text-[rgb(var(--mkt-navy))]" />
            <span>GET IN TOUCH</span>
          </div>

          {/* Heading */}
          <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
            Get in Touch with Our Team
          </h2>
          <p className="mt-3 text-slate-600 text-sm sm:text-[15px] font-normal max-w-2xl mx-auto leading-relaxed">
            Have questions about agency onboarding or need a custom demonstration? We are right here in Surat to help you grow.
          </p>

          {/* Two-Column Card Layout */}
          <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start text-left">
            {/* Left Card: Customer Support Details (Slightly smaller: lg:col-span-5) */}
            <div className="lg:col-span-5 bg-white rounded-[24px] p-6 sm:p-7 border border-slate-200/80 shadow-[0_2px_14px_rgba(0,0,0,0.03)] space-y-6">
              {/* Illustration Image */}
              <div className="rounded-2xl overflow-hidden bg-[var(--mkt-blue-50b)] p-2 border border-blue-50/60">
                <Image
                  src={getInTouchImg}
                  alt="Customer Support Representative"
                  width={600}
                  height={338}
                  className="w-full h-auto object-contain rounded-xl"
                />
              </div>

              {/* 4 Details */}
              <div className="space-y-4 pt-1">
                {/* 1. Office Address */}
                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-[var(--mkt-blue-50)] text-[rgb(var(--mkt-navy))] flex items-center justify-center shrink-0 mt-0.5">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-[13px] font-semibold text-slate-800">Office Address:</h4>
                    <p className="text-xs sm:text-[12.5px] text-slate-500 font-normal leading-relaxed mt-0.5">
                      2nd floor, C1, above Adarsh Farsan Mart, Baroda Prestige, Ganesh Colony, Varachha, Surat, Gujarat 395006
                    </p>
                  </div>
                </div>

                {/* 2. Call & WhatsApp Support */}
                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-[13px] font-semibold text-slate-800">Call &amp; WhatsApp Support:</h4>
                    <a
                      href="https://wa.me/918866779008"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs sm:text-[13px] text-slate-600 hover:text-emerald-600 font-medium leading-relaxed mt-0.5 block transition-colors"
                    >
                      +91 8866779008
                    </a>
                  </div>
                </div>

                {/* 3. Official Email */}
                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-[13px] font-semibold text-slate-800">Official Email:</h4>
                    <a
                      href="mailto:contact@insuraa.in"
                      className="text-xs sm:text-[13px] text-slate-600 hover:text-[rgb(var(--mkt-navy))] font-medium leading-relaxed mt-0.5 block transition-colors"
                    >
                      contact@insuraa.in
                    </a>
                  </div>
                </div>

                {/* 4. Operating Hours */}
                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-[13px] font-semibold text-slate-800">Operating Hours:</h4>
                    <p className="text-xs sm:text-[12.5px] text-slate-500 font-normal leading-relaxed mt-0.5">
                      Monday - Saturday: 9:30 AM - 7:00 PM IST
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Send Us a Message Form (Slightly bigger: lg:col-span-7) */}
            <div className="lg:col-span-7 bg-white rounded-[24px] p-6 sm:p-9 border border-slate-200/80 shadow-[0_2px_14px_rgba(0,0,0,0.03)]">
              {/* Badge */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--mkt-green-50)] border border-[var(--mkt-green-200)] text-[rgb(var(--mkt-green-ink))] text-xs font-semibold tracking-wide">
                <WhatsAppIcon className="w-3.5 h-3.5 fill-[#10b981]" />
                <span>INSTANT WHATSAPP CONNECT</span>
              </div>

              <h3 className="text-2xl font-bold text-slate-900 mt-4 mb-1">Send Us a Message</h3>
              <p className="text-xs sm:text-[13px] text-slate-500 font-normal mb-6">
                Fill in your details below and we will connect with you directly on WhatsApp.
              </p>

              {formSubmitted ? (
                <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-center space-y-2">
                  <Check className="w-8 h-8 mx-auto text-emerald-600" />
                  <h4 className="text-sm font-bold">Thank You! Redirecting to WhatsApp...</h4>
                  <p className="text-xs text-emerald-600 font-normal">
                    Opening chat with our support team on WhatsApp.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Full Name */}
                  <div>
                    <label className="block text-xs sm:text-[13px] font-semibold text-slate-800 mb-1.5">
                      Full Name <RequiredMark />
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        placeholder="Enter your full name"
                        value={formData.fullName}
                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                        className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10b981]/20 focus:border-[#10b981] text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 font-normal transition-all"
                      />
                    </div>
                  </div>

                  {/* Mobile Number */}
                  <div>
                    <label className="block text-xs sm:text-[13px] font-semibold text-slate-800 mb-1.5">
                      Mobile Number <RequiredMark />
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        required
                        placeholder="Enter 10-digit mobile number"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10b981]/20 focus:border-[#10b981] text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 font-normal transition-all"
                      />
                    </div>
                  </div>

                  {/* Message */}
                  <div>
                    <label className="block text-xs sm:text-[13px] font-semibold text-slate-800 mb-1.5">
                      Message <RequiredMark />
                    </label>
                    <textarea
                      rows={4}
                      required
                      placeholder="Write your message or inquiry here..."
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10b981]/20 focus:border-[#10b981] text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 font-normal transition-all resize-none"
                    />
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    className="w-full py-3.5 px-6 rounded-xl ins-force-light bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-2 active:scale-[0.99]"
                  >
                    <WhatsAppIcon className="w-4 h-4 fill-white" />
                    <span>Send Message via WhatsApp</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          BALLOONS "INSURANCE" BANNER SECTION
         ========================================================================= */}
      <section className="ins-force-light pt-0 pb-0 bg-white overflow-hidden flex justify-center items-end">
        <div className="w-full max-w-[1440px] px-2 sm:px-6 flex justify-center">
          <Image
            src={footerBalloonsImg}
            alt="Hands holding INSURANCE balloon letters"
            width={1762}
            height={418}
            className="w-full h-auto max-h-[260px] md:max-h-[285px] object-contain object-bottom select-none pointer-events-none drop-shadow-sm -mb-0.5"
            priority
          />
        </div>
      </section>

      {/* =========================================================================
          DARK FOOTER
         ========================================================================= */}
      <footer className="ins-force-light bg-[#030712] text-slate-300 pt-16 pb-8 border-t border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12">
            {/* Column 1: Brand & Bio */}
            <div className="md:col-span-5 space-y-5">
              <Link href="/">
                <Image
                  src={whiteLogoImg}
                  alt="Insuraa Logo"
                  width={150}
                  height={38}
                  className="h-8 w-auto object-contain"
                />
              </Link>

              <p className="text-sm sm:text-[14px] text-slate-300 leading-relaxed max-w-sm font-normal">
                Digitalks, Located In Surat, Gujarat, Specializes In Top-Tier Insurance Agency Management Software &amp; CRM, Ensuring A Seamless Online Shopping &amp; Agency Experience For Your Customers.
              </p>

              {/* Social Icons */}
              <div className="flex items-center space-x-3 pt-1">
                <a
                  href="#"
                  aria-label="Website"
                  className="w-9 h-9 rounded-full ins-force-light bg-[#0d1527] border border-slate-700/80 flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-500 transition-colors"
                >
                  <Globe className="w-4 h-4" />
                </a>
                <a
                  href="#"
                  aria-label="Instagram"
                  className="w-9 h-9 rounded-full ins-force-light bg-[#0d1527] border border-slate-700/80 flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-500 transition-colors"
                >
                  <Instagram className="w-4 h-4" />
                </a>
                <a
                  href="#"
                  aria-label="Twitter"
                  className="w-9 h-9 rounded-full ins-force-light bg-[#0d1527] border border-slate-700/80 flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-500 transition-colors"
                >
                  <Twitter className="w-4 h-4" />
                </a>
                <a
                  href="#"
                  aria-label="LinkedIn"
                  className="w-9 h-9 rounded-full ins-force-light bg-[#0d1527] border border-slate-700/80 flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-500 transition-colors"
                >
                  <Linkedin className="w-4 h-4" />
                </a>
              </div>
            </div>

            {/* Column 2: Quick Links */}
            <div className="md:col-span-3 space-y-4">
              <h4 className="text-base sm:text-lg font-bold text-white tracking-wide">
                Quick Links
              </h4>
              <ul className="space-y-3 text-sm text-slate-300 font-medium">
                <li>
                  <a href="#solutions" className="hover:text-white transition-colors">
                    Solutions
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-white transition-colors">
                    Pricing
                  </a>
                </li>
                <li>
                  <a href="#features" className="hover:text-white transition-colors">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#contact" className="hover:text-white transition-colors">
                    Contact Us
                  </a>
                </li>
              </ul>

              <div className="pt-3">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ins-force-light bg-[#2d3591] hover:bg-[#232b7a] text-white text-xs sm:text-sm font-semibold shadow-md transition-colors border border-white/10"
                >
                  <span>Login to Agency Portal</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link href="/customer/login" className="mt-3 block text-xs sm:text-sm font-semibold text-slate-300 hover:text-white transition-colors">
                  Insurance customer? Sign in here →
                </Link>
              </div>
            </div>

            {/* Column 3: Contact Info */}
            <div className="md:col-span-4 space-y-4">
              <h4 className="text-base sm:text-lg font-bold text-white tracking-wide">
                Contact
              </h4>

              <div className="space-y-3.5 text-sm text-slate-300">
                {/* Phone 1 */}
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full ins-force-light bg-[#0c1432] border border-blue-900/60 flex items-center justify-center text-blue-400 shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <a href="tel:+918866779008" className="hover:text-blue-400 transition-colors font-medium">
                    +91 88667 79008
                  </a>
                </div>

                {/* Phone 2 */}
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full ins-force-light bg-[#0c1432] border border-blue-900/60 flex items-center justify-center text-blue-400 shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <a href="tel:+917016268071" className="hover:text-blue-400 transition-colors font-medium">
                    +91 70162 68071
                  </a>
                </div>

                {/* Email */}
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full ins-force-light bg-[#0c1432] border border-blue-900/60 flex items-center justify-center text-blue-400 shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <a href="mailto:Contact@Shopno.in" className="hover:text-blue-400 transition-colors font-medium">
                    Contact@Shopno.in
                  </a>
                </div>

                {/* Address */}
                <div className="flex items-start gap-3 pt-0.5">
                  <div className="w-9 h-9 rounded-full ins-force-light bg-[#0c1432] border border-blue-900/60 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <span className="leading-relaxed text-xs sm:text-[13px] text-slate-300 font-normal">
                    2nd Floor, C1, Above Adarsh Farsan Mart, Baroda Prestige, Ganesh Colony, Varachha, Surat, Gujarat 395010
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Copyright & Legal Links */}
          <div className="border-t border-slate-800/80 mt-12 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs sm:text-sm text-slate-400 gap-3">
            <p>
              Copyright &copy; 2026{' '}
              <span className="text-white font-semibold">Digitalks</span> Designed By{' '}
              <span className="text-[#38bdf8] font-medium">All Rights Reserved</span>
            </p>
            <div className="flex items-center space-x-6">
              <a href="#" className="hover:text-white transition-colors">
                Privacy Policy
              </a>
              <a href="#" className="hover:text-white transition-colors">
                Terms &amp; Conditions
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
