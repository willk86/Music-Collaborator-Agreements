"use client";

import { useState, type FormEvent } from "react";

export default function SetupPage() {
  const [adminPassword, setAdminPassword] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("The account passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPassword, email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Setup failed.");
        return;
      }

      window.location.assign("/");
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-950 px-6 py-10">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-6 rounded-xl border border-gray-800 bg-gray-900 p-8"
      >
        <div>
          <h1 className="text-2xl font-semibold text-white">
            Create your account
          </h1>
          <p className="mt-2 text-sm text-gray-400">
            Initial setup transfers your existing projects and collaborators
            to this account. This setup can only be completed once.
          </p>
        </div>

        <div>
          <label htmlFor="adminPassword" className="mb-2 block text-sm text-gray-300">
            Existing administrator password
          </label>
          <input
            id="adminPassword"
            type="password"
            autoComplete="current-password"
            required
            value={adminPassword}
            onChange={(event) => setAdminPassword(event.target.value)}
            className="w-full rounded-md border border-gray-700 bg-gray-950 px-3 py-3 text-white outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label htmlFor="email" className="mb-2 block text-sm text-gray-300">
            Account email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-md border border-gray-700 bg-gray-950 px-3 py-3 text-white outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-2 block text-sm text-gray-300">
            New account password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={256}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-md border border-gray-700 bg-gray-950 px-3 py-3 text-white outline-none focus:border-blue-500"
          />
          <p className="mt-1 text-xs text-gray-500">At least 12 characters.</p>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="mb-2 block text-sm text-gray-300">
            Confirm new password
          </label>
          <input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={256}
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className="w-full rounded-md border border-gray-700 bg-gray-950 px-3 py-3 text-white outline-none focus:border-blue-500"
          />
        </div>

        {error && (
          <p className="text-sm text-red-400" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Create account"}
        </button>
      </form>
    </main>
  );
}
