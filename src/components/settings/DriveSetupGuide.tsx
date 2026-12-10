/**
 * How to connect the agency's Google Drive, for people: why Insuraa asks for a Google account,
 * which account to use (a fresh one only for the agency's documents is best), and the steps with
 * pictures. The pictures are simple drawings, not screenshots: Google's own pages may look a
 * little different. Used in the dashboard prompt (DriveSetupPrompt), in Settings and while a new
 * workspace is being prepared (DriveAccountAdvice).
 */
'use client';

import React from 'react';
import { CheckCircle2, FolderTree, Info, Lock, MailPlus, ShieldCheck } from 'lucide-react';

const Frame = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <svg viewBox="0 0 240 140" role="img" aria-label={title} className="h-auto w-full rounded-lg border border-slate-900/[0.08] bg-white">
    <rect x="0" y="0" width="240" height="16" fill="#f1f5f9" />
    <circle cx="9" cy="8" r="2.5" fill="#f87171" />
    <circle cx="17" cy="8" r="2.5" fill="#fbbf24" />
    <circle cx="25" cy="8" r="2.5" fill="#34d399" />
    <rect x="36" y="4" width="150" height="8" rx="4" fill="#ffffff" />
    {children}
  </svg>
);
const T = ({ x, y, size = 7, weight = 400, fill = '#334155', children }: { x: number; y: number; size?: number; weight?: number; fill?: string; children: React.ReactNode }) => (
  <text x={x} y={y} fontSize={size} fontWeight={weight} fill={fill} fontFamily="system-ui, sans-serif">
    {children}
  </text>
);
const Cursor = ({ x, y }: { x: number; y: number }) => <path d={`M${x} ${y} l0 11 l3 -3 l3 6 l2 -1 l-3 -6 l4 0 z`} fill="#0f172a" stroke="#fff" strokeWidth="0.8" />;

const PicNewAccount = () => (
  <Frame title="Create a new Google account just for the agency's documents">
    <T x={20} y={34} size={9} weight={700} fill="#0f172a">Create your account</T>
    <rect x="20" y="42" width="200" height="16" rx="3" fill="none" stroke="#cbd5e1" />
    <T x={26} y={53}>Sharma Insurance Agency</T>
    <rect x="20" y="64" width="200" height="16" rx="3" fill="none" stroke="#0f766e" strokeWidth="1.2" />
    <T x={26} y={75} fill="#0f766e">sharma.agency.docs@gmail.com</T>
    <T x={20} y={92} size={6} fill="#64748b">A new address used only for Insuraa documents</T>
    <rect x="166" y="104" width="54" height="16" rx="8" fill="#0f766e" />
    <T x={181} y={115} fill="#fff" weight={600}>Next</T>
  </Frame>
);
const PicConnect = () => (
  <Frame title="In Insuraa Settings, click Connect Google Drive">
    <T x={20} y={34} size={9} weight={700} fill="#0f172a">Google Drive storage</T>
    <rect x="20" y="41" width="200" height="5" rx="2" fill="#e2e8f0" />
    <rect x="20" y="50" width="160" height="5" rx="2" fill="#e2e8f0" />
    <rect x="20" y="70" width="104" height="20" rx="6" fill="#0f766e" />
    <T x={29} y={83} fill="#fff" weight={600}>Connect Google Drive</T>
    <Cursor x={112} y={80} />
    <T x={20} y={108} size={6} fill="#64748b">Settings › Google Drive storage</T>
  </Frame>
);
const PicChoose = () => (
  <Frame title="On Google's page, choose the agency's account">
    <T x={20} y={34} size={9} weight={700} fill="#0f172a">Choose an account</T>
    <T x={20} y={45} size={6} fill="#64748b">to continue to Insuraa</T>
    <rect x="20" y="52" width="200" height="22" rx="4" fill="#fff" stroke="#e2e8f0" />
    <circle cx="32" cy="63" r="6" fill="#cbd5e1" />
    <T x={44} y={66}>your.personal@gmail.com</T>
    <rect x="20" y="78" width="200" height="22" rx="4" fill="#f0fdfa" stroke="#0f766e" strokeWidth="1.2" />
    <circle cx="32" cy="89" r="6" fill="#0f766e" />
    <T x={44} y={92} fill="#0f766e" weight={600}>sharma.agency.docs@gmail.com</T>
    <Cursor x={190} y={88} />
    <T x={20} y={116} size={6} fill="#64748b">Pick the account you made for the agency</T>
  </Frame>
);
const PicAllow = () => (
  <Frame title="Allow Insuraa to use only the files it creates">
    <T x={20} y={32} size={8} weight={700} fill="#0f172a">Insuraa wants access to your Google Account</T>
    <rect x="20" y="40" width="200" height="34" rx="4" fill="#f8fafc" />
    <rect x="26" y="47" width="8" height="8" rx="1.5" fill="#0f766e" />
    <path d="M27.5 51 l2 2 l3.5 -4" stroke="#fff" strokeWidth="1.2" fill="none" />
    <T x={40} y={53} size={6}>See, edit, create and delete only the</T>
    <T x={40} y={62} size={6}>Google Drive files Insuraa creates</T>
    <T x={20} y={88} size={6} fill="#64748b">Not your other files, mail or photos</T>
    <rect x="112" y="102" width="46" height="16" rx="8" fill="none" stroke="#cbd5e1" />
    <T x={124} y={113}>Cancel</T>
    <rect x="164" y="102" width="56" height="16" rx="8" fill="#0f766e" />
    <T x={175} y={113} fill="#fff" weight={600}>Continue</T>
    <Cursor x={205} y={110} />
  </Frame>
);
const PicDone = () => (
  <Frame title="Back in Insuraa: connected, documents go to the Insuraa folder">
    <T x={20} y={34} size={8} weight={700} fill="#0f172a">sharma.agency.docs@gmail.com</T>
    <rect x="166" y="26" width="54" height="13" rx="6.5" fill="#d1fae5" />
    <T x={174} y={35} size={6.5} fill="#047857" weight={600}>● Connected</T>
    <T x={20} y={58} size={7} weight={600}>My Drive</T>
    <T x={28} y={70} size={7}>📁 Insuraa</T>
    <T x={38} y={82} size={7}>📁 Customers</T>
    <T x={48} y={94} size={7}>📁 CUS-1001 - Asha Rao</T>
    <T x={58} y={106} size={6.5} fill="#64748b">KYC & Identity · Policies · Claims · Receipts</T>
    <T x={38} y={120} size={7}>📁 Agency</T>
  </Frame>
);

const STEPS: { title: string; text: React.ReactNode; pic: React.ReactNode }[] = [
  {
    title: 'Make a new Google account for the agency (recommended)',
    text: (
      <>
        Create a fresh Gmail address used only for Insuraa documents, for example <em>youragency.docs@gmail.com</em>. A new account starts with the free Google storage (15 GB, shared with that account&apos;s Gmail and Photos) all available for documents. It can be different from the email you sign in to Insuraa with.
      </>
    ),
    pic: <PicNewAccount />,
  },
  { title: 'Click "Connect Google Drive" in Insuraa', text: 'In Settings › Google Drive storage (only owners and admins see it).', pic: <PicConnect /> },
  { title: "Choose the agency's account on Google's page", text: 'You sign in on Google itself. Insuraa never sees the Google password.', pic: <PicChoose /> },
  { title: 'Allow access to the files Insuraa creates', text: "Insuraa asks only for the files it creates itself, never for your other files, mail or photos.", pic: <PicAllow /> },
  { title: 'Done: Insuraa shows "Connected"', text: 'New documents are stored in an "Insuraa" folder, organised by customer. Documents already on the Insuraa server are moved there in the background.', pic: <PicDone /> },
];

/** Why Insuraa asks for a Google account, and which one to use. */
export const DriveAccountReasons = ({ className = '' }: { className?: string }) => (
  <div className={`space-y-2.5 text-[13px] text-slate-700 ${className}`}>
    <p className="flex gap-2">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
      <span>
        <strong>Why a Google account?</strong> Your agency&apos;s documents (KYC, policy PDFs, claim papers, receipts, commission proofs) are stored in <strong>your agency&apos;s own Google Drive</strong>, not on Insuraa&apos;s servers. They stay yours, in a folder you can see in Drive, and they keep opening inside Insuraa as before.
      </span>
    </p>
    <p className="flex gap-2">
      <MailPlus className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
      <span>
        <strong>Use a fresh Gmail address if you can.</strong> A new account made only for the agency&apos;s documents has its free storage all available, keeps documents apart from personal mail and photos, and can be handed over if staff change. It does <strong>not</strong> have to be the email you use to sign in to Insuraa.
      </span>
    </p>
    <p className="flex gap-2">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
      <span>
        <strong>One Google account per agency.</strong> Choose it carefully: a Google account connected to one agency cannot be connected to another. When it fills up, free space or buy more Google storage; Insuraa never spreads documents over several accounts.
      </span>
    </p>
    <p className="flex gap-2">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
      <span>Insuraa can reach only the files it creates. Documents your customers upload in the Insuraa app always stay private on the Insuraa server.</span>
    </p>
  </div>
);

/** The steps with pictures. */
export const DriveSetupSteps = () => (
  <ol className="grid gap-4 sm:grid-cols-2">
    {STEPS.map((s, i) => (
      <li key={s.title} className="space-y-2 rounded-xl border border-slate-900/[0.08] p-3">
        {s.pic}
        <p className="flex items-start gap-2 text-[13px] font-semibold text-slate-900">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-600 text-[11px] text-white">{i + 1}</span>
          {s.title}
        </p>
        <p className="text-[12.5px] text-slate-600">{s.text}</p>
      </li>
    ))}
    <li className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-[12px] text-slate-500 sm:col-span-2">
      <FolderTree className="h-4 w-4 shrink-0" />
      The pictures are drawings; Google&apos;s own pages may look a little different.
    </li>
  </ol>
);

/** Reasons and steps together (Settings › "How to connect"). */
export const DriveSetupGuide = () => (
  <div className="space-y-4">
    <DriveAccountReasons />
    <DriveSetupSteps />
    <p className="flex items-center gap-2 text-[12.5px] text-slate-500">
      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
      You can disconnect at any time; nothing is deleted from your Drive.
    </p>
  </div>
);
