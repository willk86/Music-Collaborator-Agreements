"use client";

import { useEffect, useState, type FormEvent } from "react";

const ROLE_WEIGHTS: Record<string, number> = {
  lyrics: 40,
  production: 30,
  mixing: 20,
  mastering: 10,
};

const ROLES = ["lyrics", "production", "mixing", "mastering"];

type Contribution = {
  id?: string;
  collaboratorId: string;
  role: string;
  collaborator: {
    artistName: string;
  };
};

type Track = {
  id: string;
  title: string;
  artistDisplayName: string;
  contributions: Contribution[];
};

type Collaborator = {
  id: string;
  artistName: string;
  legalName?: string | null;
  email?: string | null;
};

type Project = {
  id: string;
  name: string;
  status: string;
  tracks: Track[];
  collaborators: Collaborator[];
};

function calculateSplits(contributions: Contribution[]) {
  const totals: Record<string, number> = {};

  for (const role of ROLES) {
    const members = contributions.filter((c) => c.role === role);
    if (!members.length) continue;

    const share = ROLE_WEIGHTS[role] / members.length;

    for (const member of members) {
      const name = member.collaborator.artistName;
      totals[name] = (totals[name] || 0) + share;
    }
  }

  return totals;
}

export default function Home() {
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [savingTrackId, setSavingTrackId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState("");
  const [collaboratorForm, setCollaboratorForm] = useState({
    artistName: "",
    legalName: "",
    email: "",
  });
  const [editingCollaboratorId, setEditingCollaboratorId] = useState<
    string | null
  >(null);
  const [savingCollaborator, setSavingCollaborator] = useState(false);
  const [collaboratorMessage, setCollaboratorMessage] = useState("");

  useEffect(() => {
    async function fetchProject() {
      try {
        const response = await fetch("/api/projects");

        if (!response.ok) throw new Error("Failed to load projects.");

        const projects: Project[] = await response.json();
        const sls = projects.find((item) => item.name === "SLS");

        if (!sls) throw new Error("SLS project not found.");

        setProject(sls);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
    }

    fetchProject();
  }, []);

  function updateTrack(trackId: string, updater: (track: Track) => Track) {
    setProject((current) => {
      if (!current) return current;

      return {
        ...current,
        tracks: current.tracks.map((track) =>
          track.id === trackId ? updater(track) : track,
        ),
      };
    });
  }

  function addContribution(trackId: string) {
    if (!project) return;

    const firstCollaborator = project.collaborators[0];

    if (!firstCollaborator) return;

    updateTrack(trackId, (track) => ({
      ...track,
      contributions: [
        ...track.contributions,
        {
          collaboratorId: firstCollaborator.id,
          role: "lyrics",
          collaborator: {
            artistName: firstCollaborator.artistName,
          },
        },
      ],
    }));
  }

  function removeContribution(trackId: string, index: number) {
    updateTrack(trackId, (track) => ({
      ...track,
      contributions: track.contributions.filter((_, i) => i !== index),
    }));
  }

  function changeContribution(
    trackId: string,
    index: number,
    field: "collaboratorId" | "role",
    value: string,
  ) {
    if (!project) return;

    updateTrack(trackId, (track) => ({
      ...track,
      contributions: track.contributions.map((contribution, i) => {
        if (i !== index) return contribution;

        if (field === "collaboratorId") {
          const collaborator = project.collaborators.find(
            (item) => item.id === value,
          );

          if (!collaborator) return contribution;

          return {
            ...contribution,
            collaboratorId: value,
            collaborator: {
              artistName: collaborator.artistName,
            },
          };
        }

        return {
          ...contribution,
          role: value,
        };
      }),
    }));
  }

  async function saveTrack(track: Track) {
    if (!project) return;

    setSavingTrackId(track.id);
    setSaveMessage("");
    setError("");

    try {
      const response = await fetch(`/api/tracks/${track.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          artistDisplayName: track.artistDisplayName,
          contributions: track.contributions.map((contribution) => ({
            collaboratorId: contribution.collaboratorId,
            role: contribution.role,
          })),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to save track.");
      }

      setProject((current) => {
        if (!current) return current;

        return {
          ...current,
          tracks: current.tracks.map((item) =>
            item.id === track.id ? result : item,
          ),
        };
      });

      setEditingTrackId(null);
      setSaveMessage(`${track.title} saved successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSavingTrackId(null);
    }
  }

  async function saveCollaborator(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!project) return;

    setSavingCollaborator(true);
    setError("");
    setCollaboratorMessage("");

    const isEditing = editingCollaboratorId !== null;

    try {
      const response = await fetch(
        isEditing
          ? `/api/collaborators/${editingCollaboratorId}`
          : "/api/collaborators",
        {
          method: isEditing ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(collaboratorForm),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to save collaborator.");
      }

      setProject((current) => {
        if (!current) return current;

        return {
          ...current,
          collaborators: isEditing
            ? current.collaborators.map((item) =>
                item.id === result.id ? result : item,
              )
            : [...current.collaborators, result],
          tracks: current.tracks.map((track) => ({
            ...track,
            contributions: track.contributions.map((contribution) =>
              contribution.collaboratorId === result.id
                ? {
                    ...contribution,
                    collaborator: { artistName: result.artistName },
                  }
                : contribution,
            ),
          })),
        };
      });

      setCollaboratorForm({
        artistName: "",
        legalName: "",
        email: "",
      });

      setEditingCollaboratorId(null);

      setCollaboratorMessage(
        isEditing
          ? "Collaborator updated successfully."
          : "Collaborator added successfully.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save collaborator.",
      );
    } finally {
      setSavingCollaborator(false);
    }
  }

  function editCollaborator(collaborator: Collaborator) {
    setEditingCollaboratorId(collaborator.id);

    setCollaboratorForm({
      artistName: collaborator.artistName,
      legalName: collaborator.legalName || "",
      email: collaborator.email || "",
    });

    setCollaboratorMessage("");
    setError("");
  }

  function cancelCollaboratorEdit() {
    setEditingCollaboratorId(null);

    setCollaboratorForm({
      artistName: "",
      legalName: "",
      email: "",
    });
  }

  if (loading) return <main style={{ padding: 40 }}>Loading SLS...</main>;

  if (error && !project) {
    return <main style={{ padding: 40 }}>Error: {error}</main>;
  }

  if (!project) return <main style={{ padding: 40 }}>Project not found.</main>;

  return (
    <main
      style={{
        maxWidth: 1000,
        margin: "0 auto",
        padding: "40px 20px",
      }}
    >
      <header style={{ marginBottom: 40 }}>
        <h1 style={{ fontSize: 32 }}>SLS Collaborator Agreements</h1>
        <h2 style={{ fontSize: 24 }}>{project.name}</h2>
        <p>Status: {project.status}</p>
      </header>

      <section style={{ marginBottom: 40 }}>
        <h2>Collaborators</h2>

        <div style={{ display: "grid", gap: 16, marginBottom: 24 }}>
          {project.collaborators.map((collaborator) => (
            <div
              key={collaborator.id}
              style={{
                border: "1px solid #888",
                borderRadius: 8,
                padding: 16,
              }}
            >
              <strong>{collaborator.artistName}</strong>

              {collaborator.legalName && (
                <p>Legal name: {collaborator.legalName}</p>
              )}

              {collaborator.email && <p>Email: {collaborator.email}</p>}

              <button
                onClick={() => editCollaborator(collaborator)}
                style={{ padding: "8px 12px", marginTop: 8 }}
              >
                Edit collaborator
              </button>
            </div>
          ))}
        </div>

        <h3>
          {editingCollaboratorId ? "Edit collaborator" : "Add collaborator"}
        </h3>

        <form
          onSubmit={saveCollaborator}
          style={{
            display: "grid",
            gap: 12,
            maxWidth: 450,
          }}
        >
          <label>
            Artist name *
            <input
              required
              value={collaboratorForm.artistName}
              onChange={(e) =>
                setCollaboratorForm((current) => ({
                  ...current,
                  artistName: e.target.value,
                }))
              }
              placeholder="e.g. Yung Shugo"
              style={{ display: "block", width: "100%", padding: 8 }}
            />
          </label>

          <label>
            Legal name
            <input
              value={collaboratorForm.legalName}
              onChange={(e) =>
                setCollaboratorForm((current) => ({
                  ...current,
                  legalName: e.target.value,
                }))
              }
              placeholder="Full legal name"
              style={{ display: "block", width: "100%", padding: 8 }}
            />
          </label>

          <label>
            Email
            <input
              type="email"
              value={collaboratorForm.email}
              onChange={(e) =>
                setCollaboratorForm((current) => ({
                  ...current,
                  email: e.target.value,
                }))
              }
              placeholder="collaborator@example.com"
              style={{ display: "block", width: "100%", padding: 8 }}
            />
          </label>

          <div style={{ display: "flex", gap: 12 }}>
            <button
              type="submit"
              disabled={savingCollaborator}
              style={{ padding: "10px 16px" }}
            >
              {savingCollaborator
                ? "Saving..."
                : editingCollaboratorId
                  ? "Save collaborator"
                  : "Add collaborator"}
            </button>

            {editingCollaboratorId && (
              <button
                type="button"
                onClick={cancelCollaboratorEdit}
                style={{ padding: "10px 16px" }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {collaboratorMessage && (
          <p style={{ color: "green" }}>{collaboratorMessage}</p>
        )}
      </section>

      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {saveMessage && <p style={{ color: "green" }}>{saveMessage}</p>}

      <section>
        <h2>Tracks</h2>

        <div style={{ display: "grid", gap: 24 }}>
          {project.tracks.map((track) => {
            const splits = calculateSplits(track.contributions);
            const missingRoles = ROLES.filter(
              (role) => !track.contributions.some((c) => c.role === role),
            );
            const totalSplit = Object.values(splits).reduce(
              (sum, share) => sum + share,
              0,
            );
            const isEditing = editingTrackId === track.id;

            return (
              <article
                key={track.id}
                style={{
                  border: "1px solid #888",
                  borderRadius: 12,
                  padding: 24,
                }}
              >
                <h3 style={{ fontSize: 22 }}>{track.title}</h3>

                {isEditing ? (
                  <>
                    <label>
                      Artist display name
                      <input
                        value={track.artistDisplayName}
                        onChange={(e) =>
                          updateTrack(track.id, (item) => ({
                            ...item,
                            artistDisplayName: e.target.value,
                          }))
                        }
                        style={{
                          display: "block",
                          width: "100%",
                          padding: 8,
                          marginTop: 8,
                          marginBottom: 20,
                        }}
                      />
                    </label>

                    <h4>Edit Contributions</h4>

                    {track.contributions.map((contribution, index) => (
                      <div
                        key={`${track.id}-${index}`}
                        style={{
                          display: "flex",
                          gap: 8,
                          flexWrap: "wrap",
                          marginBottom: 12,
                        }}
                      >
                        <select
                          value={contribution.collaboratorId}
                          onChange={(e) =>
                            changeContribution(
                              track.id,
                              index,
                              "collaboratorId",
                              e.target.value,
                            )
                          }
                        >
                          {project.collaborators.map((collaborator) => (
                            <option
                              key={collaborator.id}
                              value={collaborator.id}
                            >
                              {collaborator.artistName}
                            </option>
                          ))}
                        </select>

                        <select
                          value={contribution.role}
                          onChange={(e) =>
                            changeContribution(
                              track.id,
                              index,
                              "role",
                              e.target.value,
                            )
                          }
                        >
                          {ROLES.map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                        </select>

                        <button
                          onClick={() => removeContribution(track.id, index)}
                          style={{ padding: "6px 12px" }}
                        >
                          Remove
                        </button>
                      </div>
                    ))}

                    <button
                      onClick={() => addContribution(track.id)}
                      style={{ marginTop: 8, padding: "8px 12px" }}
                    >
                      + Add contribution
                    </button>

                    <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
                      <button
                        disabled={savingTrackId === track.id}
                        onClick={() => saveTrack(track)}
                        style={{ padding: "10px 16px" }}
                      >
                        {savingTrackId === track.id
                          ? "Saving..."
                          : "Save changes"}
                      </button>

                      <button
                        onClick={() => setEditingTrackId(null)}
                        style={{ padding: "10px 16px" }}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p>Artist: {track.artistDisplayName}</p>

                    <h4>Contributions</h4>
                    <ul>
                      {track.contributions.map((contribution, index) => (
                        <li key={`${track.id}-${index}`}>
                          {contribution.collaborator.artistName} —{" "}
                          {contribution.role}
                        </li>
                      ))}
                    </ul>

                    <h4>Proposed Revenue Splits</h4>

                    {missingRoles.length > 0 && (
                      <p style={{ color: "#e0a000", marginBottom: 12 }}>
                        Missing credits: {missingRoles.join(", ")}
                      </p>
                    )}

                    <p
                      style={{
                        color:
                          Math.abs(totalSplit - 100) < 0.01
                            ? "green"
                            : "#e0a000",
                        fontWeight: "bold",
                        marginBottom: 16,
                      }}
                    >
                      Total allocation: {totalSplit.toFixed(0)}%
                      {Math.abs(totalSplit - 100) < 0.01
                        ? " — Complete"
                        : " — Must equal 100%"}
                    </p>

                    {Object.entries(splits)
                      .sort((a, b) => b[1] - a[1])
                      .map(([name, share]) => (
                        <div
                          key={name}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: 12,
                          }}
                        >
                          <span>{name}</span>
                          <strong>{share.toFixed(0)}%</strong>
                        </div>
                      ))}

                    <div
                      style={{
                        height: 12,
                        display: "flex",
                        overflow: "hidden",
                        borderRadius: 6,
                        marginTop: 16,
                      }}
                    >
                      {Object.entries(splits).map(([name, share]) => (
                        <div
                          key={name}
                          title={`${name}: ${share}%`}
                          style={{
                            width: `${share}%`,
                            background: "#888",
                            borderRight: "1px solid #222",
                          }}
                        />
                      ))}
                    </div>

                    <button
                      onClick={() => {
                        setError("");
                        setSaveMessage("");
                        setEditingTrackId(track.id);
                      }}
                      style={{ padding: "10px 16px", marginTop: 20 }}
                    >
                      Edit track
                    </button>
                  </>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
