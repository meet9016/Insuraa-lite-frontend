/**
 * Modal shown on the public home page when a logged-out visitor clicks a pricing plan CTA.
 * Collects the exact same fields as /register (validated with registerSchema + pincode auto-fill)
 * before redirecting to Razorpay checkout. Passwords are never placed in checkout URLs.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, FileText, Lock, Mail, MapPin, Phone, ShieldCheck, User, X } from 'lucide-react';
import api from '../../lib/api';
import { registerSchema, RegisterFormData } from '../../lib/validation';
import { Input } from '../ui/Input';

export const PENDING_CHECKOUT_KEY = 'insuraa_pending_checkout';

export interface SelectedPlanInfo {
  id: 'starter' | 'basic';
  name: string;
  priceInRupees: number;
  priceDisplay: string;
  periodLabel: string;
}

interface CheckoutRegistrationModalProps {
  plan: SelectedPlanInfo | null;
  submitting: boolean;
  onClose: () => void;
  onProceed: (data: RegisterFormData) => void;
}

export function CheckoutRegistrationModal({
  plan,
  submitting,
  onClose,
  onProceed,
}: CheckoutRegistrationModalProps) {
  const [pinHint, setPinHint] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      companyName: '',
      phone: '',
      gstNumber: '',
      address: { line1: '', line2: '', pincode: '', city: '', state: '' },
    },
  });

  // Restore non-password fields when reopening the modal in the same session
  useEffect(() => {
    if (!plan || typeof window === 'undefined') return;
    try {
      const saved = window.sessionStorage.getItem(PENDING_CHECKOUT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<RegisterFormData>;
        reset({
          fullName: parsed.fullName || '',
          email: parsed.email || '',
          password: '',
          companyName: parsed.companyName || '',
          phone: parsed.phone || '',
          gstNumber: parsed.gstNumber || '',
          address: {
            line1: parsed.address?.line1 || '',
            line2: parsed.address?.line2 || '',
            pincode: parsed.address?.pincode || '',
            city: parsed.address?.city || '',
            state: parsed.address?.state || '',
          },
        });
      }
    } catch {
      // Ignore corrupt sessionStorage
    }
  }, [plan, reset]);

  // Close on Escape
  useEffect(() => {
    if (!plan) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [plan, submitting, onClose]);

  // Pincode -> city/state suggestions (same API as /register)
  const pincode = watch('address.pincode');
  useEffect(() => {
    if (!plan) return;
    if (!/^[1-9][0-9]{5}$/.test(pincode ?? '')) {
      setPinHint(null);
      return;
    }
    let cancelled = false;
    api
      .get(`/v1/auth/register/pincode/${pincode}`)
      .then((res) => {
        if (cancelled) return;
        const info = res.data.data as { city: string; state: string; places: { name: string }[] };
        setValue('address.city', info.city, { shouldValidate: true });
        setValue('address.state', info.state, { shouldValidate: true });
        setPinHint(
          `${info.places.slice(0, 3).map((p) => p.name).join(', ')}${info.places.length > 3 ? '…' : ''}`
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setPinHint(
            err?.response?.status === 404
              ? 'This pincode was not found.'
              : 'Pincode lookup unavailable: enter the city and state.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [plan, pincode, setValue]);

  if (!plan) return null;

  const submitForm = (data: RegisterFormData) => {
    try {
      // Persist only non-sensitive billing/registration fields (never password)
      const { password: _omit, ...safeData } = data;
      window.sessionStorage.setItem(PENDING_CHECKOUT_KEY, JSON.stringify(safeData));
    } catch {
      // Ignore storage quota errors
    }
    onProceed(data);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-register-title"
    >
      <div className="relative bg-white rounded-[24px] p-5 sm:p-7 max-w-2xl w-full shadow-2xl border border-slate-200/80 my-6 max-h-[92vh] overflow-y-auto text-left">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors disabled:opacity-50"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="pr-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--mkt-indigo-50)] border border-[var(--mkt-indigo-100)] text-[rgb(var(--mkt-navy))] text-[11px] font-bold uppercase tracking-wider">
            <span>{plan.name} Plan</span>
            <span>·</span>
            <span>
              {plan.priceDisplay} {plan.periodLabel}
            </span>
          </div>
          <h3 id="checkout-register-title" className="text-xl sm:text-2xl font-bold text-slate-900 mt-3">
            Enter your account details
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-500 mt-1">
            Fill in your registration details below to proceed to secure Razorpay payment.
          </p>
        </div>

        {/* Registration Form (matches /register fields & validation) */}
        <form onSubmit={handleSubmit(submitForm)} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name *"
              icon={User}
              placeholder="Asha Shah"
              error={errors.fullName?.message}
              {...register('fullName')}
            />
            <Input
              label="Company Name *"
              icon={Building2}
              placeholder="Shah Insurance Brokers"
              error={errors.companyName?.message}
              {...register('companyName')}
            />
            <Input
              label="Email *"
              icon={Mail}
              type="email"
              placeholder="you@company.in"
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Mobile Number *"
              icon={Phone}
              type="tel"
              format="mobile"
              placeholder="9876543210"
              error={errors.phone?.message}
              {...register('phone')}
            />
            <Input
              label="Password *"
              icon={Lock}
              type="password"
              placeholder="At least 8 characters"
              error={errors.password?.message}
              {...register('password')}
            />
            <Input
              label="GST Number"
              optional
              icon={FileText}
              placeholder="27ABCDE1234F1Z5"
              error={errors.gstNumber?.message}
              {...register('gstNumber')}
            />
          </div>

          <Input
            label="Company Address *"
            icon={MapPin}
            placeholder="Building, street"
            error={errors.address?.line1?.message}
            {...register('address.line1')}
          />
          <Input
            label="Address Line 2"
            optional
            placeholder="Area, landmark"
            error={errors.address?.line2?.message}
            {...register('address.line2')}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Pincode *"
              icon={MapPin}
              format="pincode"
              placeholder="400001"
              error={errors.address?.pincode?.message}
              helperText={pinHint ?? undefined}
              {...register('address.pincode')}
            />
            <Input
              label="City *"
              error={errors.address?.city?.message}
              {...register('address.city')}
            />
            <Input
              label="State *"
              error={errors.address?.state?.message}
              {...register('address.state')}
            />
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100">
            <p className="flex items-center gap-1.5 text-[11.5px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Secured by Razorpay · Password is never shared with payment link.</span>
            </p>
            <div className="flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl ins-force-light bg-[#27469f] hover:bg-[#1e3884] text-white text-xs sm:text-sm font-bold shadow-sm transition-all disabled:opacity-70 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {submitting ? 'Opening Payment...' : `Proceed to Payment — ${plan.priceDisplay}`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
