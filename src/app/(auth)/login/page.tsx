/**
 * Login page for client admins and staff.
 *
 * Step 1: email + password (AuthContext.login). Users with one workspace go straight in.
 * Step 2, only for people who work for several clients: a workspace picker that calls
 * AuthContext.selectTenant with the short-lived selection token from step 1. A new browser tab of a
 * signed-in user lands here with that picker already filled (from the refresh cookie).
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Shield, AlertCircle, Building2, ChevronRight } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { getErrorMessage } from '../../../lib/api';
import { Workspace } from '../../../types';
import { loginSchema, LoginFormData } from '../../../lib/validation';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';

export default function LoginPage() {
  const { login, selectTenant, pendingSelection } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ selectionToken: string; workspaces: Workspace[] } | null>(null);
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
      if (result.next === 'select_tenant') setPicker(result);
    } catch (err: unknown) {
      setServerError(getErrorMessage(err, 'Invalid email or password. Please try again.'));
    }
  };

  const choose = async (tenantId: string) => {
    if (!picker) return;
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
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-8 bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex w-12 h-12 rounded-xl bg-primary-600 text-white items-center justify-center shadow-md shadow-primary-500/20 mb-2">
            <Shield className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{picker ? 'Choose a workspace' : 'Welcome Back'}</h2>
          <p className="text-xs text-slate-500">
            {picker ? 'You work for more than one company. Which one do you want to open?' : 'Sign in to your Insuraa account'}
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
          <div className="space-y-2" data-testid="workspace-picker">
            {picker.workspaces.map((w) => (
              <button
                key={w.tenantId}
                type="button"
                disabled={!!entering}
                onClick={() => choose(w.tenantId)}
                className="w-full flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:border-primary-400 hover:bg-primary-50/40 text-left disabled:opacity-60"
              >
                <span className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-lg bg-primary-50 text-primary-600 flex items-center justify-center"><Building2 className="w-4 h-4" /></span>
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{w.name}</span>
                    <span className="block text-[11px] text-slate-500 capitalize">{w.role}{w.lifecycleState === 'PROVISIONING' ? ' · being prepared' : w.lifecycleState === 'TRIAL_EXPIRING' ? ' · trial ends soon' : ''}</span>
                  </span>
                </span>
                <ChevronRight className={entering === w.tenantId ? 'w-4 h-4 text-primary-600 animate-pulse' : 'w-4 h-4 text-slate-400'} />
              </button>
            ))}
            <button type="button" onClick={() => setPicker(null)} className="w-full text-xs text-slate-500 hover:text-slate-700 pt-2">
              Use a different account
            </button>
          </div>
        ) : (
          <>
        {/* Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            placeholder="agent@insuraa.com"
            error={errors.email?.message}
            {...register('email')}
          />

          <Input
            label="Password"
            type="password"
            placeholder="••••••••"
            error={errors.password?.message}
            {...register('password')}
          />

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Signed in per device; each tab keeps its own workspace.</span>
            <Link href="/forgot-password" className="font-semibold text-primary-600 hover:text-primary-700">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" variant="primary" size="md" isLoading={isSubmitting} className="w-full">
            Sign In to Dashboard
          </Button>
        </form>


          </>
        )}

        {/* Footer */}
        <div className="text-center text-xs text-slate-500">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="font-semibold text-primary-600 hover:text-primary-700">
            Sign up now
          </Link>
        </div>
      </div>
    </div>
  );
}

