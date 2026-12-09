import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import "./AdminDashboard.css";

function formatLocation(location) {
  if (typeof location === "string") {
    const match = /^\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/.exec(
      location
    );
    if (match) {
      return `Lng ${Number(match[1]).toFixed(6)}, Lat ${Number(match[2]).toFixed(6)}`;
    }
  }

  if (
    location &&
    typeof location.x === "number" &&
    typeof location.y === "number"
  ) {
    return `Lng ${location.x.toFixed(6)}, Lat ${location.y.toFixed(6)}`;
  }

  return "—";
}

function getDocumentUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

export default function AdminDashboard() {
  const [pendingVendors, setPendingVendors] = useState([]);
  const [processingVendorId, setProcessingVendorId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let isMounted = true;

    async function loadPendingVendors() {
      try {
        const { data, error: queryError } = await supabase
          .from("vendors")
          .select("id, business_name, category, location, status, document_url")
          .eq("status", "PENDING_VERIFICATION")
          .order("created_at", { ascending: false });

        if (queryError) {
          throw queryError;
        }

        if (isMounted) {
          setPendingVendors(data || []);
          setError("");
        }
      } catch (loadError) {
        if (isMounted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load pending vendor applications."
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadPendingVendors();
    return () => {
      isMounted = false;
    };
  }, [refreshKey]);

  async function updateVendorStatus(vendorId, status) {
    setError("");
    setProcessingVendorId(vendorId);

    try {
      const { data, error: updateError } = await supabase
        .from("vendors")
        .update({ status })
        .eq("id", vendorId)
        .eq("status", "PENDING_VERIFICATION")
        .select("id")
        .maybeSingle();

      if (updateError) {
        throw updateError;
      }
      if (!data) {
        throw new Error(
          "This application is no longer pending. Refresh the list and try again."
        );
      }

      setPendingVendors((currentVendors) =>
        currentVendors.filter((vendor) => vendor.id !== vendorId)
      );
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update this vendor application."
      );
    } finally {
      setProcessingVendorId(null);
    }
  }

  return (
    <main className="admin-dashboard-page">
      <header className="admin-dashboard-header">
        <div>
          <Link className="admin-dashboard-brand" to="/">LOCORA</Link>
          <p>Vendor verification</p>
        </div>
        <span className="admin-dashboard-badge">ADMIN</span>
      </header>

      <section className="admin-dashboard-content">
        <div className="admin-dashboard-title">
          <div>
            <p className="admin-dashboard-eyebrow">Marketplace operations</p>
            <h1>Pending applications</h1>
          </div>
          <span className="admin-pending-count">
            {pendingVendors.length} pending
          </span>
        </div>

        {error && (
          <div className="admin-dashboard-error" role="alert">
            <p>{error}</p>
            <button
              className="admin-retry-button"
              type="button"
              onClick={() => {
                setIsLoading(true);
                setRefreshKey((key) => key + 1);
              }}
            >
              Retry
            </button>
          </div>
        )}

        {isLoading ? (
          <p className="admin-dashboard-empty" role="status">Loading applications...</p>
        ) : pendingVendors.length === 0 ? (
          <p className="admin-dashboard-empty">
            There are no pending vendor applications.
          </p>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-vendor-table">
              <thead>
                <tr>
                  <th scope="col">Vendor name</th>
                  <th scope="col">Category</th>
                  <th scope="col">Location coordinates</th>
                  <th scope="col">Document</th>
                  <th scope="col">Review</th>
                </tr>
              </thead>
              <tbody>
                {pendingVendors.map((vendor) => {
                  const documentUrl = getDocumentUrl(vendor.document_url);

                  return (
                    <tr key={vendor.id}>
                      <td data-label="Vendor name">{vendor.business_name || "—"}</td>
                      <td data-label="Category">{vendor.category || "—"}</td>
                      <td data-label="Location coordinates">
                        {formatLocation(vendor.location)}
                      </td>
                      <td data-label="Document">
                        {documentUrl ? (
                          <a
                            className="admin-document-button"
                            href={documentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            View Document
                          </a>
                        ) : (
                          <button
                            className="admin-document-button"
                            type="button"
                            disabled
                            title="No document URL is available for this application."
                          >
                            No document
                          </button>
                        )}
                      </td>
                      <td className="admin-review-actions" data-label="Review">
                        <button
                          className="admin-approve-button"
                          type="button"
                          onClick={() => updateVendorStatus(vendor.id, "APPROVED")}
                          disabled={processingVendorId === vendor.id}
                        >
                          {processingVendorId === vendor.id ? "Updating..." : "Approve"}
                        </button>
                        <button
                          className="admin-reject-button"
                          type="button"
                          onClick={() => updateVendorStatus(vendor.id, "REJECTED")}
                          disabled={processingVendorId === vendor.id}
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
