"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import type { AppRole } from "@/types/domain";

interface ManagedUser {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  full_name: string;
  email: string;
  role: AppRole;
  is_active: boolean;
  created_at: string;
}

const ALL_ROLES: Array<{ value: AppRole; label: string }> = [
  { value: "super_admin", label: "Super Admin" },
  { value: "administrator", label: "Administrator" },
  { value: "donation_manager", label: "Donation Manager" },
  { value: "campaign_manager", label: "Campaign Manager" },
  { value: "auditor", label: "Auditor" },
];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [actorRole, setActorRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AppRole>("donation_manager");
  const [submitting, setSubmitting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/admin/users");
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Unable to load users.");
      setLoading(false);
      return;
    }
    setUsers(json.users ?? []);
    setActorRole(json.actorRole ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const assignableRoles =
    actorRole === "super_admin"
      ? ALL_ROLES
      : ALL_ROLES.filter((r) => r.value !== "super_admin");

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (password.trim().length < 8 || password !== password.trim()) {
      setError(
        "Temporary password must be at least 8 non-space characters with no leading or trailing spaces."
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);

    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: firstName,
        last_name: lastName,
        email,
        password,
        role,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);

    if (!res.ok) {
      setError(json.error || "Failed to create user.");
      return;
    }

    setMessage(
      `Account created for ${json.user.email} (${json.user.role}).`
    );
    setFirstName("");
    setLastName("");
    setEmail("");
    setPassword("");
    setRole("donation_manager");
    await loadUsers();
  }

  async function handleToggleActive(u: ManagedUser) {
    setError(null);
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to update user.");
      return;
    }
    await loadUsers();
  }

  async function handleRoleChange(u: ManagedUser, nextRole: AppRole) {
    setError(null);
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to update role.");
      return;
    }
    setMessage(`Updated ${u.email} role to ${nextRole}.`);
    await loadUsers();
  }

  return (
    <div className="min-h-screen bg-white">
      <AdminTopBar title="User & Role Management" />

      <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-8">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {message}
          </div>
        )}

        {actorRole && (
        <form
          onSubmit={handleCreateUser}
          autoComplete="off"
          className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div>
            <h1 className="text-lg font-bold text-stone-900">
              Create Staff Login
            </h1>
            <p className="text-xs text-stone-500">
              {actorRole === "super_admin"
                ? "As Super Admin, you can create Super Admin, Administrator, Donation Manager, Campaign Manager, and Auditor accounts."
                : "As Administrator, you can create Administrator, Donation Manager, Campaign Manager, and Auditor accounts (Super Admin accounts require Super Admin)."}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                First Name *
              </label>
              <input
                required
                minLength={1}
                maxLength={80}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First name"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Last Name *
              </label>
              <input
                required
                minLength={1}
                maxLength={80}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last name"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Email Address *
              </label>
              <input
                type="email"
                name="new_staff_email"
                autoComplete="off"
                required
                maxLength={200}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@sanatanlethbridge.com"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Temporary Password (min 8 chars) *
              </label>
              <input
                type="password"
                name="new_staff_temp_password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
                pattern="^\S(?:.*\S)?$"
                title="At least 8 non-space characters with no leading or trailing spaces"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Role *
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as AppRole)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {assignableRoles.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
          >
            {submitting ? "Creating..." : "Create User Account"}
          </button>
        </form>
        )}

        {actorRole && (
        <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-stone-900">
            Active User Accounts
          </h2>
          {loading ? (
            <p className="text-sm text-stone-500">Loading users...</p>
          ) : users.length === 0 ? (
            <p className="text-sm text-stone-500">No user profiles found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-stone-200 text-sm">
                <thead className="bg-amber-50/70 text-left text-xs font-semibold uppercase text-stone-600">
                  <tr>
                    <th className="px-3 py-2.5">Name</th>
                    <th className="px-3 py-2.5">Email</th>
                    <th className="px-3 py-2.5">Role</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {users.map((u) => {
                    const lockedForAdmin =
                      u.role === "super_admin" && actorRole !== "super_admin";
                    return (
                      <tr key={u.id}>
                        <td className="px-3 py-2.5 font-medium text-stone-900">
                          {u.full_name}
                        </td>
                        <td className="px-3 py-2.5 text-stone-600">
                          {u.email}
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            disabled={lockedForAdmin}
                            value={u.role}
                            onChange={(e) =>
                              void handleRoleChange(
                                u,
                                e.target.value as AppRole
                              )
                            }
                            aria-label={`Role for ${u.email}`}
                            className="rounded-md border border-stone-300 px-2 py-1 text-xs disabled:opacity-60"
                          >
                            {ALL_ROLES.filter(
                              (r) =>
                                actorRole === "super_admin" ||
                                r.value !== "super_admin" ||
                                u.role === "super_admin"
                            ).map((r) => (
                              <option key={r.value} value={r.value}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              u.is_active
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-stone-100 text-stone-600"
                            }`}
                          >
                            {u.is_active ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          {!lockedForAdmin && (
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(u)}
                              className="rounded border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                            >
                              {u.is_active ? "Disable" : "Enable"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        )}
      </main>
    </div>
  );
}
