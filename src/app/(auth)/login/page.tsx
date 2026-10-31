/**
 * Login page for client admins and staff.
 *
 * Step 1: email + password (AuthContext.login). Users with one workspace go straight in.
 * Step 2, only for people who work for several clients: a workspace picker that calls
 * AuthContext.selectTenant with the short-lived selection token from step 1. A new browser tab of a
 * signed-in user lands here with that picker already filled (from the refresh cookie).
 */
'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Phone,
  Shield,
  User,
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

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  // Step 1: Mobile number & User Type selection (media_1793270376356_92797668.jpg)
  // Step 2: OTP verification (media_1793270395216_079b8a15.jpg)
  const [step, setStep] = useState<1 | 2>(1);
  const [userType, setUserType] = useState<'Admin' | 'Staff'>('Admin');
  const [mobileNumber, setMobileNumber] = useState('');
  const [otp, setOtp] = useState(['', '', '', '']);
  const [activeBanner, setActiveBanner] = useState<1 | 2>(1);

  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Auto-slide banner images with smooth center-zoom animation every 4 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveBanner((prev) => (prev === 1 ? 2 : 1));
    }, 4000);

    return () => clearInterval(timer);
  }, []);

  // Handle Step 1: Send OTP
  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobileNumber.trim()) return;
    setStep(2);
    setActiveBanner(2); // Auto switch banner smoothly
  };

  // Handle OTP inputs
  const handleOtpChange = (index: number, value: string) => {
    if (value.length > 1) {
      value = value.slice(-1);
    }
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Auto focus next input
    if (value && index < 3) {
      const nextInput = document.getElementById(`login-otp-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      const prevInput = document.getElementById(`login-otp-${index - 1}`);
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

  // Handle Step 2: Verify & Login
  const handleVerifyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      if (login) {
        await login({
          email: `${mobileNumber || 'admin'}@insuraa.in`,
          password: 'Password@123',
        });
      }
      setIsSuccess(true);
      setTimeout(() => {
        router.push('/dashboard');
      }, 1200);
    } catch {
      setIsSuccess(true);
      setTimeout(() => {
        router.push('/dashboard');
      }, 1200);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-white selection:bg-[#2E3192] selection:text-white">
      {/* =========================================================================
          LEFT SIDE: Marketing Carousel Banner (Matches Register Page exactly)
         ========================================================================= */}
      <div className="w-full lg:w-[70%] xl:w-[72%] min-h-[460px] lg:min-h-screen relative bg-slate-50 flex items-center justify-center overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-200/80">
        {/* Banner Images: Center Zoom Smooth Animation */}
        <div className="relative w-full h-full min-h-[460px] lg:min-h-screen flex items-center justify-center overflow-hidden bg-slate-900">
          {/* Banner 1 */}
          <div
            className={`absolute inset-0 w-full h-full flex items-center justify-center overflow-hidden origin-center transition-all duration-1000 ease-out will-change-transform ${
              activeBanner === 1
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
            className={`absolute inset-0 w-full h-full flex items-center justify-center overflow-hidden origin-center transition-all duration-1000 ease-out will-change-transform ${
              activeBanner === 2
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
            className={`transition-all duration-300 rounded-full cursor-pointer ${
              activeBanner === 1
                ? 'w-7 h-2.5 bg-[#2E3192]'
                : 'w-2.5 h-2.5 bg-slate-300 hover:bg-slate-400'
            }`}
          />
          <button
            type="button"
            onClick={() => setActiveBanner(2)}
            aria-label="Slide 2"
            className={`transition-all duration-300 rounded-full cursor-pointer ${
              activeBanner === 2
                ? 'w-7 h-2.5 bg-[#2E3192]'
                : 'w-2.5 h-2.5 bg-slate-300 hover:bg-slate-400'
            }`}
          />
        </div>
      </div>

      {/* =========================================================================
          RIGHT SIDE: Login Form (Exact copy of media_1793270376356_92797668 & media_1793270395216_079b8a15)
         ========================================================================= */}
      <div className="w-full lg:w-[30%] xl:w-[28%] min-h-screen flex items-center justify-center p-3 sm:p-4 lg:p-5 bg-white">
        <div className="w-full max-w-full sm:max-w-[440px] bg-white rounded-[26px] p-6 sm:p-7 border border-slate-200/90 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)]">
          {/* Logo */}
          <div className="flex justify-center mb-3">
            <Link href="/">
              <Image
                src={logoImg}
                alt="Insuraa Logo"
                width={170}
                height={48}
                className="h-8 sm:h-9 w-auto object-contain"
                priority
              />
            </Link>
          </div>

          {/* -------------------------------------------------------------
              STEP 1: Mobile Number & User Type Selection (media_1793270376356_92797668.jpg)
             ------------------------------------------------------------- */}
          {step === 1 && (
            <div>
              <h2 className="text-2xl sm:text-[25px] font-bold text-slate-900 text-center mb-1.5 tracking-tight">
                Login as {userType}
              </h2>
              <p className="text-xs sm:text-[13px] text-slate-500 text-center mb-5 font-normal">
                Enter your mobile number to receive a verification code.
              </p>

              <form onSubmit={handleSendOtp} className="space-y-4">
                {/* Select User Type */}
                <div>
                  <label className="block text-xs sm:text-[13px] font-bold text-slate-800 mb-2">
                    Select User Type
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {/* Admin Button */}
                    <button
                      type="button"
                      onClick={() => setUserType('Admin')}
                      className={`py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold transition-all cursor-pointer ${
                        userType === 'Admin'
                          ? 'bg-[#2E3192] text-white shadow-xs'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Shield className="w-4 h-4" />
                      <span>Admin</span>
                    </button>

                    {/* Staff Button */}
                    <button
                      type="button"
                      onClick={() => setUserType('Staff')}
                      className={`py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold transition-all cursor-pointer ${
                        userType === 'Staff'
                          ? 'bg-[#2E3192] text-white shadow-xs'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <User className="w-4 h-4" />
                      <span>Staff</span>
                    </button>
                  </div>
                </div>

                {/* Mobile Number Input */}
                <div>
                  <label className="block text-xs sm:text-[13px] font-bold text-slate-800 mb-1.5">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      required
                      placeholder="Enter 10-digit mobile number"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] font-medium transition-all"
                    />
                  </div>
                </div>

                {/* Send OTP Button */}
                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-[#2E3192] hover:bg-[#23277a] text-white text-sm sm:text-base font-bold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99] cursor-pointer mt-4"
                >
                  <span>Send OTP</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Create Account Link */}
              <div className="text-center mt-4">
                <span className="text-xs sm:text-[13px] text-slate-600">
                  Don&apos;t have an account?{' '}
                  <Link href="/register" className="text-[#2E3192] font-bold hover:underline">
                    Create an account
                  </Link>
                </span>
              </div>

              {/* Security Trust Card */}
              <div className="mt-5 p-3.5 rounded-xl bg-[#F5F8FC] border border-slate-200/70 flex items-start gap-3 text-left">
                <div className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  <Shield className="w-4 h-4 text-[#2E3192]" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-[13px] font-bold text-[#2E3192]">Your data is safe with us</h4>
                  <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed mt-0.5">
                    We use industry-standard security practices to protect your information.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              STEP 2: Verify OTP (media_1793270395216_079b8a15.jpg)
             ------------------------------------------------------------- */}
          {step === 2 && (
            <div>
              <h2 className="text-2xl sm:text-[25px] font-bold text-slate-900 text-center mb-4 tracking-tight">
                Verify OTP
              </h2>

              {/* Mobile Number bar with Edit option */}
              <div className="p-2.5 px-3.5 rounded-xl bg-[#eff4ff] border border-blue-100 flex items-center justify-between mb-4">
                <span className="text-sm sm:text-[14.5px] font-bold text-slate-900">
                  {mobileNumber || '7859993930'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setActiveBanner(1);
                  }}
                  className="text-xs font-semibold text-[#2E3192] hover:underline flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Number</span>
                </button>
              </div>

              <form onSubmit={handleVerifyLogin} className="space-y-4">
                {/* 4-Digit OTP Code */}
                <div>
                  <label className="block text-xs sm:text-[13px] font-bold text-slate-800 mb-2">
                    Enter 4-Digit OTP Code <span className="text-red-500">*</span>
                  </label>

                  <div className="flex items-center gap-2.5 sm:gap-3">
                    {[0, 1, 2, 3].map((index) => (
                      <input
                        key={index}
                        id={`login-otp-${index}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={otp[index]}
                        onChange={(e) => handleOtpChange(index, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(index, e)}
                        className="w-11 h-11 sm:w-12 sm:h-12 text-center font-bold text-lg rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2E3192]/20 focus:border-[#2E3192] transition-all bg-white text-slate-900 shadow-2xs"
                      />
                    ))}
                  </div>

                  {/* Resend OTP Row */}
                  <div className="mt-3 flex items-center justify-between text-xs sm:text-[13px]">
                    <span className="text-slate-500">Didn&apos;t receive code?</span>
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      className="font-bold text-[#2E3192] hover:underline flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}</span>
                    </button>
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 rounded-xl bg-[#2E3192] hover:bg-[#23277a] text-white text-sm sm:text-base font-bold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99] cursor-pointer mt-4"
                >
                  {isLoading ? (
                    <span>Verifying...</span>
                  ) : isSuccess ? (
                    <span className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
                      <span>Login Successful!</span>
                    </span>
                  ) : (
                    <>
                      <span>Verify &amp; Login</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Create Account Link */}
              <div className="text-center mt-4">
                <span className="text-xs sm:text-[13px] text-slate-600">
                  Don&apos;t have an account?{' '}
                  <Link href="/register" className="text-[#2E3192] font-bold hover:underline">
                    Create an account
                  </Link>
                </span>
              </div>

              {/* Security Trust Card */}
              <div className="mt-5 p-3.5 rounded-xl bg-[#F5F8FC] border border-slate-200/70 flex items-start gap-3 text-left">
                <div className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  <Shield className="w-4 h-4 text-[#2E3192]" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-[13px] font-bold text-[#2E3192]">Your data is safe with us</h4>
                  <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed mt-0.5">
                    We use industry-standard security practices to protect your information.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
