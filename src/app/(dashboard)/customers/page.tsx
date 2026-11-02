/**
 * Customers list for the current workspace (GET /v1/app/customers): search, status filter and table.
 * The backend only returns this workspace's customers. "Add" and "Delete" follow the
 * customers.create / customers.delete permissions in this workspace (enforced by the backend).
 */
'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Users, Plus, Search, Mail, Phone, MapPin, Trash2, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { Customer } from '../../../types';
import { Card, CardContent } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/Badge';
import { formatDate } from '../../../lib/utils';

export default function CustomersPage() {
  const { can } = useAuth();
  const canAdd = can('customers.create');
  const canDelete = can('customers.delete');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const fetchCustomers = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const params: Record<string, string> = {};
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;

      const res = await api.get('/v1/app/customers', { params: { ...params, limit: 100 } });
      if (res.data.success) {
        setCustomers(res.data.data);
      }
    } catch (err) {
      setCustomers([]);
      setLoadError(getErrorMessage(err, 'Could not load customers.'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this customer?')) return;
    try {
      await api.delete(`/v1/app/customers/${id}`);
      setCustomers((prev) => prev.filter((c) => c._id !== id));
    } catch (err) {
      alert(getErrorMessage(err, 'Could not delete customer.'));
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
            <Users className="w-6 h-6 text-primary-600" />
            <span>Customers & Clients</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Maintain your insurance clients and prospective leads database.
          </p>
        </div>

        {canAdd && (
          <Link href="/customers/new">
            <Button variant="primary" size="md" className="space-x-1.5 shadow-sm">
              <Plus className="w-4 h-4" />
              <span>Add New Customer</span>
            </Button>
          </Link>
        )}
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by customer name, email, phone..."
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
              <option value="Lead">Lead</option>
              <option value="Inactive">Inactive</option>
            </select>

            <button
              onClick={() => fetchCustomers()}
              className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </Card>

      {/* Customers Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[11.5px] border-b border-slate-900/[0.06]">
                <tr>
                  <th className="py-3.5 px-4">Name</th>
                  <th className="py-3.5 px-4">Email</th>
                  <th className="py-3.5 px-4">Phone</th>
                  <th className="py-3.5 px-4">Location</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Added On</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.06]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      Loading customer directory...
                    </td>
                  </tr>
                ) : loadError ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-rose-600" data-testid="customers-error">
                      {loadError}
                    </td>
                  </tr>
                ) : customers.length > 0 ? (
                  customers.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-100/60 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center space-x-3">
                          <div className="w-7 h-7 rounded-full bg-primary-100 text-primary-700 font-bold text-xs flex items-center justify-center">
                            {c.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{c.name}</p>
                            {c.gender && (
                              <p className="text-[10px] text-slate-400">{c.gender}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        <span className="inline-flex items-center space-x-1">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          <span>{c.email || '—'}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        <span className="inline-flex items-center space-x-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          <span>{c.phone}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {c.address?.city || c.address?.state ? (
                          <span className="inline-flex items-center space-x-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              {[c.address?.city, c.address?.state].filter(Boolean).join(', ')}
                            </span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="py-3.5 px-4 text-slate-500">
                        {formatDate(c.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {canDelete && (
                          <button
                            onClick={() => handleDelete(c._id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                            title="Delete Customer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      No customers found. Click{' '}
                      <Link href="/customers/new" className="text-primary-600 font-semibold underline">
                        Add Customer
                      </Link>{' '}
                      to register a new client.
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

