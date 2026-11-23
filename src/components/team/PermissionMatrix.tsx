/**
 * Choose what a Staff member can do, by module and action. Turning off a module's View also turns
 * off its other actions, and turning on any action also turns on View. Actions the signed-in person
 * doesn't hold can't be switched on (the backend refuses them too).
 */
'use client';

import React from 'react';
import { Permission, PermissionCatalog } from '../../types';

type Module = PermissionCatalog['modules'][number];
type Action = Module['actions'][number];

const isView = (a: Action) => a.label.startsWith('View');

export const PermissionMatrix = ({ modules, value, onChange, canGrant }: { modules: PermissionCatalog['modules']; value: Permission[]; onChange: (next: Permission[]) => void; canGrant: (p: Permission) => boolean }) => {
  const has = (a: Action) => a.permissions.every((p) => value.includes(p));
  const toggle = (module: Module, action: Action) => {
    const next = new Set(value);
    const view = module.actions.find(isView);
    if (has(action)) {
      const off = action === view ? module.actions : [action];
      off.forEach((a) => a.permissions.forEach((p) => next.delete(p)));
    } else {
      const on = view && action !== view && !has(view) && view.permissions.every(canGrant) ? [view, action] : [action];
      on.forEach((a) => a.permissions.forEach((p) => next.add(p)));
    }
    onChange([...next]);
  };
  return (
    <div className="divide-y divide-slate-900/[0.06] rounded-xl border border-slate-900/[0.08]">
      {modules.map((m) => (
        <fieldset key={m.key} className="grid gap-2 px-3.5 py-3 sm:grid-cols-[170px_1fr]">
          <legend className="contents"><span className="text-[13px] font-semibold text-slate-800">{m.label}</span></legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {m.actions.map((a) => {
              const on = has(a);
              const allowed = on || a.permissions.every(canGrant);
              return (
                <label key={a.label} className={`inline-flex items-center gap-1.5 text-[13px] ${allowed ? 'text-slate-700' : 'text-slate-400'}`} title={allowed ? undefined : 'You don’t have this permission yourself'}>
                  <input type="checkbox" checked={on} disabled={!allowed} onChange={() => toggle(m, a)} className="h-4 w-4 accent-primary-600" />
                  {a.label}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
};
