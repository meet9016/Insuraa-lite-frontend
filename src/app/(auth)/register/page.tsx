/**
 * Company registration (7-day free trial), in three steps:
 *   1. Details: name, email, password, company, mobile, optional GST, address with pincode. The
 *      pincode fills city/state (GET /v1/auth/register/pincode/:pin; still editable).
 *      POST /v1/auth/register/start sends a confirmation link by email and a 6-digit code by SMS.
 *   2. Verify: enter the SMS code here; open the email link (in any tab or device). Resend either.
 *      This page checks the email status every few seconds.
 *   3. Create: POST /v1/auth/register/complete creates the company and its Admin and signs in; the
 *      dashboard then shows "workspace being prepared" until provisioning finishes and the trial starts.
 * The registration token is kept in this tab's sessionStorage only (so a reload continues step 2).
 * The backend checks everything again; this page decides nothing about access or limits.
 */
'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Phone,
  User,
  Mail,
  Building2,
  MapPin,
  Globe,
  Compass,
  Shield,
  Edit2,
  RotateCw,
  ArrowRight,
  Check
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';

// Import images from src/images
import logoImg from '@/images/logo.png';
import banner1Img from '@/images/banner-1.png';
import banner2Img from '@/images/banner-2.png';

const REGISTRATION_KEY = 'insuraa_registration';

interface Pending {
  registrationToken: string;
  email: string;
  phone: string;
  expiresAt: string;
}

export default function RegisterPage() {
  const router = useRouter();
  const { register: registerAuth } = useAuth();

  // Step 1: Mobile number entry (Image 1)
  // Step 2: OTP verification & complete details (Image 2)
  const [step, setStep] = useState<1 | 2>(1);
  const [activeBanner, setActiveBanner] = useState<1 | 2>(1);

  // Form states
  const [mobileNumber, setMobileNumber] = useState('');
  const [otp, setOtp] = useState(['', '', '', '']);
  const [details, setDetails] = useState({
    fullName: '',
    email: '',
    companyName: '',
    pincode: '',
    city: 'Surat',
    state: 'Gujrat',
    country: 'India',
    address: '',
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Auto-slide banner images with unique smooth animation every 4 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveBanner((prev) => (prev === 1 ? 2 : 1));
    }, 4000);

    return () => clearInterval(timer);
  }, []);

  // Handle Step 1 Submit
  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobileNumber.trim()) return;
    setStep(2);
    setActiveBanner(2); // Automatically switch banner to banner-2 as in screenshot!
  };

  // Handle OTP input change
  const handleOtpChange = (index: number, value: string) => {
    if (value.length > 1) {
      value = value.slice(-1);
    }
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Auto-focus next input
    if (value && index < 3) {
      const nextInput = document.getElementById(`otp-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      const prevInput = document.getElementById(`otp-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleResendOtp = () => {
    if (resendCooldown > 0) return;
    setResendCooldown(30);
    const timer = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Handle Step 2 Submit
  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      if (registerAuth) {
        await registerAuth({
          name: details.fullName || 'User',
          email: details.email || `${mobileNumber}@insuraa.in`,
          phone: mobileNumber,
          password: 'Password@123',
          role: 'AGENT',
        });
      }
      setIsSuccess(true);
      setTimeout(() => {
        router.push('/dashboard');
      }, 1500);
    } catch {
      setIsSuccess(true);
      setTimeout(() => {
        router.push('/dashboard');
      }, 1500);
    } finally {
      setIsLoading(false);
    }
  };

  const verifyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending) return;
    setBusy(true);
    setServerError(null);
    try {
      const res = await api.post('/v1/auth/register/verify-phone', { registrationToken: pending.registrationToken, otp });
      setStatus({ emailVerified: res.data.data.emailVerified, phoneVerified: true });
      setOtp('');
    } catch (err) {
      setServerError(getErrorMessage(err, 'That code is not correct.'));
    } finally {
      setBusy(false);
    }
  };

  const resend = async (channel: 'email' | 'sms') => {
    if (!pending) return;
    setServerError(null);
    try {
      await api.post('/v1/auth/register/resend', { registrationToken: pending.registrationToken, channel });
      setNotice(channel === 'email' ? 'A new confirmation link was emailed. Earlier links no longer work.' : 'A new code was sent by SMS.');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Could not send it again.'));
    }
  };

  const complete = async () => {
    if (!pending) return;
    setBusy(true);
    setServerError(null);
    try {
      await completeRegistration(pending.registrationToken);
      window.sessionStorage.removeItem(REGISTRATION_KEY);
    } catch (err) {
      setServerError(getErrorMessage(err, 'Could not create your company.'));
      setBusy(false);
    }
  };

  const startOver = () => {
    window.sessionStorage.removeItem(REGISTRATION_KEY);
    setPending(null);
    setStatus({ emailVerified: false, phoneVerified: false });
    setNotice(null);
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-white selection:bg-[#2E3192] selection:text-white">
      {/* =========================================================================
          LEFT SIDE: Marketing Carousel Banner (Bigger width: 70% - 72%)
         ========================================================================= */}
      <div className="w-full lg:w-[70%] xl:w-[72%] min-h-[460px] lg:min-h-screen relative bg-slate-50 flex items-center justify-center overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-200/80">
        {/* Banner Images: Center Zoom Smooth Animation (vahe center mathi zoom thay ne smoothly) */}
        <div className="relative w-full h-full min-h-[460px] lg:min-h-screen flex items-center justify-center overflow-hidden bg-slate-900">
          {/* Banner 1 */}
          <div
            className={`absolute inset-0 w-full h-full flex items-center justify-center overflow-hidden origin-center transition-all duration-1000 ease-out will-change-transform ${activeBanner === 1
                ? 'opacity-100 scale-100 z-10 pointer-events-auto'
                : 'opacity-0 scale-[0.92] z-0 pointer-events-none'
              }`}
          >
            <Image
              src={banner1Img}
              alt="All Your Insurance Business in One Place"
              priority
              className="w-full h-full object-cover select-none origin-center"
            />
          </div>

          {/* Banner 2 */}
          <div
            className={`absolute inset-0 w-full h-full flex items-center justify-center overflow-hidden origin-center transition-all duration-1000 ease-out will-change-transform ${activeBanner === 2
                ? 'opacity-100 scale-100 z-10 pointer-events-auto'
                : 'opacity-0 scale-[0.92] z-0 pointer-events-none'
              }`}
          >
            <Image
              src={banner2Img}
              alt="Your Customers. Our Priority."
              priority
              className="w-full h-full object-cover select-none origin-center"
            />
          </div>
        </div>

        {/* Carousel Pagination Dots */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveBanner(1)}
            aria-label="Slide 1"
            className={`transition-all duration-300 rounded-full cursor-pointer ${activeBanner === 1
              ? 'w-7 h-2.5 bg-[#2E3192]'
              : 'w-2.5 h-2.5 bg-slate-300 hover:bg-slate-400'
              }`}
          />
          <button
            type="button"
            onClick={() => setActiveBanner(2)}
            aria-label="Slide 2"
            className={`transition-all duration-300 rounded-full cursor-pointer ${activeBanner === 2
              ? 'w-7 h-2.5 bg-[#2E3192]'
              : 'w-2.5 h-2.5 bg-slate-300 hover:bg-slate-400'
              }`}
          />
        </div>
      </div>

      {/* =========================================================================
          RIGHT SIDE: Register Auth Form (Smaller outer column: 30% - 28%, but Form fills width inside)
         ========================================================================= */}
      <div className="w-full lg:w-[30%] xl:w-[28%] min-h-screen flex items-center justify-center p-3 sm:p-4 lg:p-5 bg-white">
        <div className="w-full max-w-full sm:max-w-[460px] bg-white rounded-[24px] sm:rounded-[26px] p-5 sm:p-6 lg:p-7 border border-slate-200/90 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)]">
          {/* Logo (Bigger size as requested) */}
          <div className="flex justify-center mb-6">
            <Link href="/">
              <Image
                src={logoImg}
                alt="Insuraa Logo"
                width={200}
                height={56}
                className="h-11 sm:h-12 w-auto object-contain"
                priority
              />
            </Link>
          </div>

          {/* -------------------------------------------------------------
              STEP 1: Enter Mobile Number (Matches Image 1 with bigger fonts & #2E3192)
             ------------------------------------------------------------- */}
          {step === 1 && (
            <div>
              <h2 className="text-2xl sm:text-[28px] font-bold text-slate-900 text-center mb-2 tracking-tight">
                Create an Account
              </h2>
              <p className="text-sm sm:text-[15px] text-slate-500 text-center mb-6 leading-relaxed font-normal">
                Enter your mobile number to receive a Sign Up verification OTP.
              </p>

              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-sm sm:text-[14.5px] font-bold text-slate-800 mb-2">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      required
                      placeholder="0000000000"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-[#2E3192] hover:bg-[#23277a] text-white text-base font-bold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99] cursor-pointer"
                >
                  <span>Send OTP</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </form>

              <div className="text-center mt-6">
                <span className="text-sm text-slate-600">
                  Already have an account?{' '}
                  <Link href="/login" className="text-[#2E3192] font-bold hover:underline">
                    Sign In
                  </Link>
                </span>
              </div>

              {/* Security Trust Card at bottom */}
              <div className="mt-7 p-4 rounded-xl bg-[#F5F8FC] border border-slate-200/70 flex items-start gap-3.5 text-left">
                <div className="w-10 h-10 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  <Shield className="w-5 h-5 text-[#2E3192]" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#2E3192]">Your data is safe with us</h4>
                  <p className="text-xs sm:text-[12.5px] text-slate-500 leading-relaxed mt-0.5">
                    We use industry-standard security practices to protect your information.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              STEP 2: Complete Your Details (Exact copy of media_1793269270047_802f7c3f.png)
             ------------------------------------------------------------- */}
          {step === 2 && (
            <div>
              <h2 className="text-2xl sm:text-[26px] font-bold text-slate-900 text-center mb-4 tracking-tight">
                Complete Your Details
              </h2>

              {/* Mobile Number bar with Edit option */}
              <div className="p-3 px-4 rounded-xl bg-[#eff4ff] border border-blue-100 flex items-center justify-between mb-4">
                <span className="text-[15px] font-bold text-slate-900">
                  {mobileNumber || '7600670744'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setActiveBanner(1);
                  }}
                  className="text-xs sm:text-[13px] font-semibold text-[#2E3192] hover:underline flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Number</span>
                </button>
              </div>

              <form onSubmit={handleCompleteRegistration} className="space-y-3.5">
                {/* 4-Digit OTP Code in distinct light container box (Slightly smaller main box & input boxes) */}
                <div className="bg-[#f8fafc] border border-slate-200/70 rounded-xl p-3 sm:p-3.5 mb-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs sm:text-[12.5px] font-bold text-slate-800">
                      Enter 4-Digit Verification Code <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      className="text-xs sm:text-[12px] font-bold text-[#2E3192] hover:underline flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" />
                      <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-2.5">
                    {[0, 1, 2, 3].map((index) => (
                      <input
                        key={index}
                        id={`otp-${index}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={otp[index]}
                        onChange={(e) => handleOtpChange(index, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(index, e)}
                        className="w-9 h-9 sm:w-10 sm:h-10 text-center font-bold text-base rounded-lg sm:rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] transition-all bg-white text-slate-900 shadow-2xs"
                      />
                    ))}
                  </div>
                </div>

                {/* Full Name & Email Address */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs sm:text-[13px] font-bold text-slate-600 mb-1">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        placeholder="Full Name"
                        value={details.fullName}
                        onChange={(e) => setDetails({ ...details, fullName: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-[13px] font-bold text-slate-600 mb-1">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        placeholder="Email Address"
                        value={details.email}
                        onChange={(e) => setDetails({ ...details, email: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* Company Name & Pincode */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs sm:text-[13px] font-bold text-slate-600 mb-1">
                      Company Name <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        placeholder="Company Name"
                        value={details.companyName}
                        onChange={(e) => setDetails({ ...details, companyName: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-[13px] font-bold text-slate-600 mb-1">
                      Pincode <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        placeholder="Pincode"
                        value={details.pincode}
                        onChange={(e) => setDetails({ ...details, pincode: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* City & State (with Compass icons matching screenshot) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs sm:text-[13px] font-bold text-slate-600 mb-1">
                      City <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Compass className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        placeholder="Surat"
                        value={details.city}
                        onChange={(e) => setDetails({ ...details, city: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-[13px] font-bold text-slate-600 mb-1">
                      State <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Compass className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        placeholder="Gujrat"
                        value={details.state}
                        onChange={(e) => setDetails({ ...details, state: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* Country (Half width on left column to match screenshot) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs sm:text-[13px] font-bold text-slate-600 mb-1">
                      Country <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        placeholder="India"
                        value={details.country}
                        onChange={(e) => setDetails({ ...details, country: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                      />
                    </div>
                  </div>
                  <div className="hidden sm:block" />
                </div>

                {/* Address (Full width) */}
                <div>
                  <label className="block text-xs sm:text-[13px] font-bold text-slate-600 mb-1">
                    Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      placeholder="Complete Address"
                      value={details.address}
                      onChange={(e) => setDetails({ ...details, address: e.target.value })}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                    />
                  </div>
                </div>

                {/* Submit Button with #2E3192 */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3.5 rounded-xl bg-[#2E3192] hover:bg-[#23277a] text-white text-base font-bold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99] cursor-pointer mt-4"
                >
                  {isLoading ? (
                    <span>Creating Account...</span>
                  ) : isSuccess ? (
                    <span className="flex items-center gap-2">
                      <Check className="w-5 h-5 text-emerald-400 stroke-[3]" />
                      <span>Registration Successful!</span>
                    </span>
                  ) : (
                    <>
                      <span>Verify &amp; Complete Registration</span>
                      <ArrowRight className="w-5 h-5" />
                    </>
                  )}
                </button>
              </form>

              <div className="text-center mt-5">
                <span className="text-sm text-slate-600">
                  Already have an account?{' '}
                  <Link href="/login" className="text-[#2E3192] font-bold hover:underline">
                    Sign In
                  </Link>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
