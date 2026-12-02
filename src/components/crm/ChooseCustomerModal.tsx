/** Find one customer (name, mobile, email or customer ID), e.g. for a follow-up without a policy. */
'use client';

import React, { useState } from 'react';
import { Customer } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { SearchInput } from '../ui/SearchInput';
import { useCustomerSearch } from '../familyGroups/FamilyGroupForms';
import { CodeChip } from './parts';

export const ChooseCustomerModal = ({ title, onClose, onChoose }: { title: string; onClose: () => void; onChoose: (c: Customer) => void }) => {
  const [query, setQuery] = useState('');
  const rows = useCustomerSearch(query, true);
  return (
    <Modal isOpen onClose={onClose} size="lg" title={title} footer={<Button variant="outline" onClick={onClose}>Cancel</Button>}>
      <div className="space-y-3">
        <SearchInput aria-label="Search customers" autoFocus value={query} onChange={setQuery} placeholder="Name, mobile, email or customer ID" />
        <ul className="max-h-[50vh] divide-y divide-slate-900/[0.06] overflow-y-auto rounded-xl border border-slate-900/[0.08]">
          {rows.length === 0 && <li className="p-4 text-center text-[13px] text-slate-500">No customer matches.</li>}
          {rows.map((c) => (
            <li key={c._id}>
              <button type="button" onClick={() => onChoose(c)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-[13px] hover:bg-slate-50">
                <CodeChip code={c.code} />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-slate-900">{c.name}</span><span className="block truncate text-slate-500">{[c.phone, c.email].filter(Boolean).join(' · ')}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
};
