/**
 * Account settings: edit profile (name, phone), change password, and show environment info
 * (workspace, role, API endpoint), and the user's signed-in devices. After a password change it
 * stores the new access token the backend returns, because the old one stops working.
 */
'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Settings, User, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import api, { getErrorMessage } from '../../../lib/api';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { DevicesCard } from '../../../components/settings/DevicesCard';
import { InsurersCard } from '../../../components/settings/InsurersCard';

const passwordFormSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

type PasswordFormData = z.infer<typeof passwordFormSchema>;

export default function SettingsPage() {
  const { user, tenant, role, refreshUser, applyTokens } = useAuth();
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileSaving, setProfileSaving] = useState(false);

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPasswordForm,
    formState: { errors: passwordErrors, isSubmitting: passwordSubmitting },
  } = useForm<PasswordFormData>({
    resolver: zodResolver(passwordFormSchema),
  });

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setProfileSaving(true);
      setProfileSuccess(false);
      await api.patch('/v1/auth/me', { name, phone });
      await refreshUser();
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to update profile:', err);
      alert('Failed to update profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const onPasswordSubmit = async (data: PasswordFormData) => {
    try {
      setPasswordError(null);
      setPasswordSuccess(false);
      const res = await api.post('/v1/auth/change-password', data);
      // The backend ends every other session; keep this one with the new tokens it returns.
      applyTokens(res.data.data.tokens);
      setPasswordSuccess(true);
      resetPasswordForm();
      setTimeout(() => setPasswordSuccess(false), 3000);
    } catch (err: unknown) {
      setPasswordError(getErrorMessage(err, 'Failed to change password. Verify your current password.'));
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-primary-600" />
          <span>Account Settings</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Manage your personal details, credentials, and application preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center space-x-2">
              <User className="w-4 h-4 text-primary-600" />
              <span>Personal Information</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {profileSuccess && (
              <div className="mb-4 flex items-center space-x-2 p-2.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs">
                <CheckCircle2 className="w-4 h-4" />
                <span>Profile updated successfully!</span>
              </div>
            )}

            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <Input
                label="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="John Doe"
              />

              <Input
                label="Email Address"
                value={user?.email || ''}
                disabled
                helperText="Email cannot be changed directly."
              />

              <Input
                label="Phone Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 9876543210"
              />

              <div className="pt-2">
                <Button type="submit" variant="primary" size="md" isLoading={profileSaving}>
                  Update Profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Change Password Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center space-x-2">
              <Lock className="w-4 h-4 text-primary-600" />
              <span>Change Password</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {passwordSuccess && (
              <div className="mb-4 flex items-center space-x-2 p-2.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs">
                <CheckCircle2 className="w-4 h-4" />
                <span>Password changed successfully!</span>
              </div>
            )}

            {passwordError && (
              <div className="mb-4 flex items-center space-x-2 p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs">
                <AlertCircle className="w-4 h-4" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handlePasswordSubmit(onPasswordSubmit)} className="space-y-4">
              <Input
                label="Current Password"
                type="password"
                placeholder="••••••••"
                error={passwordErrors.currentPassword?.message}
                {...registerPassword('currentPassword')}
              />

              <Input
                label="New Password"
                type="password"
                placeholder="At least 8 characters"
                error={passwordErrors.newPassword?.message}
                {...registerPassword('newPassword')}
              />

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={passwordSubmitting}
                >
                  Change Password
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* System Information Card */}
      <Card className="p-6 bg-slate-50/50">
        <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-3">
          Insuraa Lite System Information
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="text-slate-400">Environment</p>
            <p className="font-semibold text-slate-800">Development</p>
          </div>
          <div>
            <p className="text-slate-400">Version</p>
            <p className="font-semibold text-slate-800">v1.0.0-lite</p>
          </div>
          <div>
            <p className="text-slate-400">Workspace / Role</p>
            <p className="font-semibold text-slate-800 capitalize">{tenant?.name} · {role}</p>
          </div>
          <div>
            <p className="text-slate-400">API Endpoint</p>
            <p className="font-semibold text-slate-800">
              {process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'}
            </p>
          </div>
        </div>
      </Card>

      <DevicesCard />

      <InsurersCard />
    </div>
  );
}
