/**
 * Login page for client admins and staff.
 *
 * Step 1: email + password (AuthContext.login). Users with one workspace go straight in.
 * Step 2, only for people who work for several companies (e.g. an agent of two agencies): "Which
 * company would you like to continue with?" - pick one, then Proceed (double-click also works); it calls
 * AuthContext.selectTenant with the short-lived selection token from step 1. A new browser tab of a
 * signed-in user lands here with that picker already filled (from the refresh cookie).
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Building2, ChevronRight, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { getErrorCode, getErrorMessage } from '../../../lib/api';
import { Workspace } from '../../../types';
import { loginSchema, LoginFormData } from '../../../lib/validation';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { AuthBrand } from '../../../components/layout/AuthShell';

export default function LoginPage() {
  const { login, selectTenant, pendingSelection } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ selectionToken: string; workspaces: Workspace[] } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [entering, setEntering] = useState<string | null>(null);

  // A new tab of a signed-in user with several workspaces: offer the picker without a password.
  useEffect(() => {
    if (pendingSelection) setPicker(pendingSelection);
  }, [pendingSelection]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    try {
      setServerError(null);
      const result = await login(data);
      if (result.next === 'select_tenant') {
        setPicker(result);
        setChosen(result.workspaces.length === 1 ? result.workspaces[0].tenantId : null);
      }
    } catch (err: unknown) {
      // An account that belongs to no company (e.g. an agent not invited yet, or deactivated everywhere).
      if (getErrorCode(err) === 'NO_WORKSPACE') setServerError('Your account is not linked to any company yet. Ask the company administrator to invite you (or to reactivate your access), then sign in again.');
      else setServerError(getErrorMessage(err, 'Invalid email or password. Please try again.'));
    }
  };

  const choose = async (tenantId: string | null) => {
    if (!picker || !tenantId) return;
    try {
      setServerError(null);
      setEntering(tenantId);
      await selectTenant(picker.selectionToken, tenantId);
    } catch (err: unknown) {
      setServerError(getErrorMessage(err, 'Could not open this workspace.'));
      setEntering(null);
    }
  };

  return (
    <div className="w-full flex justify-center">
      <div className="w-full max-w-md space-y-8 ins-auth-card">
        {/* Header */}
        <div className="text-center space-y-2">
          <AuthBrand />
          <h2 className="text-[26px] font-semibold tracking-tight text-slate-900">{picker ? 'Choose a company' : 'Welcome Back'}</h2>
          <p className="text-[13px] text-slate-500">
            {picker ? 'Which company would you like to continue with?' : 'Sign in to your Insuraa account'}
          </p>
        </div>

        {/* Server Error Alert */}
        {serverError && (
          <div className="flex items-center space-x-2 p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        {picker ? (
          <div className="space-y-2" data-testid="workspace-picker" role="radiogroup" aria-label="Companies">
            {picker.workspaces.map((w) => (
              <button
                key={w.tenantId}
                type="button"
                role="radio"
                aria-checked={chosen === w.tenantId}
                disabled={!!entering}
                onClick={() => setChosen(w.tenantId)}
                onDoubleClick={() => choose(w.tenantId)}
                className={`w-full flex items-center justify-between p-3 rounded-lg border text-left disabled:opacity-60 ${chosen === w.tenantId ? 'border-primary-500 bg-primary-50/60 ring-2 ring-primary-500/20' : 'border-slate-200 hover:border-primary-400 hover:bg-primary-50/40'}`}
              >
                <span className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-lg bg-primary-50 text-primary-600 flex items-center justify-center"><Building2 className="w-4 h-4" /></span>
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{w.name}</span>
                    <span className="block text-[12px] text-slate-500 capitalize">{w.role}{w.lifecycleState === 'PROVISIONING' ? ' · being prepared' : w.lifecycleState === 'TRIAL_EXPIRING' ? ' · trial ends soon' : ''}</span>
                  </span>
                </span>
                <ChevronRight className={entering === w.tenantId ? 'w-4 h-4 text-primary-600 animate-pulse' : chosen === w.tenantId ? 'w-4 h-4 text-primary-600' : 'w-4 h-4 text-slate-400'} />
              </button>
            ))}
            <Button type="button" className="w-full mt-2" disabled={!chosen} isLoading={!!entering} onClick={() => choose(chosen)}>Proceed</Button>
            <button type="button" onClick={() => setPicker(null)} className="w-full text-xs text-slate-500 hover:text-slate-700 pt-2">
              Use a different account
            </button>
          </div>
        ) : (
          <>
        {/* Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Email Address *" icon={Mail}
            type="email"
            placeholder="agent@insuraa.com"
            error={errors.email?.message}
            {...register('email')}
          />

          <Input
            label="Password *" icon={Lock}
            type="password"
            placeholder="••••••••"
            error={errors.password?.message}
            {...register('password')}
          />

          <div className="flex justify-end text-xs">
            <Link href="/forgot-password" className="whitespace-nowrap font-semibold text-primary-600 hover:text-primary-700">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" variant="primary" size="md" isLoading={isSubmitting} className="w-full">
            Sign In to Dashboard
          </Button>

          <p className="text-center text-xs text-slate-400">Signed in per device; each tab keeps its own workspace.</p>
        </form>


          </>
        )}

        {/* Footer */}
        <div className="text-center text-xs text-slate-500">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="font-semibold text-primary-600 hover:text-primary-700">
            Sign up now
          </Link>
          <p className="mt-2">
            Insurance customer?{' '}
            <Link href="/customer/login" className="font-semibold text-primary-600 hover:text-primary-700">
              Customer sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

