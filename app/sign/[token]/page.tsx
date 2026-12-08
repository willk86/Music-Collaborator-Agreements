"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";

type SigningData = {
  agreement: {
    id: string;
    version: number;
    contentHash: string | null;
    snapshot: {
      project: {
        name: string;
        projectType: string;
        plannedReleaseDate: string | null;
      };
      collaborators: {
        projectCollaboratorId: string;
        artistName: string;
        legalName: string | null;
      }[];
      tracks: {
        id: string;
        title: string;
        artistDisplayName: string;
        contributions: {
          artistName: string;
          role: string;
        }[];
        splits: {
          projectCollaboratorId: string;
          artistName: string;
          percentage: number;
        }[];
        totalAllocation: number;
      }[];
      revenueCalculation: {
        description: string;
      };
    };
  };
  signer: {
    projectCollaboratorId: string;
    artistName: string;
    legalName: string | null;
    email: string | null;
    signerName: string;
  };
};

export default function SigningPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [data, setData] = useState<SigningData | null>(null);
  const [signerName, setSignerName] = useState("");
  const [signatureData, setSignatureData] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    async function loadAgreement() {
      try {
        const response = await fetch(`/api/signing/${token}`, {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load agreement.");
        }

        setData(result);
        setSignerName(result.signer.signerName || "");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load agreement.",
        );
      } finally {
        setLoading(false);
      }
    }

    if (token) {
      loadAgreement();
    }
  }, [token]);

  async function handleSign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!data || submitting) return;

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/agreements/${data.agreement.id}/sign`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            token,
            signerName,
            signatureData,
          }),
        },
      );

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "Signing failed.");
      }

      const pdfBlob = await response.blob();

      const downloadUrl = URL.createObjectURL(pdfBlob);

      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `signed-agreement-${data.agreement.version}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(downloadUrl);

      setSuccess(
        "Your signature has been recorded. Your signed PDF has been downloaded.",
      );

      setData(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signing failed.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <main className="p-8">Loading agreement...</main>;
  }

  if (error && !data) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <h1 className="text-2xl font-bold">Signing link unavailable</h1>
        <p className="mt-3 text-red-600">{error}</p>
      </main>
    );
  }

  if (success) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <h1 className="text-2xl font-bold">Agreement signed</h1>
        <p className="mt-3">{success}</p>
        <p className="mt-2">You may now close this page.</p>
      </main>
    );
  }

  if (!data) return null;

  const snapshot = data.agreement.snapshot;

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-6">
      <header>
        <p className="text-sm text-gray-500">
          Collaborator agreement · Version {data.agreement.version}
        </p>
        <h1 className="mt-2 text-3xl font-bold">{snapshot.project.name}</h1>
        <p className="mt-2 text-gray-600">
          Please review the agreement and your contribution details before
          signing.
        </p>
      </header>

      <section className="rounded-lg border p-5">
        <h2 className="text-xl font-semibold">Project details</h2>
        <p className="mt-3">
          <strong>Project type:</strong> {snapshot.project.projectType}
        </p>
        <p>
          <strong>Planned release:</strong>{" "}
          {snapshot.project.plannedReleaseDate
            ? new Date(snapshot.project.plannedReleaseDate).toLocaleDateString()
            : "Not specified"}
        </p>
      </section>

      <section className="rounded-lg border p-5">
        <h2 className="text-xl font-semibold">Collaborators</h2>
        <ul className="mt-3 space-y-2">
          {snapshot.collaborators.map((collaborator) => (
            <li key={collaborator.projectCollaboratorId}>
              {collaborator.artistName}
              {collaborator.legalName ? ` (${collaborator.legalName})` : ""}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-5">
        <h2 className="text-xl font-semibold">
          Tracks and contribution splits
        </h2>

        {snapshot.tracks.map((track) => (
          <article key={track.id} className="rounded-lg border p-5">
            <h3 className="text-lg font-semibold">{track.title}</h3>
            <p className="text-sm text-gray-500">{track.artistDisplayName}</p>

            <h4 className="mt-4 font-medium">Contributions</h4>
            <ul className="mt-2 space-y-1">
              {track.contributions.map((contribution, index) => (
                <li
                  key={`${contribution.artistName}-${contribution.role}-${index}`}
                >
                  {contribution.artistName} — {contribution.role}
                </li>
              ))}
            </ul>

            <h4 className="mt-4 font-medium">Revenue allocation</h4>
            <ul className="mt-2 space-y-1">
              {track.splits.map((split) => (
                <li key={split.projectCollaboratorId}>
                  {split.artistName} — {split.percentage}%
                </li>
              ))}
            </ul>

            <p className="mt-3 text-sm font-medium">
              Total: {track.totalAllocation}%
            </p>
          </article>
        ))}
      </section>

      <section className="rounded-lg border p-5">
        <h2 className="text-xl font-semibold">Revenue calculation</h2>
        <p className="mt-3">{snapshot.revenueCalculation.description}</p>
      </section>

      <section className="rounded-lg border p-5">
        <h2 className="text-xl font-semibold">Your signature</h2>
        <p className="mt-2 text-sm text-gray-600">
          Signing as {data.signer.artistName}
        </p>

        <form onSubmit={handleSign} className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block font-medium">Legal name</label>
            <input
              value={signerName}
              onChange={(event) => setSignerName(event.target.value)}
              required
              maxLength={200}
              className="w-full rounded-md border p-3"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium">
              Type your signature
            </label>
            <input
              value={signatureData}
              onChange={(event) => setSignatureData(event.target.value)}
              required
              maxLength={20000}
              placeholder="Type your full name"
              className="w-full rounded-md border p-3"
            />
          </div>

          <p className="text-sm text-gray-600">
            By submitting, you confirm that you have reviewed this agreement and
            agree to its terms.
          </p>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-black px-5 py-3 text-white disabled:opacity-50"
          >
            {submitting ? "Signing..." : "Sign agreement"}
          </button>
        </form>
      </section>
    </main>
  );
}
