'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Users,
  IndianRupee,
  Clock,
  Plus,
  ArrowRight,
  Shield,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../lib/api';
import { DashboardMetrics, Policy } from '../../../types';
import { StatCard } from '../../../components/ui/StatCard';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/Card';
import { StatusBadge } from '../../../components/ui/Badge';
import { formatCurrency, formatDate } from '../../../lib/utils';

export default function DashboardPage() {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const res = await api.get('/v1/dashboard/metrics');
        if (res.data.success) {
          setMetrics(res.data.data);
        }
      } catch (err) {
        console.error('Failed to load metrics:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMetrics();
  }, []);

  return (
    <div className="space-y-6">
      {/* Top Banner / Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-gradient-to-r from-primary-600 via-primary-700 to-sky-700 rounded-2xl p-6 text-white shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span className="text-xs font-medium text-primary-100 uppercase tracking-wider">
              Insurance Workspace
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Hello, {user?.name || 'Agent'} 👋
          </h1>
          <p className="text-xs text-primary-100 max-w-xl">
            Here is your agency overview. Track ongoing policies, client portfolios, and renewal alerts in one place.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/policies/new"
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-white text-primary-700 hover:bg-primary-50 text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Policy</span>
          </Link>
          <Link
            href="/customers/new"
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-primary-800/80 hover:bg-primary-800 text-white text-xs font-semibold border border-primary-500/50 transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            <span>New Customer</span>
          </Link>
        </div>
      </div>

      {/* Metrics Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Policies"
          value={loading ? '...' : metrics?.totalPolicies ?? 0}
          subtitle={`${metrics?.activePolicies ?? 0} active policies`}
          icon={<ShieldCheck className="w-5 h-5" />}
          iconBgColor="bg-blue-50 text-blue-600"
          trend={{ value: '12% MoM', isPositive: true }}
        />

        <StatCard
          title="Booked Premium"
          value={loading ? '...' : formatCurrency(metrics?.totalPremiumAmount ?? 0)}
          subtitle="Total active sum"
          icon={<IndianRupee className="w-5 h-5" />}
          iconBgColor="bg-emerald-50 text-emerald-600"
          trend={{ value: '8.4%', isPositive: true }}
        />

        <StatCard
          title="Total Clients"
          value={loading ? '...' : metrics?.totalCustomers ?? 0}
          subtitle="Registered profiles"
          icon={<Users className="w-5 h-5" />}
          iconBgColor="bg-violet-50 text-violet-600"
        />

        <StatCard
          title="Renewals Due (30d)"
          value={loading ? '...' : metrics?.upcomingRenewalsCount ?? 0}
          subtitle="Attention needed"
          icon={<AlertCircle className="w-5 h-5" />}
          iconBgColor="bg-amber-50 text-amber-600"
        />
      </div>

      {/* Two Column Grid: Distribution & Quick Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Policy Distribution */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base flex items-center space-x-2">
              <Shield className="w-4 h-4 text-primary-600" />
              <span>Policy Categories</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-3">
            {metrics?.policyTypeDistribution && metrics.policyTypeDistribution.length > 0 ? (
              metrics.policyTypeDistribution.map((item) => (
                <div key={item.type} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-medium text-slate-700">{item.type}</span>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-slate-900">{item.count}</span>
                    <span className="text-[10px] text-slate-400">policies</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 text-center py-6">
                No policy distribution data yet.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Recent Policies Table */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center space-x-2">
              <Clock className="w-4 h-4 text-primary-600" />
              <span>Recent Policies</span>
            </CardTitle>
            <Link
              href="/policies"
              className="text-xs font-semibold text-primary-600 hover:text-primary-700 inline-flex items-center space-x-1"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/75 text-slate-500 font-semibold border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Policy #</th>
                    <th className="py-3 px-4">Insurer / Plan</th>
                    <th className="py-3 px-4">Premium</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Expiry Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics?.recentPolicies && metrics.recentPolicies.length > 0 ? (
                    (metrics.recentPolicies as Policy[]).map((policy) => (
                      <tr key={policy._id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-mono font-medium text-slate-900">
                          {policy.policyNumber}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{policy.insurerName}</p>
                          <p className="text-[11px] text-slate-400">{policy.planName}</p>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {formatCurrency(policy.premiumAmount)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={policy.status} />
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {formatDate(policy.endDate)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No policies created yet. Click{' '}
                        <Link href="/policies/new" className="text-primary-600 font-semibold underline">
                          Add Policy
                        </Link>{' '}
                        to get started.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
