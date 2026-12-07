"use client";

// Subscription agreement for one organization: loads draft values (org details, subscription dates,
// assigned features), lets the superadmin edit them, then downloads the agreement as a Word file.
import React from "react";
import { apiClient } from "@/lib/apiClient";

type Party = {
  name: string;
  address: string;
  gstNumber: string;
  email?: string;
  phone?: string;
  signatoryName: string;
  signatoryDesignation: string;
};

type FeatureSection = {
  key: string;
  code: string;
  title: string;
  items: string[];
  selected: boolean;
  locked: boolean;
};

type AgreementDraft = {
  agreementDate: string;
  validFrom: string;
  validTo: string;
  provider: Party;
  customer: Party;
  subscription: {
    plan: string;
    usersIncluded: string;
    initialTerm: string;
    billingCycle: string;
    feeLabel: string;
    feeAmount: number | string | null;
    gstMode: "excluding" | "including";
    gstRate: number | string;
    paymentDueDays: number | string;
  };
  retentionDays: number | string;
  jurisdiction: string;
  features: FeatureSection[];
  bank: {
    accountName: string;
    bankName: string;
    branch: string;
    accountNumber: string;
    accountType: string;
    ifsc: string;
    upiId: string;
  };
};

type Props = {
  orgId: number;
  orgName: string;
  onClose: () => void;
  onToast: (type: "success" | "error", message: string) => void;
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

// Same split as the agreement: the entered price is before GST or already includes it.
function feeBreakdown(amount: unknown, mode: "excluding" | "including", rate: unknown) {
  const a = Number(amount);
  const r = Number(rate);
  if (amount === "" || amount == null || !Number.isFinite(a) || rate === "" || !Number.isFinite(r)) return null;
  const round = (n: number) => Math.round(n * 100) / 100;
  const base = mode === "including" ? round(a / (1 + r / 100)) : round(a);
  const total = mode === "including" ? round(a) : round(base * (1 + r / 100));
  return { base, gst: round(total - base), total };
}

const inputCls = (invalid?: boolean) =>
  `mt-1 w-full rounded border px-3 py-2 text-sm text-black ${invalid ? "border-red-600" : "border-gray-300"}`;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-black">{label}</span>
      {children}
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t pt-4">
      <h3 className="mb-3 text-sm font-semibold text-black">{title}</h3>
      {children}
    </div>
  );
}

export default function AgreementDialog({ orgId, orgName, onClose, onToast }: Props) {
  const [draft, setDraft] = React.useState<AgreementDraft | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [downloading, setDownloading] = React.useState(false);
  const [showErrors, setShowErrors] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    apiClient<AgreementDraft>(`/superadmin/organizations/${orgId}/agreement`, { method: "GET" })
      .then((d) => { if (alive) setDraft(d); })
      .catch((e: any) => { onToast("error", e?.message || "Failed to load agreement details"); onClose(); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const set = <K extends keyof AgreementDraft>(key: K, value: AgreementDraft[K]) =>
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  const setIn = <K extends "provider" | "customer" | "subscription" | "bank">(group: K, key: string, value: unknown) =>
    setDraft((d) => (d ? { ...d, [group]: { ...d[group], [key]: value } } : d));
  const setFeature = (key: string, patch: Partial<FeatureSection>) =>
    setDraft((d) => (d ? { ...d, features: d.features.map((f) => (f.key === key ? { ...f, ...patch } : f)) } : d));

  const fee = draft ? feeBreakdown(draft.subscription.feeAmount, draft.subscription.gstMode, draft.subscription.gstRate) : null;
  const missing = (v: unknown) => showErrors && (v === null || v === undefined || String(v).trim() === "");
  const datesInvalid = !!draft && draft.validTo < draft.validFrom;

  const requiredFilled = (d: AgreementDraft) =>
    [
      d.agreementDate, d.validFrom, d.validTo, d.customer.name, d.customer.address,
      d.provider.name, d.provider.address, d.provider.email, d.provider.phone,
      d.subscription.plan, d.subscription.usersIncluded, d.subscription.initialTerm, d.subscription.billingCycle,
      d.subscription.feeLabel, d.subscription.feeAmount, d.subscription.gstRate, d.subscription.paymentDueDays, d.retentionDays, d.jurisdiction,
    ].every((v) => v !== null && v !== undefined && String(v).trim() !== "") &&
    d.validTo >= d.validFrom &&
    d.features.some((f) => f.selected);

  const download = async () => {
    if (!draft) return;
    if (!requiredFilled(draft)) {
      setShowErrors(true);
      onToast("error", "Fill the fields marked in red");
      return;
    }
    setDownloading(true);
    try {
      const body = {
        ...draft,
        features: draft.features
          .filter((f) => f.selected)
          .map((f) => ({ title: f.title, items: f.items.map((i) => i.trim()).filter(Boolean) })),
      };
      const blob = await apiClient<Blob>(`/superadmin/organizations/${orgId}/agreement`, {
        method: "POST",
        body,
        responseType: "blob",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `TeamTuned Agreement - ${draft.customer.name || orgName}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast("success", "Agreement downloaded");
    } catch (e: any) {
      onToast("error", e?.message || "Failed to create agreement");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative mx-auto mt-8 flex max-h-[calc(100vh-4rem)] w-[95%] max-w-3xl flex-col rounded bg-white shadow-lg">
        <div className="flex items-center justify-between border-b p-4">
          <div>
            <h2 className="text-lg font-semibold text-black">Subscription Agreement</h2>
            <p className="text-xs text-gray-600">{orgName}. Everything is filled in from the organization; change only what is needed, then download.</p>
          </div>
          <button className="text-black hover:opacity-80" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {loading || !draft ? (
          <div className="p-6 text-sm text-black">Loading…</div>
        ) : (
          <div className="space-y-4 overflow-y-auto p-4">
            <Section title="Agreement period">
              <div className="grid grid-cols-3 gap-3">
                <Field label="Agreement date">
                  <input type="date" className={inputCls(missing(draft.agreementDate))} value={draft.agreementDate} onChange={(e) => set("agreementDate", e.target.value)} />
                </Field>
                <Field label="Valid from">
                  <input type="date" className={inputCls(missing(draft.validFrom) || (showErrors && datesInvalid))} value={draft.validFrom} onChange={(e) => set("validFrom", e.target.value)} />
                </Field>
                <Field label="Valid to">
                  <input type="date" className={inputCls(missing(draft.validTo) || (showErrors && datesInvalid))} value={draft.validTo} onChange={(e) => set("validTo", e.target.value)} />
                </Field>
              </div>
            </Section>

            <Section title="Price per year">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Price per year (₹)">
                  <input type="number" min={0} className={inputCls(missing(draft.subscription.feeAmount))} value={draft.subscription.feeAmount ?? ""} onChange={(e) => setIn("subscription", "feeAmount", e.target.value)} />
                </Field>
                <Field label="This price is">
                  <div className="mt-1 flex gap-4 py-2 text-sm text-black">
                    {(["excluding", "including"] as const).map((mode) => (
                      <label key={mode} className="flex items-center gap-2">
                        <input type="radio" name="gstMode" checked={draft.subscription.gstMode === mode} onChange={() => setIn("subscription", "gstMode", mode)} />
                        {mode === "excluding" ? "Excluding GST" : "Including GST"}
                      </label>
                    ))}
                  </div>
                </Field>
                <Field label="GST rate (%)">
                  <input type="number" min={0} max={50} className={inputCls(missing(draft.subscription.gstRate))} value={draft.subscription.gstRate} onChange={(e) => setIn("subscription", "gstRate", e.target.value)} />
                </Field>
                <Field label="Payment due (days after invoice)">
                  <input type="number" min={0} max={90} className={inputCls(missing(draft.subscription.paymentDueDays))} value={draft.subscription.paymentDueDays} onChange={(e) => setIn("subscription", "paymentDueDays", e.target.value)} />
                </Field>
                <div className="col-span-2">
                  <Field label="Fee label in agreement">
                    <input className={inputCls(missing(draft.subscription.feeLabel))} value={draft.subscription.feeLabel} onChange={(e) => setIn("subscription", "feeLabel", e.target.value)} />
                  </Field>
                </div>
                {fee && (
                  <p className="col-span-2 text-sm text-black">
                    Before GST {inr(fee.base)} + GST {inr(fee.gst)} = <span className="font-semibold">{inr(fee.total)} per year</span>
                  </p>
                )}
              </div>
            </Section>

            <Section title="Customer (their company)">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Company name">
                  <input className={inputCls(missing(draft.customer.name))} value={draft.customer.name} onChange={(e) => setIn("customer", "name", e.target.value)} />
                </Field>
                <Field label="GSTIN (optional)">
                  <input className={inputCls()} value={draft.customer.gstNumber} onChange={(e) => setIn("customer", "gstNumber", e.target.value)} />
                </Field>
                <div className="col-span-2">
                  <Field label="Registered address">
                    <input className={inputCls(missing(draft.customer.address))} value={draft.customer.address} onChange={(e) => setIn("customer", "address", e.target.value)} />
                  </Field>
                </div>
                <Field label="Signatory name">
                  <input className={inputCls()} value={draft.customer.signatoryName} onChange={(e) => setIn("customer", "signatoryName", e.target.value)} />
                </Field>
                <Field label="Signatory designation">
                  <input className={inputCls()} value={draft.customer.signatoryDesignation} onChange={(e) => setIn("customer", "signatoryDesignation", e.target.value)} />
                </Field>
              </div>
            </Section>

            <Section title="Service provider (our company)">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Company name">
                  <input className={inputCls(missing(draft.provider.name))} value={draft.provider.name} onChange={(e) => setIn("provider", "name", e.target.value)} />
                </Field>
                <Field label="GSTIN">
                  <input className={inputCls()} value={draft.provider.gstNumber} onChange={(e) => setIn("provider", "gstNumber", e.target.value)} />
                </Field>
                <div className="col-span-2">
                  <Field label="Registered address">
                    <input className={inputCls(missing(draft.provider.address))} value={draft.provider.address} onChange={(e) => setIn("provider", "address", e.target.value)} />
                  </Field>
                </div>
                <Field label="Email">
                  <input className={inputCls(missing(draft.provider.email))} value={draft.provider.email || ""} onChange={(e) => setIn("provider", "email", e.target.value)} />
                </Field>
                <Field label="Phone">
                  <input className={inputCls(missing(draft.provider.phone))} value={draft.provider.phone || ""} onChange={(e) => setIn("provider", "phone", e.target.value)} />
                </Field>
                <Field label="Signatory name">
                  <input className={inputCls()} value={draft.provider.signatoryName} onChange={(e) => setIn("provider", "signatoryName", e.target.value)} />
                </Field>
                <Field label="Signatory designation">
                  <input className={inputCls()} value={draft.provider.signatoryDesignation} onChange={(e) => setIn("provider", "signatoryDesignation", e.target.value)} />
                </Field>
              </div>
            </Section>

            <Section title="Subscription details">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Subscription plan">
                  <input className={inputCls(missing(draft.subscription.plan))} value={draft.subscription.plan} onChange={(e) => setIn("subscription", "plan", e.target.value)} />
                </Field>
                <Field label="Users included">
                  <input className={inputCls(missing(draft.subscription.usersIncluded))} placeholder="e.g. Up to 50 Users" value={draft.subscription.usersIncluded} onChange={(e) => setIn("subscription", "usersIncluded", e.target.value)} />
                </Field>
                <Field label="Initial term">
                  <input className={inputCls(missing(draft.subscription.initialTerm))} value={draft.subscription.initialTerm} onChange={(e) => setIn("subscription", "initialTerm", e.target.value)} />
                </Field>
                <Field label="Billing cycle">
                  <input className={inputCls(missing(draft.subscription.billingCycle))} value={draft.subscription.billingCycle} onChange={(e) => setIn("subscription", "billingCycle", e.target.value)} />
                </Field>
              </div>
            </Section>

            <Section title="Included features">
              <p className="mb-2 text-xs text-gray-600">
                Ticked from the features assigned to this organization. Core HR is always included. One item per line.
              </p>
              <div className={`space-y-2 ${showErrors && !draft.features.some((f) => f.selected) ? "rounded border border-red-600 p-2" : ""}`}>
                {draft.features.map((f) => (
                  <div key={f.key} className="rounded border border-gray-200 p-2">
                    <label className="flex items-center gap-2 text-sm text-black">
                      <input type="checkbox" checked={f.selected} disabled={f.locked} onChange={(e) => setFeature(f.key, { selected: e.target.checked })} />
                      <span className="font-medium">{f.title}</span>
                      {f.locked && <span className="text-xs text-gray-500">(always included)</span>}
                    </label>
                    {f.selected && (
                      <div className="mt-2 grid gap-2 pl-6">
                        <input className={inputCls(missing(f.title))} value={f.title} onChange={(e) => setFeature(f.key, { title: e.target.value })} />
                        <textarea
                          className={inputCls()}
                          rows={Math.min(Math.max(f.items.length, 2), 10)}
                          value={f.items.join("\n")}
                          onChange={(e) => setFeature(f.key, { items: e.target.value.split("\n") })}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Section>

            <Section title="Data & legal">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Delete data after subscription ends (days, 30–365)">
                  <input type="number" min={30} max={365} className={inputCls(missing(draft.retentionDays))} value={draft.retentionDays} onChange={(e) => set("retentionDays", e.target.value)} />
                </Field>
                <Field label="Jurisdiction / arbitration city">
                  <input className={inputCls(missing(draft.jurisdiction))} value={draft.jurisdiction} onChange={(e) => set("jurisdiction", e.target.value)} />
                </Field>
              </div>
            </Section>

            <Section title="Payment details">
              <div className="grid grid-cols-2 gap-3">
                {([
                  ["accountName", "Account name"], ["bankName", "Bank name"], ["branch", "Branch"],
                  ["accountNumber", "Account number"], ["accountType", "Account type"], ["ifsc", "IFSC code"], ["upiId", "UPI ID (optional)"],
                ] as const).map(([key, label]) => (
                  <Field key={key} label={label}>
                    <input className={inputCls()} value={draft.bank[key]} onChange={(e) => setIn("bank", key, e.target.value)} />
                  </Field>
                ))}
              </div>
            </Section>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t p-4">
          <button className="rounded border px-4 py-2 text-black" onClick={onClose}>Cancel</button>
          <button
            className={`rounded px-4 py-2 text-white ${downloading || loading ? "bg-gray-400" : "bg-black hover:bg-gray-800"}`}
            onClick={download}
            disabled={downloading || loading}
          >
            {downloading ? "Preparing…" : "Download Agreement (.docx)"}
          </button>
        </div>
      </div>
    </div>
  );
}
