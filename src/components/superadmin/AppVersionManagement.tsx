"use client";

import React from "react";
import { apiClient } from "@/lib/apiClient";

type OrgRule = { organization_id: number; organization_name?: string | null; is_major: boolean };
type Org = { id: number; organization_name: string; status?: string };

type AppVersion = {
    id?: number;
    platform: 'android' | 'ios';
    version: string;
    build_number?: number;
    is_major: boolean;
    is_active: boolean;
    store_url: string;
    features?: string;
    created_at?: string;
    org_rules?: OrgRule[];
};

const ruleLabel = (major: boolean) => (major ? 'Mandatory' : 'Optional');

export default function AppVersionManagement() {
    const [versions, setVersions] = React.useState<AppVersion[]>([]);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    const [showModal, setShowModal] = React.useState(false);
    const [platformFilter, setPlatformFilter] = React.useState<'android' | 'ios' | ''>('');
    const [orgs, setOrgs] = React.useState<Org[]>([]);
    const [pickOrg, setPickOrg] = React.useState('');
    // Latest store link per platform, so a new release starts with it filled in.
    const [lastUrls, setLastUrls] = React.useState<Record<string, string>>({});

    const [form, setForm] = React.useState<AppVersion>({
        platform: 'android',
        version: '',
        build_number: 0,
        is_major: false,
        is_active: true,
        store_url: '',
        features: '',
    });

    const fetchVersions = async () => {
        setLoading(true);
        setError(null);
        try {
            const query = platformFilter ? `?platform=${platformFilter}` : '';
            const data = await apiClient<AppVersion[]>(`/superadmin/app-versions${query}`, { method: "GET" });
            setVersions(Array.isArray(data) ? data : []);
        } catch (e: any) {
            setError(e?.message || "Failed to load versions");
        } finally {
            setLoading(false);
        }
    };

    React.useEffect(() => {
        fetchVersions();
    }, [platformFilter]);

    const fetchLastUrls = async () => {
        const entries = await Promise.all((['android', 'ios'] as const).map(async (p) => {
            const data = await apiClient<AppVersion[]>(`/superadmin/app-versions?platform=${p}`, { method: "GET" }).catch(() => []);
            const url = (Array.isArray(data) ? data : []).find((v) => v.store_url)?.store_url || '';
            return [p, url] as const;
        }));
        setLastUrls(Object.fromEntries(entries));
    };

    React.useEffect(() => {
        fetchLastUrls();
    }, []);

    React.useEffect(() => {
        apiClient<Org[]>("/superadmin/organizations", { method: "GET" })
            .then((data) => setOrgs(Array.isArray(data) ? data : []))
            .catch(() => setOrgs([]));
    }, []);

    const orgName = (id: number) => orgs.find((o) => Number(o.id) === id)?.organization_name || `Org #${id}`;
    const rules = form.org_rules || [];
    const addRule = () => {
        const id = Number(pickOrg);
        if (!id || rules.some((r) => r.organization_id === id)) return;
        setForm({ ...form, org_rules: [...rules, { organization_id: id, is_major: !form.is_major }] });
        setPickOrg('');
    };
    const setRule = (id: number, major: boolean) =>
        setForm({ ...form, org_rules: rules.map((r) => (r.organization_id === id ? { ...r, is_major: major } : r)) });
    const removeRule = (id: number) => setForm({ ...form, org_rules: rules.filter((r) => r.organization_id !== id) });

    const openModal = (version?: AppVersion) => {
        setPickOrg('');
        if (version) {
            setForm({ ...version, is_major: !!version.is_major, is_active: !!version.is_active, org_rules: version.org_rules || [] });
        } else {
            const platform = platformFilter || 'android';
            setForm({
                platform,
                version: '',
                build_number: 0,
                is_major: false,
                is_active: true,
                store_url: lastUrls[platform] || '',
                features: '',
                org_rules: [],
            });
        }
        setShowModal(true);
    };

    // New release from an old one: same platform, store link, default and org exceptions, with the next build number.
    // Version and "What's new" are left empty because they change every release.
    const cloneVersion = (v: AppVersion) => {
        setPickOrg('');
        setForm({
            platform: v.platform,
            version: '',
            build_number: (Number(v.build_number) || 0) + 1,
            is_major: !!v.is_major,
            is_active: true,
            store_url: v.store_url || lastUrls[v.platform] || '',
            features: '',
            org_rules: (v.org_rules || []).map((r) => ({ ...r })),
        });
        setShowModal(true);
    };

    // On a new release, switching platform swaps in that platform's link unless one was typed by hand.
    const changePlatform = (platform: 'android' | 'ios') => {
        const typed = form.store_url && form.store_url !== lastUrls[form.platform];
        setForm({ ...form, platform, store_url: form.id || typed ? form.store_url : lastUrls[platform] || '' });
    };

    const saveVersion = async () => {
        try {
            if (!form.version || !form.store_url) {
                alert("Version and Store URL are required");
                return;
            }

            // Every listed organization is saved as shown, even one that matches the default: dropping it
            // made exceptions vanish after the default was switched to the same value.
            const body = {
                ...form,
                org_rules: rules.map((r) => ({ organization_id: r.organization_id, is_major: r.is_major })),
            };
            if (form.id) {
                await apiClient(`/superadmin/app-versions/${form.id}`, { method: "PUT", body });
            } else {
                await apiClient("/superadmin/app-versions", { method: "POST", body });
            }
            setShowModal(false);
            fetchVersions();
            fetchLastUrls();
        } catch (e: any) {
            alert(e?.message || "Save failed");
        }
    };

    return (
        <section>
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold text-black">App Versions</h1>
                <button className="px-4 py-2 rounded bg-black text-white hover:bg-gray-800" onClick={() => openModal()}>Publish New Version</button>
            </div>
            <p className="mt-2 text-black">Manage forced updates for Android and iOS apps. Each release has a default for all organizations, with optional per-organization exceptions.</p>

            <div className="mt-4 flex gap-4">
                <button onClick={() => setPlatformFilter('')} className={`px-3 py-1 rounded border ${!platformFilter ? 'bg-gray-200' : ''}`}>All</button>
                <button onClick={() => setPlatformFilter('android')} className={`px-3 py-1 rounded border ${platformFilter === 'android' ? 'bg-gray-200' : ''}`}>Android</button>
                <button onClick={() => setPlatformFilter('ios')} className={`px-3 py-1 rounded border ${platformFilter === 'ios' ? 'bg-gray-200' : ''}`}>iOS</button>
            </div>

            {loading && <div className="mt-4 text-black">Loading...</div>}
            {error && <div className="mt-4 text-red-600">{error}</div>}

            <div className="mt-4 overflow-auto border rounded">
                <table className="min-w-full text-left text-black">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="px-3 py-2">Platform</th>
                            <th className="px-3 py-2">Version</th>
                            <th className="px-3 py-2">Build</th>
                            <th className="px-3 py-2">Type</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2">Store URL</th>
                            <th className="px-3 py-2">Created At</th>
                            <th className="px-3 py-2" />
                        </tr>
                    </thead>
                    <tbody>
                        {versions.map((v) => (
                            <tr key={v.id} className="border-t">
                                <td className="px-3 py-2 capitalize">{v.platform}</td>
                                <td className="px-3 py-2 font-medium">{v.version}</td>
                                <td className="px-3 py-2">{v.build_number}</td>
                                <td className="px-3 py-2">
                                    {v.is_major ? (
                                        <span className="px-2 py-1 text-xs rounded bg-black text-white font-bold">Mandatory</span>
                                    ) : (
                                        <span className="px-2 py-1 text-xs rounded border border-black text-black">Optional</span>
                                    )}
                                    {(v.org_rules || []).length > 0 && (
                                        <div
                                            className="mt-1 text-xs text-gray-600"
                                            title={(v.org_rules || []).map((r) => `${r.organization_name || orgName(r.organization_id)}: ${ruleLabel(r.is_major)}`).join('\n')}
                                        >
                                            {(v.org_rules || []).length} org exception{(v.org_rules || []).length > 1 ? 's' : ''}
                                        </div>
                                    )}
                                </td>
                                <td className="px-3 py-2">
                                    {v.is_active ? (
                                        <span className="px-2 py-1 text-xs rounded bg-green-100 text-green-800">Active</span>
                                    ) : (
                                        <span className="px-2 py-1 text-xs rounded bg-gray-100 text-gray-600">Inactive</span>
                                    )}
                                </td>
                                <td className="px-3 py-2 max-w-xs truncate" title={v.store_url}>
                                    <a href={v.store_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">Link</a>
                                </td>
                                <td className="px-3 py-2 text-sm text-gray-500">
                                    {v.created_at ? new Date(v.created_at).toLocaleString() : '-'}
                                </td>
                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                    <button
                                        onClick={() => cloneVersion(v)}
                                        className="text-black hover:underline text-sm font-medium"
                                        title="Publish a new version with this one's store link and update rules"
                                    >
                                        Clone
                                    </button>
                                    <button
                                        onClick={() => openModal(v)}
                                        className="ml-3 text-black hover:underline text-sm font-medium"
                                    >
                                        Edit
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {versions.length === 0 && !loading && (
                            <tr>
                                <td colSpan={8} className="px-3 py-4 text-center">No versions found.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/40" onClick={() => setShowModal(false)} />
                    <div className="relative w-full max-w-lg rounded bg-white shadow-lg">
                        <div className="flex items-center justify-between border-b p-4">
                            <h2 className="text-lg font-semibold text-black">{form.id ? 'Edit Version' : 'Publish New Version'}</h2>
                            <button className="text-black hover:opacity-80" onClick={() => setShowModal(false)}>✕</button>
                        </div>

                        <div className="p-4 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-black">Platform</label>
                                <select
                                    className="mt-1 w-full rounded border px-3 py-2 text-black"
                                    value={form.platform}
                                    onChange={(e) => changePlatform(e.target.value as 'android' | 'ios')}
                                >
                                    <option value="android">Android</option>
                                    <option value="ios">iOS</option>
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-black">Version (e.g. 1.0.5)</label>
                                    <input
                                        type="text"
                                        className="mt-1 w-full rounded border px-3 py-2 text-black"
                                        value={form.version}
                                        onChange={(e) => setForm({ ...form, version: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-black">Build Number</label>
                                    <input
                                        type="number"
                                        className="mt-1 w-full rounded border px-3 py-2 text-black"
                                        value={form.build_number}
                                        onChange={(e) => setForm({ ...form, build_number: Number(e.target.value) })}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-black">Default for all organizations</label>
                                <div className="mt-1 flex gap-4">
                                    {[true, false].map((major) => (
                                        <label key={String(major)} className="flex items-center gap-2 text-sm text-black">
                                            <input
                                                type="radio"
                                                name="isMajor"
                                                className="h-4 w-4"
                                                checked={form.is_major === major}
                                                onChange={() => setForm({ ...form, is_major: major })}
                                            />
                                            {major ? 'Mandatory (force update)' : 'Optional (can skip)'}
                                        </label>
                                    ))}
                                </div>
                                <p className="text-xs text-gray-500 mt-1">Also used on the login screen, before the organization is known.</p>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-black">Organization exceptions</label>
                                <div className="mt-1 flex gap-2">
                                    <select
                                        className="flex-1 rounded border px-3 py-2 text-black"
                                        value={pickOrg}
                                        onChange={(e) => setPickOrg(e.target.value)}
                                    >
                                        <option value="">Choose organization…</option>
                                        {orgs
                                            .filter((o) => !rules.some((r) => r.organization_id === Number(o.id)))
                                            .map((o) => (
                                                <option key={o.id} value={o.id}>{o.organization_name}</option>
                                            ))}
                                    </select>
                                    <button type="button" className="px-3 py-2 rounded border text-black disabled:opacity-40" disabled={!pickOrg} onClick={addRule}>Add</button>
                                </div>
                                {rules.length > 0 && (
                                    <ul className="mt-2 divide-y border rounded">
                                        {rules.map((r) => (
                                            <li key={r.organization_id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm text-black">
                                                <span className="truncate">{r.organization_name || orgName(r.organization_id)}</span>
                                                <div className="flex items-center gap-2">
                                                    <select
                                                        className="rounded border px-2 py-1 text-black"
                                                        value={r.is_major ? '1' : '0'}
                                                        onChange={(e) => setRule(r.organization_id, e.target.value === '1')}
                                                    >
                                                        <option value="1">Mandatory</option>
                                                        <option value="0">Optional</option>
                                                    </select>
                                                    <button type="button" className="text-black hover:opacity-70" onClick={() => removeRule(r.organization_id)} aria-label="Remove">✕</button>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <p className="text-xs text-gray-500 mt-1">
                                    Other organizations follow the default ({ruleLabel(form.is_major).toLowerCase()}). A user who skipped a mandatory release is still forced to update.
                                </p>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-black">Store URL</label>
                                <input
                                    type="text"
                                    className="mt-1 w-full rounded border px-3 py-2 text-black"
                                    value={form.store_url}
                                    onChange={(e) => setForm({ ...form, store_url: e.target.value })}
                                    placeholder="https://play.google.com/..."
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-black">What's New (Features)</label>
                                <textarea
                                    className="mt-1 w-full rounded border px-3 py-2 text-black"
                                    rows={4}
                                    value={form.features || ''}
                                    onChange={(e) => setForm({ ...form, features: e.target.value })}
                                    placeholder="- New Dashboard UI&#10;- Improved Performance&#10;- Bug Fixes"
                                />
                                <p className="text-xs text-gray-500 mt-1">Use bullet points for better readability in the app.</p>
                            </div>

                            <div className="bg-yellow-50 p-3 rounded text-sm text-yellow-800">
                                ⚠️ Publishing this will automatically mark previous versions of {form.platform} as inactive.
                            </div>
                        </div>

                        <div className="p-4 flex items-center justify-end gap-2 border-t">
                            <button className="px-4 py-2 rounded border text-black" onClick={() => setShowModal(false)}>Cancel</button>
                            <button className="px-4 py-2 rounded bg-black text-white hover:bg-gray-800" onClick={saveVersion}>{form.id ? 'Save Changes' : 'Publish'}</button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
