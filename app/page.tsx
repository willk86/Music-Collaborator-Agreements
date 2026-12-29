"use client";

import { useEffect, useState, type FormEvent } from "react";

const DEFAULT_ROLE_WEIGHTS: Record<string, number> = {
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

type GlobalCollaborator = {
  id: string;
  artistName: string;
  legalName?: string | null;
  email?: string | null;
  projects: {
    id: string;
    name: string;
  }[];
};

type Project = {
  id: string;
  name: string;
  projectType: string;
  plannedReleaseDate: string | null;
  status: string;
  roleWeights: Record<string, number>;
  tracks: Track[];
  collaborators: Collaborator[];
};

function calculateSplits(
  contributions: Contribution[],
  roleWeights: Record<string, number>,
) {
  const totals: Record<string, number> = {};

  for (const role of ROLES) {
    const members = contributions.filter((c) => c.role === role);
    if (!members.length) continue;

    const share = roleWeights[role] / members.length;

    for (const member of members) {
      const name = member.collaborator.artistName;
      totals[name] = (totals[name] || 0) + share;
    }
  }

  return totals;
}

type AgreementSignature = {
  id: string;
  projectCollaboratorId: string;
  signerName: string;
  signerEmail: string | null;
  signatureData: string | null;
  signedAt: string | null;
  signedPdf: {
    fileName: string;
    createdAt: string;
  } | null;
};

type SigningLink = {
  projectCollaboratorId: string;
  artistName: string;
  email: string | null;
  url: string;
};

type AgreementVersion = {
  id: string;
  version: number;
  status: string;
  snapshotJson: string;
  contentHash: string | null;
  createdAt: string;
  signatures: AgreementSignature[];
};

export default function Home() {
  const [project, setProject] = useState<Project | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [roleWeightsForm, setRoleWeightsForm] =
    useState<Record<string, number>>(DEFAULT_ROLE_WEIGHTS);

  const [savingRoleWeights, setSavingRoleWeights] = useState(false);
  const [roleWeightsMessage, setRoleWeightsMessage] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectType, setNewProjectType] = useState("ALBUM");
  const [creatingProject, setCreatingProject] = useState(false);
  const [projectMessage, setProjectMessage] = useState("");
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmationName, setDeleteConfirmationName] = useState("");
  const [deletingProject, setDeletingProject] = useState(false);
  const [deleteProjectMessage, setDeleteProjectMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [savingTrackId, setSavingTrackId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState("");
  const [newTrackTitle, setNewTrackTitle] = useState("");
  const [newTrackArtistDisplayName, setNewTrackArtistDisplayName] =
    useState("");
  const [creatingTrack, setCreatingTrack] = useState(false);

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

  const [globalCollaborators, setGlobalCollaborators] = useState<
    GlobalCollaborator[]
  >([]);
  const [keepCollaboratorId, setKeepCollaboratorId] = useState("");
  const [mergeCollaboratorId, setMergeCollaboratorId] = useState("");
  const [mergingCollaborators, setMergingCollaborators] = useState(false);
  const [mergeMessage, setMergeMessage] = useState("");
  const [loadingGlobalCollaborators, setLoadingGlobalCollaborators] =
    useState(false);

  const [agreements, setAgreements] = useState<AgreementVersion[]>([]);
  const [signingLinks, setSigningLinks] = useState<
    Record<string, SigningLink[]>
  >({});
  const [loadingAgreements, setLoadingAgreements] = useState(false);
  const [creatingAgreement, setCreatingAgreement] = useState(false);
  const [agreementMessage, setAgreementMessage] = useState("");
  const [agreementError, setAgreementError] = useState("");
  const [signingSignatureId, setSigningSignatureId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    async function fetchProjects() {
      try {
        const response = await fetch("/api/projects");

        if (!response.ok) {
          throw new Error("Failed to load projects.");
        }

        const data: Project[] = await response.json();

        setProjects(data);

        const activeProjects = data.filter(
          (item) => item.status !== "ARCHIVED",
        );

        const sls = activeProjects.find((item) => item.name === "SLS");
        const initialProject = sls || activeProjects[0] || data[0] || null;

        setProject(initialProject);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
    }

    fetchProjects();
  }, []);

  useEffect(() => {
    if (project) {
      setRoleWeightsForm(project.roleWeights);
      setRoleWeightsMessage("");
    }
  }, [project]);

  useEffect(() => {
    if (!project?.id) {
      setAgreements([]);
      return;
    }

    async function fetchAgreements() {
      setLoadingAgreements(true);
      setAgreementError("");
      setAgreementMessage("");

      try {
        const response = await fetch(
          `/api/agreements?projectId=${encodeURIComponent(project!.id)}`,
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to load agreements.");
        }

        setAgreements(data);
      } catch (err) {
        setAgreementError(
          err instanceof Error ? err.message : "Failed to load agreements.",
        );
      } finally {
        setLoadingAgreements(false);
      }
    }

    fetchAgreements();
  }, [project?.id]);

  async function createAgreement() {
    if (!project) return;

    setCreatingAgreement(true);
    setAgreementError("");
    setAgreementMessage("");

    try {
      const response = await fetch("/api/agreements", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          projectId: project.id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to create agreement.");
      }

      setAgreements((current) => [data, ...current]);

      setSigningLinks((current) => ({
        ...current,
        [data.id]: data.signingLinks || [],
      }));
      setAgreementMessage(
        `Agreement draft version ${data.version} created successfully.`,
      );
    } catch (err) {
      setAgreementError(
        err instanceof Error ? err.message : "Failed to create agreement.",
      );
    } finally {
      setCreatingAgreement(false);
    }
  }

  async function signAgreement(
    event: FormEvent<HTMLFormElement>,
    agreementId: string,
    projectCollaboratorId: string,
  ) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const signerName = String(formData.get("signerName") || "").trim();
    const signatureData = String(formData.get("signatureData") || "").trim();

    if (!signerName || !signatureData) {
      setAgreementError("Enter the signer name and signature.");
      return;
    }

    setSigningSignatureId(projectCollaboratorId);
    setAgreementError("");
    setAgreementMessage("");

    try {
      const response = await fetch(`/api/agreements/${agreementId}/sign`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          projectCollaboratorId,
          signerName,
          signatureData,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to submit signature.");
      }

      setAgreements((current) =>
        current.map((agreement) =>
          agreement.id === agreementId
            ? {
                ...agreement,
                status: data.status,
                signatures: agreement.signatures.map((signature) =>
                  signature.projectCollaboratorId === projectCollaboratorId
                    ? data.signature
                    : signature,
                ),
              }
            : agreement,
        ),
      );

      setAgreementMessage(
        `${signerName}'s signature was recorded. Preparing PDF...`,
      );

      const pdfResponse = await fetch(
        `/api/agreements/${agreementId}/pdf/${data.signature.id}`,
      );

      if (!pdfResponse.ok) {
        const pdfError = await pdfResponse.json();
        throw new Error(
          `Signature recorded, but PDF generation failed: ${
            pdfError.error || "Unknown error"
          }`,
        );
      }

      const pdfBlob = await pdfResponse.blob();
      const downloadUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = `Agreement_${agreementId}_${data.signature.id}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(downloadUrl);

      setAgreementMessage(
        `${signerName}'s signature was recorded and their individual PDF was downloaded.`,
      );
    } catch (err) {
      setAgreementError(
        err instanceof Error ? err.message : "Failed to submit signature.",
      );
    } finally {
      setSigningSignatureId(null);
    }
  }

  async function createProject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setCreatingProject(true);
    setError("");
    setProjectMessage("");

    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: newProjectName,
          projectType: newProjectType,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to create project.");
      }

      const projectsResponse = await fetch("/api/projects");

      if (!projectsResponse.ok) {
        throw new Error("Project created, but failed to refresh the list.");
      }

      const updatedProjects: Project[] = await projectsResponse.json();

      setProjects(updatedProjects);

      const createdProject = updatedProjects.find(
        (item) => item.id === result.id,
      );

      if (createdProject) {
        setProject(createdProject);
      }

      setNewProjectName("");
      setNewProjectType("ALBUM");
      setProjectMessage("Project created successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create project.",
      );
    } finally {
      setCreatingProject(false);
    }
  }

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

  async function createTrack(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!project || !newTrackTitle.trim()) return;

    setCreatingTrack(true);
    setError("");
    setSaveMessage("");

    try {
      const response = await fetch("/api/tracks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          projectId: project.id,
          title: newTrackTitle.trim(),
          artistDisplayName: newTrackArtistDisplayName.trim() || project.name,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to create track.");
      }

      setProject((current) => {
        if (!current) return current;

        return {
          ...current,
          tracks: [...current.tracks, result],
        };
      });

      setProjects((current) =>
        current.map((item) =>
          item.id === project.id
            ? { ...item, tracks: [...item.tracks, result] }
            : item,
        ),
      );

      setNewTrackTitle("");
      setNewTrackArtistDisplayName("");
      setSaveMessage(`${result.title} created successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Track creation failed.");
    } finally {
      setCreatingTrack(false);
    }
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

  async function removeCollaborator(collaborator: Collaborator) {
    if (!project) return;

    const confirmed = window.confirm(
      `Remove ${collaborator.artistName} from ${project.name}? Their global profile will remain available.`,
    );

    if (!confirmed) return;

    setError("");
    setCollaboratorMessage("");

    try {
      const response = await fetch(
        `/api/collaborators/${collaborator.id}?projectId=${project.id}`,
        { method: "DELETE" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to remove collaborator.");
      }

      setProject((current) => {
        if (!current) return current;

        return {
          ...current,
          collaborators: current.collaborators.filter(
            (item) => item.id !== collaborator.id,
          ),
          tracks: current.tracks.map((track) => ({
            ...track,
            contributions: track.contributions.filter(
              (contribution) => contribution.collaboratorId !== collaborator.id,
            ),
          })),
        };
      });

      setProjects((current) =>
        current.map((item) =>
          item.id === project.id
            ? {
                ...item,
                collaborators: item.collaborators.filter(
                  (entry) => entry.id !== collaborator.id,
                ),
                tracks: item.tracks.map((track) => ({
                  ...track,
                  contributions: track.contributions.filter(
                    (contribution) =>
                      contribution.collaboratorId !== collaborator.id,
                  ),
                })),
              }
            : item,
        ),
      );

      setAgreements((current) =>
        current.map((agreement) => ({
          ...agreement,
          signatures: agreement.signatures.filter(
            (signature) => signature.projectCollaboratorId !== collaborator.id,
          ),
        })),
      );

      setCollaboratorMessage(
        `${collaborator.artistName} removed from this project.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Collaborator removal failed.",
      );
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
          body: JSON.stringify({
            ...collaboratorForm,
            projectId: project.id,
          }),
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

  async function loadGlobalCollaborators() {
    setLoadingGlobalCollaborators(true);
    setMergeMessage("");

    try {
      const response = await fetch("/api/collaborators");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load global collaborators.");
      }

      setGlobalCollaborators(data);
    } catch (err) {
      setMergeMessage(
        err instanceof Error ? err.message : "Could not load collaborators.",
      );
    } finally {
      setLoadingGlobalCollaborators(false);
    }
  }

  async function mergeCollaborators() {
    if (!project) return;

    if (!keepCollaboratorId || !mergeCollaboratorId) {
      setMergeMessage("Select both collaborator profiles.");
      return;
    }

    if (keepCollaboratorId === mergeCollaboratorId) {
      setMergeMessage("Choose two different profiles.");
      return;
    }

    const keepProfile = globalCollaborators.find(
      (item) => item.id === keepCollaboratorId,
    );
    const mergeProfile = globalCollaborators.find(
      (item) => item.id === mergeCollaboratorId,
    );

    if (!keepProfile || !mergeProfile) {
      setMergeMessage("Could not find the selected profiles. Reload them.");
      return;
    }

    const confirmed = window.confirm(
      `Merge "${mergeProfile.artistName}" into "${keepProfile.artistName}"? This cannot be undone.`,
    );

    if (!confirmed) return;

    setMergingCollaborators(true);
    setMergeMessage("");
    setError("");

    try {
      const response = await fetch("/api/collaborators/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keepId: keepCollaboratorId,
          mergeId: mergeCollaboratorId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to merge collaborators.");
      }

      const [projectsResponse, collaboratorsResponse] = await Promise.all([
        fetch("/api/projects"),
        fetch("/api/collaborators"),
      ]);

      if (!projectsResponse.ok || !collaboratorsResponse.ok) {
        throw new Error(
          "Merge completed, but refreshing the data failed. Reload the page.",
        );
      }

      const updatedProjects: Project[] = await projectsResponse.json();
      const updatedCollaborators: GlobalCollaborator[] =
        await collaboratorsResponse.json();

      setProjects(updatedProjects);
      setProject(
        updatedProjects.find((item) => item.id === project.id) ||
          updatedProjects[0] ||
          null,
      );
      setGlobalCollaborators(updatedCollaborators);
      setKeepCollaboratorId("");
      setMergeCollaboratorId("");
      setMergeMessage("Collaborator profiles merged successfully.");
    } catch (err) {
      setMergeMessage(
        err instanceof Error ? err.message : "Failed to merge collaborators.",
      );
    } finally {
      setMergingCollaborators(false);
    }
  }

  const isArchivedProject = project?.status === "ARCHIVED";

  if (loading) return <main style={{ padding: 40 }}>Loading...</main>;

  if (error && !project) {
    return <main style={{ padding: 40 }}>Error: {error}</main>;
  }

if (!project) {
  return (
    <main
      style={{ maxWidth: 1000, margin: "0 auto", padding: "40px 20px" }}
    >
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          marginBottom: 40,
        }}
      >
        <h1 style={{ fontSize: 32 }}>Collaborator Agreements</h1>

        <button
          type="button"
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            window.location.assign("/login");
          }}
          style={{ padding: "10px 16px", cursor: "pointer" }}
        >
          Log out
        </button>
      </header>

      <section
        style={{
          maxWidth: 500,
          padding: 24,
          border: "1px solid #888",
          borderRadius: 8,
        }}
      >
        <h2 style={{ fontSize: 22, marginBottom: 12 }}>
          Your workspace is ready
        </h2>

        <p style={{ marginBottom: 20 }}>
          No projects yet. Create your first project to get started.
        </p>

        <form
          onSubmit={createProject}
          style={{ display: "grid", gap: 12 }}
        >
          <label>
            Project name
            <input
              required
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="e.g. My Next EP"
              style={{
                display: "block",
                width: "100%",
                padding: 8,
                marginTop: 6,
              }}
            />
          </label>

          <label>
            Project type
            <select
              value={newProjectType}
              onChange={(e) => setNewProjectType(e.target.value)}
              style={{
                display: "block",
                width: "100%",
                padding: 8,
                marginTop: 6,
              }}
            >
              <option value="ALBUM">Album</option>
              <option value="EP">EP</option>
              <option value="SINGLE">Single</option>
              <option value="OTHER">Other</option>
            </select>
          </label>

          <button type="submit" disabled={creatingProject}>
            {creatingProject? "Creating..." : "Create project"}
          </button>
        </form>

        {projectMessage && <p>{projectMessage}</p>}
        {error && <p style={{ color: "red" }}>{error}</p>}
      </section>
    </main>
  );
  }

  return (
    <main
      style={{
        maxWidth: 1000,
        margin: "0 auto",
        padding: "40px 20px",
      }}
    >
      <header style={{ marginBottom: 40 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 16,
          }}
        >
          <div>
            <h1 style={{ fontSize: 32 }}>Collaborator Agreements</h1>
          </div>

          <button
            type="button"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              window.location.assign("/login");
            }}
            style={{
              padding: "10px 16px",
              cursor: "pointer",
            }}
          >
            Log out
          </button>
        </div>

        <h2 style={{ fontSize: 24 }}>{project.name}</h2>
        <p>Type: {project.projectType}</p>
        <p>Status: {project.status}</p>

        {isArchivedProject && (
          <p
            style={{
              padding: 12,
              border: "1px solid #b55",
              borderRadius: 8,
              color: "#b55",
              fontWeight: "bold",
            }}
          >
            ARCHIVED — READ ONLY
          </p>
        )}

        <div style={{ marginTop: 24, display: "grid", gap: 16 }}>
          <label>
            Active projects
            <select
              value={project.status !== "ARCHIVED" ? project.id : ""}
              onChange={(e) => {
                const selectedProject = projects.find(
                  (item) =>
                    item.id === e.target.value && item.status !== "ARCHIVED",
                );

                if (selectedProject) {
                  setProject(selectedProject);
                  setEditingTrackId(null);
                  setEditingCollaboratorId(null);
                  setError("");
                  setSaveMessage("");
                  setCollaboratorMessage("");
                }
              }}
              style={{
                display: "block",
                width: "100%",
                maxWidth: 400,
                padding: 10,
                marginTop: 8,
              }}
            >
              <option value="">Select an active project</option>
              {projects
                .filter((item) => item.status !== "ARCHIVED")
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.projectType})
                  </option>
                ))}
            </select>
          </label>

          <label>
            Archived projects
            <select
              value={project.status === "ARCHIVED" ? project.id : ""}
              onChange={(e) => {
                const selectedProject = projects.find(
                  (item) =>
                    item.id === e.target.value && item.status === "ARCHIVED",
                );

                if (selectedProject) {
                  setProject(selectedProject);
                  setEditingTrackId(null);
                  setEditingCollaboratorId(null);
                  setError("");
                  setSaveMessage("");
                  setCollaboratorMessage("");
                }
              }}
              style={{
                display: "block",
                width: "100%",
                maxWidth: 400,
                padding: 10,
                marginTop: 8,
              }}
            >
              <option value="">Select an archived project</option>
              {projects
                .filter((item) => item.status === "ARCHIVED")
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.projectType})
                  </option>
                ))}
            </select>
          </label>
        </div>

        {!isArchivedProject && (
          <div
            style={{
              marginTop: 24,
              marginBottom: 24,
              padding: 16,
              border: "1px solid #b55",
              borderRadius: 8,
              maxWidth: 400,
            }}
          >
            <h3>Delete project</h3>

            <p>
              Projects with signed agreements will be archived instead of
              permanently deleted. Their signed records and PDFs will be
              preserved.
            </p>

            {!showDeleteConfirmation ? (
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirmation(true);
                  setDeleteConfirmationName("");
                  setDeleteProjectMessage("");
                }}
                style={{ padding: "8px 12px", cursor: "pointer" }}
              >
                Delete / archive this project
              </button>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                <p>
                  To confirm, type the exact project name:{" "}
                  <strong>{project.name}</strong>
                </p>

                <input
                  type="text"
                  value={deleteConfirmationName}
                  onChange={(event) =>
                    setDeleteConfirmationName(event.target.value)
                  }
                  placeholder="Project name"
                  style={{ padding: 8, width: "100%" }}
                />

                <button
                  type="button"
                  disabled={
                    deletingProject || deleteConfirmationName !== project.name
                  }
                  onClick={async () => {
                    setDeletingProject(true);
                    setDeleteProjectMessage("");

                    try {
                      const response = await fetch(
                        `/api/projects/${project.id}`,
                        {
                          method: "DELETE",
                        },
                      );

                      const data = await response.json();

                      if (!response.ok) {
                        throw new Error(data.error || "Project action failed.");
                      }

                      const remainingProjects = projects.filter(
                        (item) =>
                          item.id !== project.id && item.status !== "ARCHIVED",
                      );

                      setProjects((current) =>
                        current.map((item) =>
                          item.id === project.id
                            ? { ...item, status: "ARCHIVED" }
                            : item,
                        ),
                      );

                      setProject(remainingProjects[0] || null);
                      setShowDeleteConfirmation(false);
                      setDeleteConfirmationName("");

                      setDeleteProjectMessage(
                        data.action === "ARCHIVED"
                          ? "Project archived. Signed agreements and PDFs were preserved."
                          : "Project permanently deleted.",
                      );
                    } catch (err) {
                      setDeleteProjectMessage(
                        err instanceof Error
                          ? err.message
                          : "Failed to delete or archive project.",
                      );
                    } finally {
                      setDeletingProject(false);
                    }
                  }}
                  style={{ padding: "8px 12px", cursor: "pointer" }}
                >
                  {deletingProject ? "Processing..." : "Confirm"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirmation(false);
                    setDeleteConfirmationName("");
                  }}
                  disabled={deletingProject}
                  style={{ padding: "8px 12px", cursor: "pointer" }}
                >
                  Cancel
                </button>
              </div>
            )}

            {deleteProjectMessage && <p>{deleteProjectMessage}</p>}
          </div>
        )}

        <form
          onSubmit={async (event) => {
            event.preventDefault();

            const total = ROLES.reduce(
              (sum, role) => sum + roleWeightsForm[role],
              0,
            );

            if (total !== 100) {
              setRoleWeightsMessage("Percentages must total exactly 100%.");
              return;
            }

            setSavingRoleWeights(true);
            setRoleWeightsMessage("");

            try {
              const response = await fetch(
                `/api/projects/${project.id}/role-weights`,
                {
                  method: "PUT",
                  headers: {
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({
                    roleWeights: roleWeightsForm,
                  }),
                },
              );

              const data = await response.json();

              if (!response.ok) {
                throw new Error(data.error || "Failed to save role weights.");
              }

              const updatedProject = {
                ...project,
                roleWeights: data.roleWeights,
              };

              setProject(updatedProject);

              setProjects((current) =>
                current.map((item) =>
                  item.id === project.id ? updatedProject : item,
                ),
              );

              setRoleWeightsForm(data.roleWeights);
              setRoleWeightsMessage("Role percentages saved successfully.");
            } catch (err) {
              setRoleWeightsMessage(
                err instanceof Error
                  ? err.message
                  : "Failed to save role percentages.",
              );
            } finally {
              setSavingRoleWeights(false);
            }
          }}
          style={{
            display: "grid",
            gap: 12,
            maxWidth: 400,
            marginTop: 24,
            marginBottom: 32,
            padding: 16,
            border: "1px solid #888",
            borderRadius: 8,
          }}
        >
          <h3>Revenue allocation</h3>

          <p>
            Set the percentage allocated to each contribution role. The total
            must equal exactly 100%.
          </p>

          {isArchivedProject && (
            <p>
              Archived projects are read-only. These percentages cannot be
              changed.
            </p>
          )}

          {ROLES.map((role) => (
            <label key={role}>
              {role.charAt(0).toUpperCase() + role.slice(1)} (%)
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                required
                disabled={isArchivedProject}
                value={roleWeightsForm[role]}
                onChange={(e) => {
                  setRoleWeightsForm((current) => ({
                    ...current,
                    [role]: e.target.value === "" ? 0 : Number(e.target.value),
                  }));
                  setRoleWeightsMessage("");
                }}
                style={{
                  display: "block",
                  width: "100%",
                  padding: 8,
                  marginTop: 6,
                }}
              />
            </label>
          ))}

          <strong>
            Total: {ROLES.reduce((sum, role) => sum + roleWeightsForm[role], 0)}
            %
          </strong>

          <button
            type="submit"
            disabled={
              isArchivedProject ||
              savingRoleWeights ||
              ROLES.reduce((sum, role) => sum + roleWeightsForm[role], 0) !==
                100
            }
          >
            {savingRoleWeights ? "Saving..." : "Save percentages"}
          </button>

          {roleWeightsMessage && <p>{roleWeightsMessage}</p>}
        </form>

        <form
          onSubmit={createProject}
          style={{
            display: "grid",
            gap: 12,
            maxWidth: 400,
            marginTop: 24,
          }}
        >
          <h3>Create a new project</h3>

          <label>
            Project name
            <input
              required
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="e.g. My Next EP"
              style={{
                display: "block",
                width: "100%",
                padding: 8,
                marginTop: 6,
              }}
            />
          </label>

          <label>
            Project type
            <select
              value={newProjectType}
              onChange={(e) => setNewProjectType(e.target.value)}
              style={{
                display: "block",
                width: "100%",
                padding: 8,
                marginTop: 6,
              }}
            >
              <option value="ALBUM">Album</option>
              <option value="EP">EP</option>
              <option value="SINGLE">Single</option>
              <option value="OTHER">Other</option>
            </select>
          </label>

          <button type="submit" disabled={creatingProject}>
            {creatingProject ? "Creating..." : "Create project"}
          </button>

          {projectMessage && <p style={{ color: "green" }}>{projectMessage}</p>}
        </form>
      </header>

      <section style={{ marginBottom: 40 }}>
        <h2>Collaborators</h2>

        {!isArchivedProject && (
          <div
            style={{
              border: "1px solid #888",
              borderRadius: 8,
              padding: 16,
              marginBottom: 24,
            }}
          >
            <h3>Manage global identities</h3>
            <p>
              Merge duplicate profiles while preserving their project
              memberships, contributions and signatures.
            </p>

            <button
              type="button"
              onClick={loadGlobalCollaborators}
              disabled={loadingGlobalCollaborators}
              style={{ padding: "8px 12px", marginBottom: 16 }}
            >
              {loadingGlobalCollaborators
                ? "Loading profiles..."
                : "Load global profiles"}
            </button>

            {globalCollaborators.length > 0 && (
              <>
                <label style={{ display: "block", marginBottom: 12 }}>
                  Keep this profile
                  <select
                    value={keepCollaboratorId}
                    onChange={(e) => setKeepCollaboratorId(e.target.value)}
                    style={{
                      display: "block",
                      width: "100%",
                      padding: 8,
                      marginTop: 6,
                    }}
                  >
                    <option value="">Select profile to keep</option>
                    {globalCollaborators.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.artistName}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: "block", marginBottom: 16 }}>
                  Merge this profile into it
                  <select
                    value={mergeCollaboratorId}
                    onChange={(e) => setMergeCollaboratorId(e.target.value)}
                    style={{
                      display: "block",
                      width: "100%",
                      padding: 8,
                      marginTop: 6,
                    }}
                  >
                    <option value="">Select duplicate profile</option>
                    {globalCollaborators
                      .filter((item) => item.id !== keepCollaboratorId)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.artistName}
                        </option>
                      ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={mergeCollaborators}
                  disabled={
                    mergingCollaborators ||
                    !keepCollaboratorId ||
                    !mergeCollaboratorId
                  }
                  style={{ padding: "10px 16px" }}
                >
                  {mergingCollaborators ? "Merging..." : "Merge profiles"}
                </button>
              </>
            )}

            {mergeMessage && <p>{mergeMessage}</p>}

            {globalCollaborators.length > 0 && (
              <div style={{ marginTop: 20 }}>
                <h4>Existing global profiles</h4>
                {globalCollaborators.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      borderTop: "1px solid #ccc",
                      padding: "10px 0",
                    }}
                  >
                    <strong>{item.artistName}</strong>
                    <p>
                      Projects:{" "}
                      {item.projects.length
                        ? item.projects.map((p) => p.name).join(", ")
                        : "None"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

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

              {!isArchivedProject && (
                <>
                  <button
                    onClick={() => editCollaborator(collaborator)}
                    style={{ padding: "8px 12px", marginTop: 8 }}
                  >
                    Edit collaborator
                  </button>
                  <button
                    onClick={() => removeCollaborator(collaborator)}
                    style={{
                      padding: "8px 12px",
                      marginTop: 8,
                      marginLeft: 8,
                      color: "#b00020",
                    }}
                  >
                    Remove from project
                  </button>
                </>
              )}
            </div>
          ))}
        </div>

        {!isArchivedProject && (
          <>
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
          </>
        )}

        {collaboratorMessage && (
          <p style={{ color: "green" }}>{collaboratorMessage}</p>
        )}
      </section>

      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {saveMessage && <p style={{ color: "green" }}>{saveMessage}</p>}

      <section
        style={{
          marginBottom: 40,
          padding: 24,
          border: "1px solid #888",
          borderRadius: 12,
        }}
      >
        <h2>Agreements</h2>

        <p>
          Create and manage versioned collaboration agreements for this project.
        </p>

        {!isArchivedProject && (
          <button
            type="button"
            onClick={createAgreement}
            disabled={creatingAgreement || loadingAgreements}
            style={{ padding: "10px 16px", marginBottom: 16 }}
          >
            {creatingAgreement
              ? "Creating draft..."
              : "Generate agreement draft"}
          </button>
        )}

        {agreementMessage && (
          <p style={{ color: "green" }}>{agreementMessage}</p>
        )}

        {agreementError && <p style={{ color: "crimson" }}>{agreementError}</p>}

        {loadingAgreements && <p>Loading agreements...</p>}

        {!loadingAgreements && agreements.length === 0 && (
          <p>No agreements have been created for this project yet.</p>
        )}

        {agreements.map((agreement) => {
          const snapshot = JSON.parse(agreement.snapshotJson);

          return (
            <article
              key={agreement.id}
              style={{
                borderTop: "1px solid #888",
                paddingTop: 16,
                marginTop: 16,
              }}
            >
              <h3>Agreement version {agreement.version}</h3>

              <p>Status: {agreement.status}</p>

              <p>Created: {new Date(agreement.createdAt).toLocaleString()}</p>

              <h4>Collaborator signatures</h4>

              {agreement.signatures.map((signature) => (
                <div
                  key={signature.id}
                  style={{
                    marginBottom: 16,
                    padding: 12,
                    border: "1px solid #888",
                    borderRadius: 8,
                  }}
                >
                  <strong>{signature.signerName}</strong>

                  {signature.signedAt ? (
                    <div>
                      <p>
                        <span style={{ color: "green" }}>Signed</span>
                        {" — "}
                        {new Date(signature.signedAt).toLocaleString()}
                      </p>

                      {signature.signedPdf && (
                        <div style={{ marginTop: 8 }}>
                          <p>Archived PDF: {signature.signedPdf.fileName}</p>

                          <button
                            type="button"
                            onClick={() => {
                              window.location.href = `/api/agreements/signatures/${signature.id}/pdf`;
                            }}
                          >
                            Download signed PDF
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <p>Awaiting signature</p>

                      {(() => {
                        const signingLink = signingLinks[agreement.id]?.find(
                          (link) =>
                            link.projectCollaboratorId ===
                            signature.projectCollaboratorId,
                        );

                        if (!signingLink) {
                          return (
                            <p>
                              Signing link is unavailable. Generate a new
                              agreement draft to create fresh links.
                            </p>
                          );
                        }

                        return (
                          <div>
                            <p>
                              Email: {signingLink.email || "No email provided"}
                            </p>

                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(
                                    signingLink.url,
                                  );
                                  setAgreementMessage(
                                    `Signing link for ${signingLink.artistName} copied.`,
                                  );
                                } catch {
                                  setAgreementError(
                                    "Could not copy the signing link.",
                                  );
                                }
                              }}
                              style={{ padding: 10 }}
                            >
                              Copy signing link
                            </button>
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
              ))}

              <h4>Track revenue allocations</h4>

              {snapshot.tracks.map((track: any) => (
                <div
                  key={track.id}
                  style={{
                    padding: 12,
                    marginBottom: 12,
                    background: "#88888815",
                    borderRadius: 8,
                  }}
                >
                  <strong>{track.title}</strong>

                  {track.splits.map((split: any) => (
                    <div
                      key={split.projectCollaboratorId}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginTop: 6,
                      }}
                    >
                      <span>{split.artistName}</span>
                      <strong>{split.percentage.toFixed(0)}%</strong>
                    </div>
                  ))}

                  <p>Total allocation: {track.totalAllocation.toFixed(0)}%</p>
                </div>
              ))}

              <p style={{ fontSize: 12, wordBreak: "break-all" }}>
                SHA-256: {agreement.contentHash}
              </p>
            </article>
          );
        })}
      </section>

      <section>
        <h2>Tracks</h2>

        {!isArchivedProject && (
          <form
            onSubmit={createTrack}
            style={{
              display: "grid",
              gap: 12,
              maxWidth: 450,
              marginBottom: 24,
            }}
          >
            <label>
              Track title
              <input
                value={newTrackTitle}
                onChange={(e) => setNewTrackTitle(e.target.value)}
                required
                placeholder="Enter track title"
                style={{ display: "block", width: "100%", padding: 10 }}
              />
            </label>

            <label>
              Artist display name
              <input
                value={newTrackArtistDisplayName}
                onChange={(e) => setNewTrackArtistDisplayName(e.target.value)}
                placeholder={project.name}
                style={{ display: "block", width: "100%", padding: 10 }}
              />
            </label>

            <button type="submit" disabled={creatingTrack}>
              {creatingTrack ? "Creating..." : "Add track"}
            </button>
          </form>
        )}

        <div style={{ display: "grid", gap: 24 }}>
          {project.tracks.map((track) => {
            const splits = calculateSplits(
              track.contributions,
              project.roleWeights,
            );
            const missingRoles = ROLES.filter(
              (role) => !track.contributions.some((c) => c.role === role),
            );
            const totalSplit = Object.values(splits).reduce(
              (sum, share) => sum + share,
              0,
            );
            const isEditing = !isArchivedProject && editingTrackId === track.id;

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

                    {!isArchivedProject && (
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
                    )}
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
