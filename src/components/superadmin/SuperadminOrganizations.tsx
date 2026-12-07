"use client";

import React from "react";
import { apiClient } from "@/lib/apiClient";
import { ORGANIZATION_TYPES } from "@/lib/organizationTypes";
import AgreementDialog from "./AgreementDialog";

type OrgForm = {
  name: string;
  email: string;
  contact: string;
  trialEnabled: boolean;
  trialMonths: number | "";
  featureCodes: string[]; // selected features
  subscriptionStartsOn: string;
  subscriptionEndsOn: string;
  paymentAmount: number | "";
  paymentGstAmount: number | "";
  paymentTdsAmount: number | "";
  paymentStatus: "pending" | "paid" | "failed" | "refunded";
  paymentMode: string;
  transactionId: string;
};

type Feature = {
  id: number;
  code: string;
  name: string;
  description?: string;
  category?: string;
  pricing_model?: "per_user" | "fixed" | "hybrid";
  price_per_user?: number;
  fixed_price?: number;
  billing_cycle?: "monthly" | "yearly";
  is_active?: boolean;
};

type OrganizationListItem = {
  id: number;
  organization_name: string;
  email: string;
  contact_number: string;
  type?: string | null;
  status: string;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  created_at?: string;
};

type OrganizationDetail = {
  id: number;
  organization_name: string;
  email: string;
  contact_number: string;
  type?: string | null;
  status: string;
  address?: string | null;
  pincode?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  subscription_id?: number | null;
  database_name?: string | null;
  created_at?: string;
  updated_at?: string;
  /** Licence limits with current use; limit null = unlimited. */
  licenses?: Record<LicenseKind, LicenseUsage>;
};

type LicenseKind = "employees" | "wallets";
type LicenseUsage = { limit: number | null; used: number; available: number | null };

const LICENSE_FIELDS: Array<{ kind: LicenseKind; label: string; counts: string }> = [
  { kind: "employees", label: "Employee licences", counts: "active + invited employees" },
  { kind: "wallets", label: "Reimbursement wallet licences", counts: "active + frozen wallets" },
];

export default function SuperadminOrganizations() {
  const [showModal, setShowModal] = React.useState(false);
  const [form, setForm] = React.useState<OrgForm>({
    name: "",
    email: "",
    contact: "",
    trialEnabled: false,
    trialMonths: "",
    featureCodes: [],
    subscriptionStartsOn: "",
    subscriptionEndsOn: "",
    paymentAmount: "",
    paymentGstAmount: "",
    paymentTdsAmount: "",
    paymentStatus: "pending",
    paymentMode: "",
    transactionId: "",
  });

  const [features, setFeatures] = React.useState<Feature[]>([]);
  const [loadingFeatures, setLoadingFeatures] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Toast
  const [toast, setToast] = React.useState<{ type: "success" | "error"; message: string } | null>(null);
  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3500);
  };

  const onChange = (field: keyof OrgForm, value: any) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const validateEmail = (email: string) => /.+@.+\..+/.test(email);
  const validateContact = (contact: string) => /^(\+?\d{7,15})$/.test(contact.replace(/\s+/g, ""));

  const isValid = () => {
    if (!form.name.trim()) return false;
    if (!validateEmail(form.email)) return false;
    if (!validateContact(form.contact)) return false;
    if (form.trialEnabled) {
      const months = Number(form.trialMonths);
      if (!months || months < 1) return false;
    }
    return true;
  };

  const openModal = async () => {
    setShowModal(true);
    setLoadingFeatures(true);
    try {
      const data = await apiClient<Feature[]>("/superadmin/features", { method: "GET" });
      setFeatures(data || []);
    } catch {
      setFeatures([]);
    } finally {
      setLoadingFeatures(false);
    }
  };

  const toggleFeature = (code: string) => {
    setForm((prev) => {
      const has = prev.featureCodes.includes(code);
      return { ...prev, featureCodes: has ? prev.featureCodes.filter((c) => c !== code) : [...prev.featureCodes, code] };
    });
  };

  const deriveEndsOn = () => {
    if (form.subscriptionEndsOn) return form.subscriptionEndsOn;
    if (form.trialEnabled && form.trialMonths && form.subscriptionStartsOn) {
      const d = new Date(form.subscriptionStartsOn);
      d.setMonth(d.getMonth() + Number(form.trialMonths));
      return d.toISOString().split("T")[0];
    }
    return "";
  };

  const handleSubmit = async () => {
    if (!isValid() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const startsOn = form.subscriptionStartsOn;
      const endsOn = deriveEndsOn();
      const payload: any = {
        name: form.name.trim(),
        email: form.email.trim(),
        contact: form.contact.trim(),
        featureCodes: form.featureCodes,
      };
      if (startsOn && endsOn) {
        payload.subscription = {
          status: form.trialEnabled ? "active" : form.paymentStatus === "paid" ? "active" : "pending",
          isTrial: form.trialEnabled,
          startsOn,
          endsOn,
        };
        if (form.paymentAmount !== "") {
          payload.payment = {
            amount: Number(form.paymentAmount),
            gstAmount: form.paymentGstAmount === "" ? 0 : Number(form.paymentGstAmount),
            tdsAmount: form.paymentTdsAmount === "" ? 0 : Number(form.paymentTdsAmount),
            currency: "INR",
            paymentStatus: form.paymentStatus,
            paymentMode: form.paymentMode || null,
            transactionId: form.transactionId || null,
          };
        }
      }
      const res = await apiClient<{ success: boolean; onboardingLink: string; emailSent: boolean }>(
        "/superadmin/organizations/invite",
        { method: "POST", body: payload }
      );
      const link = res?.onboardingLink;
      setShowModal(false);
      setForm({
        name: "", email: "", contact: "", trialEnabled: false, trialMonths: "", featureCodes: [],
        subscriptionStartsOn: "", subscriptionEndsOn: "", paymentAmount: "", paymentGstAmount: "",
        paymentTdsAmount: "", paymentStatus: "pending", paymentMode: "", transactionId: "",
      });
      showToast(
        "success",
        `Organization invited. ${res?.emailSent ? "Email sent." : "Share onboarding link."}`
      );
    } catch (e: any) {
      const msg = e?.message || "Invitation failed";
      setError(msg);
      showToast("error", msg);
    } finally {
      setSubmitting(false);
      // refresh list
      await fetchOrganizations();
    }
  };

  // Organizations table
  const [orgs, setOrgs] = React.useState<OrganizationListItem[]>([]);
  const [loadingOrgs, setLoadingOrgs] = React.useState(false);

  const fetchOrganizations = async () => {
    setLoadingOrgs(true);
    try {
      const data = await apiClient<OrganizationListItem[]>("/superadmin/organizations", { method: "GET" });
      setOrgs(Array.isArray(data) ? data : []);
    } catch (e) {
      showToast("error", "Failed to fetch organizations");
      setOrgs([]);
    } finally {
      setLoadingOrgs(false);
    }
  };

  React.useEffect(() => {
    fetchOrganizations();
  }, []);

  // Details / Edit modal
  const [showDetails, setShowDetails] = React.useState(false);
  const [selectedOrg, setSelectedOrg] = React.useState<OrganizationDetail | null>(null);
  const [edit, setEdit] = React.useState<Partial<OrganizationDetail>>({});
  const [savingEdit, setSavingEdit] = React.useState(false);
  // Licence limits as typed; empty means no limit.
  const [limits, setLimits] = React.useState<Record<LicenseKind, string>>({ employees: "", wallets: "" });

  const openDetails = async (orgId: number) => {
    try {
      const detail = await apiClient<OrganizationDetail>(`/superadmin/organizations/${orgId}`, { method: "GET" });
      setSelectedOrg(detail);
      setEdit({
        organization_name: detail.organization_name,
        email: detail.email,
        contact_number: detail.contact_number,
        type: detail.type || "",
        address: detail.address || "",
        pincode: detail.pincode || "",
        city: detail.city || "",
        state: detail.state || "",
        country: detail.country || "",
      });
      setLimits({
        employees: detail.licenses?.employees.limit != null ? String(detail.licenses.employees.limit) : "",
        wallets: detail.licenses?.wallets.limit != null ? String(detail.licenses.wallets.limit) : "",
      });
      setShowDetails(true);
    } catch (e) {
      showToast("error", "Failed to load organization details");
    }
  };

  const saveEdit = async () => {
    if (!selectedOrg) return;
    setSavingEdit(true);
    try {
      const payload = {
        organization_name: edit.organization_name,
        email: edit.email,
        contact_number: edit.contact_number,
        type: edit.type,
        address: edit.address,
        pincode: edit.pincode,
        city: edit.city,
        state: edit.state,
        country: edit.country,
        employee_license_limit: limits.employees.trim() === "" ? null : Number(limits.employees),
        wallet_license_limit: limits.wallets.trim() === "" ? null : Number(limits.wallets),
      };
      await apiClient(`/superadmin/organizations/${selectedOrg.id}`, { method: "PUT", body: payload });
      showToast("success", "Organization updated");
      setShowDetails(false);
      await fetchOrganizations();
    } catch (e: any) {
      const msg = e?.message || "Update failed";
      showToast("error", msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const [showAgreement, setShowAgreement] = React.useState(false);

  // Resend onboarding invite to the saved email; old link and temp password stop working.
  const [resending, setResending] = React.useState(false);
  const emailUnsaved = !!selectedOrg && (edit.email || "") !== (selectedOrg.email || "");
  const resendInvite = async () => {
    if (!selectedOrg) return;
    setResending(true);
    try {
      const res = await apiClient<{ email: string; emailSent: boolean; onboardingLink: string }>(
        `/superadmin/organizations/${selectedOrg.id}/resend-invite`,
        { method: "POST" }
      );
      showToast(
        res?.emailSent ? "success" : "error",
        res?.emailSent ? `Invite sent to ${res.email}` : "Invite reset but email failed. Check mail settings and resend."
      );
    } catch (e: any) {
      showToast("error", e?.message || "Failed to resend invite");
    } finally {
      setResending(false);
    }
  };

  const setInactive = async () => {
    if (!selectedOrg) return;
    try {
      await apiClient(`/superadmin/organizations/${selectedOrg.id}/status`, { method: "PATCH", body: { status: "inactive" } });
      showToast("success", "Organization set to inactive");
      setShowDetails(false);
      await fetchOrganizations();
    } catch (e: any) {
      showToast("error", e?.message || "Failed to update status");
    }
  };

  return (
    <section>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-black">Organizations Management</h1>
        <button
          className="px-4 py-2 rounded bg-black text-white hover:bg-gray-800"
          onClick={openModal}
        >
          Add Organization
        </button>
      </div>
      <p className="mt-2 text-black">Manage organizations. Add new via the button.</p>

      {error && <div className="mt-4 text-red-600">{error}</div>}

      <div className="mt-6">
        <div className="flex items-center justify-between mb-2">
          <div className="text-lg font-semibold text-black">Organizations</div>
          {loadingOrgs && <div className="text-sm text-black">Fetching…</div>}
        </div>
        <div className="overflow-x-auto rounded border">
          <table className="min-w-full text-left text-sm text-black">
            <thead className="bg-gray-100 text-black">
              <tr>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Email</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orgs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-black">No organizations</td>
                </tr>
              )}
              {orgs.map((o) => (
                <tr key={o.id} className="border-t">
                  <td className="px-3 py-2 text-black">{o.organization_name}</td>
                  <td className="px-3 py-2 text-black">{o.email}</td>
                  <td className="px-3 py-2 text-black">{o.type || "-"}</td>
                  <td className="px-3 py-2 text-black">{o.status}</td>
                  <td className="px-3 py-2">
                    <button className="text-blue-600 hover:underline mr-3" onClick={() => openDetails(o.id)}>👁️ View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowModal(false)} />
          <div className="relative mx-auto mt-24 w-[95%] max-w-xl rounded bg-white shadow-lg">
            <div className="flex items-center justify-between border-b p-4">
              <h2 className="text-lg font-semibold text-black">Add Organization</h2>
              <button className="text-black hover:opacity-80" onClick={() => setShowModal(false)}>✕</button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-black">Organization Name</label>
                <input
                  type="text"
                  className="mt-1 w-full rounded border px-3 py-2 text-black placeholder-gray-400"
                  value={form.name}
                  onChange={(e) => onChange("name", e.target.value)}
                  placeholder="e.g., Acme Corp"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-black">Email</label>
                <input
                  type="email"
                  className="mt-1 w-full rounded border px-3 py-2 text-black placeholder-gray-400"
                  value={form.email}
                  onChange={(e) => onChange("email", e.target.value)}
                  placeholder="org@example.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-black">Contact Number</label>
                <input
                  type="tel"
                  className="mt-1 w-full rounded border px-3 py-2 text-black placeholder-gray-400"
                  value={form.contact}
                  onChange={(e) => onChange("contact", e.target.value)}
                  placeholder="+1234567890"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="trialEnabled"
                  type="checkbox"
                  checked={form.trialEnabled}
                  onChange={(e) => onChange("trialEnabled", e.target.checked)}
                />
                <label htmlFor="trialEnabled" className="text-sm font-medium text-black">Trial Period</label>
              </div>

              {form.trialEnabled && (
                <div>
                  <label className="block text-sm font-medium text-black">Trial Period (Months)</label>
                  <input
                    type="number"
                    min={1}
                    className="mt-1 w-full rounded border px-3 py-2 text-black placeholder-gray-400"
                    value={form.trialMonths}
                    onChange={(e) =>
                      onChange("trialMonths", e.target.value === "" ? "" : Number(e.target.value))
                    }
                    placeholder="e.g., 3"
                  />
                </div>
              )}

              {/* Subscription */}
              <div className="border-t pt-4">
                <div className="text-sm font-semibold text-black mb-2">Subscription (optional)</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-black">Starts On</label>
                    <input
                      type="date"
                      className="mt-1 w-full rounded border px-3 py-2 text-black"
                      value={form.subscriptionStartsOn}
                      onChange={(e) => onChange("subscriptionStartsOn", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-black">
                      Ends On {form.trialEnabled && form.trialMonths ? "(auto from trial)" : ""}
                    </label>
                    <input
                      type="date"
                      className="mt-1 w-full rounded border px-3 py-2 text-black"
                      value={form.subscriptionEndsOn}
                      onChange={(e) => onChange("subscriptionEndsOn", e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Payment */}
              <div>
                <div className="text-sm font-semibold text-black mb-2">Payment (optional)</div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-black">Amount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      className="mt-1 w-full rounded border px-3 py-2 text-black placeholder-gray-400"
                      value={form.paymentAmount}
                      onChange={(e) => onChange("paymentAmount", e.target.value === "" ? "" : Number(e.target.value))}
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-black">GST (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      className="mt-1 w-full rounded border px-3 py-2 text-black placeholder-gray-400"
                      value={form.paymentGstAmount}
                      onChange={(e) => onChange("paymentGstAmount", e.target.value === "" ? "" : Number(e.target.value))}
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-black">TDS (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      className="mt-1 w-full rounded border px-3 py-2 text-black placeholder-gray-400"
                      value={form.paymentTdsAmount}
                      onChange={(e) => onChange("paymentTdsAmount", e.target.value === "" ? "" : Number(e.target.value))}
                      placeholder="0.00"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <div>
                    <label className="block text-sm font-medium text-black">Payment Status</label>
                    <select
                      className="mt-1 w-full rounded border px-3 py-2 text-black"
                      value={form.paymentStatus}
                      onChange={(e) => onChange("paymentStatus", e.target.value)}
                    >
                      <option value="pending">Pending</option>
                      <option value="paid">Paid</option>
                      <option value="failed">Failed</option>
                      <option value="refunded">Refunded</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-black">Payment Mode</label>
                    <input
                      type="text"
                      className="mt-1 w-full rounded border px-3 py-2 text-black placeholder-gray-400"
                      value={form.paymentMode}
                      onChange={(e) => onChange("paymentMode", e.target.value)}
                      placeholder="upi / card / bank_transfer"
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label className="block text-sm font-medium text-black">Transaction ID</label>
                  <input
                    type="text"
                    className="mt-1 w-full rounded border px-3 py-2 text-black placeholder-gray-400"
                    value={form.transactionId}
                    onChange={(e) => onChange("transactionId", e.target.value)}
                    placeholder="optional"
                  />
                </div>
              </div>

              {/* Features Checkbox List */}
              <div>
                <label className="block text-sm font-medium text-black">Features</label>
                {loadingFeatures ? (
                  <div className="mt-2 text-black">Loading features...</div>
                ) : (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {features.map((f) => (
                      <label key={f.code} className="flex items-center gap-2 text-black">
                        <input
                          type="checkbox"
                          checked={form.featureCodes.includes(f.code)}
                          onChange={() => toggleFeature(f.code)}
                        />
                        <span className="text-sm">{f.name} ({f.code})</span>
                      </label>
                    ))}
                    {features.length === 0 && (
                      <div className="text-black">No features available.</div>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button className="px-4 py-2 rounded border text-black" onClick={() => setShowModal(false)}>Cancel</button>
                <button
                  className={`px-4 py-2 rounded text-white ${isValid() && !submitting ? "bg-black hover:bg-gray-800" : "bg-gray-400 cursor-not-allowed"
                    }`}
                  onClick={handleSubmit}
                  disabled={!isValid() || submitting}
                >
                  {submitting ? "Adding..." : "Add"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDetails && selectedOrg && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowDetails(false)} />
          <div className="relative mx-auto mt-12 max-h-[calc(100vh-6rem)] w-[95%] max-w-2xl overflow-y-auto rounded bg-white shadow-lg">
            <div className="flex items-center justify-between border-b p-4">
              <h2 className="text-lg font-semibold text-black">Organization Details</h2>
              <button className="text-black hover:opacity-80" onClick={() => setShowDetails(false)}>✕</button>
            </div>

            <div className="p-4 grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-black">Name</label>
                <input className="mt-1 w-full rounded border px-3 py-2 text-black" value={edit.organization_name as string} onChange={(e) => setEdit((p) => ({ ...p, organization_name: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-black">Email</label>
                <input className="mt-1 w-full rounded border px-3 py-2 text-black" value={edit.email as string} onChange={(e) => setEdit((p) => ({ ...p, email: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-black">Contact</label>
                <input className="mt-1 w-full rounded border px-3 py-2 text-black" value={edit.contact_number as string} onChange={(e) => setEdit((p) => ({ ...p, contact_number: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-black">Type</label>
                <select className="mt-1 w-full rounded border px-3 py-2 text-black" value={(edit.type as string) || ""} onChange={(e) => setEdit((p) => ({ ...p, type: e.target.value }))}>
                  <option value="">Select type</option>
                  {ORGANIZATION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-black">Address</label>
                <input className="mt-1 w-full rounded border px-3 py-2 text-black" value={edit.address as string} onChange={(e) => setEdit((p) => ({ ...p, address: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-black">Pincode</label>
                <input className="mt-1 w-full rounded border px-3 py-2 text-black" value={edit.pincode as string} onChange={(e) => setEdit((p) => ({ ...p, pincode: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-black">City</label>
                <input className="mt-1 w-full rounded border px-3 py-2 text-black" value={edit.city as string} onChange={(e) => setEdit((p) => ({ ...p, city: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-black">State</label>
                <input className="mt-1 w-full rounded border px-3 py-2 text-black" value={edit.state as string} onChange={(e) => setEdit((p) => ({ ...p, state: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-black">Country</label>
                <input className="mt-1 w-full rounded border px-3 py-2 text-black" value={edit.country as string} onChange={(e) => setEdit((p) => ({ ...p, country: e.target.value }))} />
              </div>
              <div className="col-span-2 border-t pt-3">
                <h3 className="text-sm font-semibold text-black">Licences</h3>
                <p className="text-xs text-gray-600">Leave empty for no limit. Lowering a limit below what is in use removes nothing; it only blocks new ones.</p>
              </div>
              {LICENSE_FIELDS.map(({ kind, label, counts }) => {
                const usage = selectedOrg.licenses?.[kind];
                const typed = limits[kind].trim();
                const over = usage && typed !== "" && Number(typed) < usage.used;
                return (
                  <div key={kind}>
                    <label className="block text-sm font-medium text-black">{label}</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      placeholder="No limit"
                      className="mt-1 w-full rounded border px-3 py-2 text-black"
                      value={limits[kind]}
                      onChange={(e) => setLimits((p) => ({ ...p, [kind]: e.target.value.replace(/[^0-9]/g, "") }))}
                    />
                    <p className={`mt-1 text-xs ${over ? "text-red-600" : "text-gray-600"}`}>
                      In use: {usage?.used ?? 0} {counts}
                      {over ? ". Already above this limit." : ""}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="px-4 pb-4 flex items-center justify-end gap-2">
              <button className="px-4 py-2 rounded border text-black" onClick={() => setShowDetails(false)}>Close</button>
              <button className="px-4 py-2 rounded border border-black text-black hover:bg-gray-100" onClick={() => setShowAgreement(true)}>
                Download Agreement
              </button>
              {selectedOrg.status === "invited" && (
                <button
                  className="px-4 py-2 rounded border border-black text-black hover:bg-gray-100 disabled:opacity-50"
                  onClick={resendInvite}
                  disabled={resending || emailUnsaved}
                  title={emailUnsaved ? "Save the new email first" : "Send a new invite to the saved email"}
                >
                  {resending ? "Sending…" : "Resend Invite"}
                </button>
              )}
              <button className="px-4 py-2 rounded bg-gray-200 text-black hover:bg-gray-300" onClick={setInactive}>Make Inactive</button>
              <button className={`px-4 py-2 rounded text-white ${savingEdit ? 'bg-gray-400' : 'bg-black hover:bg-gray-800'}`} onClick={saveEdit} disabled={savingEdit}>
                {savingEdit ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAgreement && selectedOrg && (
        <AgreementDialog
          orgId={selectedOrg.id}
          orgName={selectedOrg.organization_name}
          onClose={() => setShowAgreement(false)}
          onToast={showToast}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 rounded-md px-4 py-2 shadow-lg ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
          {toast.message}
        </div>
      )}
    </section>
  );
}