'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Plus,
  Search,
  Filter,
  Trash2,
  Calendar,
  IndianRupee,
  RefreshCw,
} from 'lucide-react';
import api from '../../../lib/api';
import { Policy } from '../../../types';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/Badge';
import { formatCurrency, formatDate } from '../../../lib/utils';

export default function PoliciesPage() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const fetchPolicies = useCallback(async () => {
    try {
      setLoading(true);
      const params: Record<string, string> = {};
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (typeFilter) params.policyType = typeFilter;

      const res = await api.get('/v1/policies', { params });
      if (res.data.success) {
        setPolicies(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch policies:', err);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, typeFilter]);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this policy?')) return;
    try {
      await api.delete(`/v1/policies/${id}`);
      setPolicies((prev) => prev.filter((p) => p._id !== id));
    } catch (err) {
      console.error('Failed to delete policy:', err);
      alert('Could not delete policy. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center space-x-2">
            <ShieldCheck className="w-6 h-6 text-primary-600" />
            <span>Insurance Policies</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage client policies, renewals, and coverage amounts.
          </p>
        </div>

        <Link href="/policies/new">
          <Button variant="primary" size="md" className="space-x-1.5 shadow-sm">
            <Plus className="w-4 h-4" />
            <span>Create New Policy</span>
          </Button>
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by policy number, insurer, plan name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            >
              <option value="">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Expiring Soon">Expiring Soon</option>
              <option value="Expired">Expired</option>
              <option value="Pending">Pending</option>
              <option value="Cancelled">Cancelled</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            >
              <option value="">All Types</option>
              <option value="Health">Health</option>
              <option value="Motor">Motor</option>
              <option value="Life">Life</option>
              <option value="Term Life">Term Life</option>
              <option value="Travel">Travel</option>
              <option value="Home">Home</option>
              <option value="Commercial">Commercial</option>
            </select>

            <button
              onClick={() => fetchPolicies()}
              className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </Card>

      {/* Policies Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
                <tr>
                  <th className="py-3.5 px-4">Policy #</th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Insurer / Plan</th>
                  <th className="py-3.5 px-4">Premium</th>
                  <th className="py-3.5 px-4">Coverage</th>
                  <th className="py-3.5 px-4">Expiry Date</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      Loading policies...
                    </td>
                  </tr>
                ) : policies.length > 0 ? (
                  policies.map((p) => {
                    const customerName =
                      typeof p.customerId === 'object' && p.customerId !== null
                        ? p.customerId.name
                        : '—';

                    return (
                      <tr key={p._id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-medium text-slate-900">
                          {p.policyNumber}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-900">
                          {customerName}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                            {p.policyType}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-800">{p.insurerName}</p>
                          <p className="text-[11px] text-slate-400">{p.planName}</p>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900">
                          {formatCurrency(p.premiumAmount)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {formatCurrency(p.coverageAmount)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">
                          {formatDate(p.endDate)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={p.status} />
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => handleDelete(p._id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                            title="Delete Policy"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      No policies found matching the filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

