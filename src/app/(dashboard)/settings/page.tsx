/**
 * Account settings: edit profile (name, phone) and change password (current, new, confirm).
 * Members with storage.manage also see the agency's Google Drive storage (GoogleDriveCard).
 * After a password change it stores the new access token the backend returns, because the old one
 * stops working; the backend signs out the user's other devices.
 */
'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FIELD_FORMATS } from '../../../lib/validation';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Settings, User, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import api, { getErrorMessage } from '../../../lib/api';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { GoogleDriveCard } from '../../../components/settings/GoogleDriveCard';

const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128, 'New password must be at most 128 characters'),
    confirmPassword: z.string().min(1, 'Confirm the new password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ['confirmPassword'], message: 'The two new passwords do not match' })
  .refine((d) => d.newPassword !== d.currentPassword, { path: ['newPassword'], message: 'Choose a password different from the current one' });

type PasswordFormData = z.infer<typeof passwordFormSchema>;

export default function SettingsPage() {
  const { user, refreshUser, applyTokens, can } = useAuth();
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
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
    // An older number that isn't changed is left alone.
    const phoneChanged = phone.trim() !== (user?.phone ?? '');
    if (phoneChanged && phone.trim() && !FIELD_FORMATS.mobile.valid(phone)) {
      setProfileError(FIELD_FORMATS.mobile.message);
      return;
    }
    try {
      setProfileSaving(true);
      setProfileSuccess(false);
      setProfileError(null);
      await api.patch('/v1/auth/me', { name, ...(phoneChanged ? { phone: phone.trim() } : {}) });
      await refreshUser();
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    } catch (err) {
      setProfileError(getErrorMessage(err, 'Could not save your details. Please try again.'));
    } finally {
      setProfileSaving(false);
    }
  };

  const onPasswordSubmit = async (data: PasswordFormData) => {
    try {
      setPasswordError(null);
      setPasswordSuccess(false);
      const res = await api.post('/v1/auth/change-password', { currentPassword: data.currentPassword, newPassword: data.newPassword });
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
    <div className="space-y-6">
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
            {profileError && (
              <div role="alert" className="mb-4 flex items-center space-x-2 p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}

            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <Input
                label="Full Name"
                required
                minLength={2}
                maxLength={100}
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
                format="mobile"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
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
                <span>Password changed. Your other devices were signed out.</span>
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
                label="Current Password *"
                type="password"
                placeholder="••••••••"
                error={passwordErrors.currentPassword?.message}
                {...registerPassword('currentPassword')}
              />

              <Input
                label="New Password *"
                type="password"
                placeholder="At least 8 characters"
                error={passwordErrors.newPassword?.message}
                {...registerPassword('newPassword')}
              />

              <Input
                label="Confirm New Password *"
                type="password"
                placeholder="Type the new password again"
                error={passwordErrors.confirmPassword?.message}
                {...registerPassword('confirmPassword')}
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

      {can('storage.manage') && <GoogleDriveCard />}
    </div>
  );
}
