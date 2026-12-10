import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import { supabase } from "../lib/supabaseClient";
import "./AdminDashboard.css";

function getVendorContact(vendor) {
  return (
    vendor.phone ||
    vendor.contact_phone ||
    vendor.contact ||
    vendor.email ||
    "Not provided"
  );
}

function formatLocation(location) {
  if (typeof location === "string") {
    const match = /^\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/.exec(
      location
    );
    if (match) {
      return `Longitude ${Number(match[1]).toFixed(6)}, latitude ${Number(match[2]).toFixed(6)}`;
    }
  }

  if (
    location &&
    typeof location.x === "number" &&
    typeof location.y === "number"
  ) {
    return `Longitude ${location.x.toFixed(6)}, latitude ${location.y.toFixed(6)}`;
  }

  return "Not provided";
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
  const [approvedVendors, setApprovedVendors] = useState([]);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [processingVendorId, setProcessingVendorId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeSection, setActiveSection] = useState("pending");
  const sections = [
    { id: "pending", label: "Pending Vendors" },
    { id: "approved", label: "Approved Vendors" },
    { id: "complaints", label: "Complaints" },
  ];
  const activeSectionLabel =
    sections.find((section) => section.id === activeSection)?.label || "Admin";
  const isApprovedSection = activeSection === "approved";
  const currentVendors = isApprovedSection ? approvedVendors : pendingVendors;

  useEffect(() => {
    if (!selectedVendor) {
      return undefined;
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setSelectedVendor(null);
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [selectedVendor]);

  useEffect(() => {
    let isMounted = true;

    if (activeSection === "complaints") {
      return () => {
        isMounted = false;
      };
    }

    async function loadVendors() {
      setIsLoading(true);
      setError("");
      const status = isApprovedSection ? "APPROVED" : "PENDING_VERIFICATION";

      try {
        const { data, error: queryError } = await supabase
          .from("vendors")
          .select("*")
          .eq("status", status)
          .order("created_at", { ascending: false });

        if (queryError) {
          throw queryError;
        }

        if (isMounted) {
          if (isApprovedSection) {
            setApprovedVendors(data || []);
          } else {
            setPendingVendors(data || []);
          }
          setError("");
        }
      } catch (loadError) {
        console.error(`Unable to load ${status.toLowerCase()} vendors:`, loadError);
        if (isMounted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : `Unable to load ${status.toLowerCase()} vendors.`
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadVendors();
    return () => {
      isMounted = false;
    };
  }, [activeSection, isApprovedSection, refreshKey]);

  async function updateVendorStatus(vendorId, currentStatus, nextStatus) {
    setError("");
    setProcessingVendorId(vendorId);

    try {
      const { data, error: updateError } = await supabase
        .from("vendors")
        .update({ status: nextStatus })
        .eq("id", vendorId)
        .eq("status", currentStatus)
        .select("id")
        .maybeSingle();

      if (updateError) {
        throw updateError;
      }
      if (!data) {
        throw new Error(
          "This vendor's status changed before the action completed. Refresh and try again."
        );
      }

      setSelectedVendor((currentVendor) =>
        currentVendor?.id === vendorId ? null : currentVendor
      );
      setIsLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (updateError) {
      console.error("Unable to update vendor status:", updateError);
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update this vendor application."
      );
    } finally {
      setProcessingVendorId(null);
    }
  }

  const businessLicenseUrl = getDocumentUrl(selectedVendor?.document_url);
  const idProofUrl = getDocumentUrl(selectedVendor?.id_document_url);

  return (
    <div className="admin-dashboard-shell">
      <aside className="admin-sidebar">
        <Link className="admin-dashboard-brand" to="/">LOCORA</Link>
        <p className="admin-sidebar-caption">ADMIN WORKSPACE</p>
        <nav className="admin-sidebar-nav" aria-label="Admin sections">
          {sections.map((section) => (
            <button
              key={section.id}
              className={`admin-nav-link${activeSection === section.id ? " is-active" : ""}`}
              type="button"
              onClick={() => setActiveSection(section.id)}
              aria-current={activeSection === section.id ? "page" : undefined}
            >
              <span className="admin-nav-indicator" aria-hidden="true" />
              {section.label}
              {section.id === "pending" && (
                <span className="admin-nav-count">{pendingVendors.length}</span>
              )}
              {section.id === "approved" && (
                <span className="admin-nav-count">{approvedVendors.length}</span>
              )}
            </button>
          ))}
        </nav>
        <p className="admin-sidebar-footer">Marketplace operations</p>
      </aside>

      <main className="admin-dashboard-page">
        <Navbar />

        <section className="admin-dashboard-content">
          {activeSection === "complaints" ? (
            <div className="admin-dashboard-title">
              <div>
                <p className="admin-dashboard-eyebrow">Marketplace operations</p>
                <h1>{activeSectionLabel}</h1>
                <p className="admin-section-placeholder">
                  Complaint management will be available here.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="admin-dashboard-title">
                <div>
                  <p className="admin-dashboard-eyebrow">Marketplace operations</p>
                  <h1>{activeSectionLabel}</h1>
                </div>
                <span className="admin-pending-count">
                  {currentVendors.length} {isApprovedSection ? "approved" : "pending"}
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
                <p className="admin-dashboard-empty" role="status">
                  Loading {isApprovedSection ? "approved vendors" : "pending applications"}...
                </p>
              ) : currentVendors.length === 0 ? (
                <p className="admin-dashboard-empty">
                  {isApprovedSection
                    ? "There are no approved vendors yet."
                    : "There are no pending vendor applications."}
                </p>
              ) : (
                <div className="admin-table-scroll">
                  <table className="admin-vendor-table">
                    <thead>
                      <tr>
                        <th scope="col">Business name</th>
                        <th scope="col">Category</th>
                        <th scope="col">Phone / Contact</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentVendors.map((vendor) => (
                        <tr key={vendor.id}>
                          <td data-label="Business name">{vendor.business_name || "—"}</td>
                          <td data-label="Category">{vendor.category || "—"}</td>
                          <td data-label="Phone / Contact">{getVendorContact(vendor)}</td>
                          <td className="admin-review-actions" data-label="Actions">
                            {isApprovedSection ? (
                              <button
                                className="admin-reject-button"
                                type="button"
                                onClick={() =>
                                  updateVendorStatus(vendor.id, "APPROVED", "REJECTED")
                                }
                                disabled={processingVendorId === vendor.id}
                              >
                                {processingVendorId === vendor.id ? "Updating..." : "Revoke"}
                              </button>
                            ) : (
                              <>
                                <button
                                  className="admin-details-button"
                                  type="button"
                                  onClick={() => setSelectedVendor(vendor)}
                                >
                                  View Details
                                </button>
                                <button
                                  className="admin-approve-button"
                                  type="button"
                                  onClick={() =>
                                    updateVendorStatus(
                                      vendor.id,
                                      "PENDING_VERIFICATION",
                                      "APPROVED"
                                    )
                                  }
                                  disabled={processingVendorId === vendor.id}
                                >
                                  {processingVendorId === vendor.id ? "Updating..." : "Approve"}
                                </button>
                                <button
                                  className="admin-reject-button"
                                  type="button"
                                  onClick={() =>
                                    updateVendorStatus(
                                      vendor.id,
                                      "PENDING_VERIFICATION",
                                      "REJECTED"
                                    )
                                  }
                                  disabled={processingVendorId === vendor.id}
                                >
                                  {processingVendorId === vendor.id ? "Updating..." : "Reject"}
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      {selectedVendor && (
        <div
          className="admin-vendor-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedVendor(null);
            }
          }}
        >
          <section
            className="admin-vendor-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-vendor-modal-title"
          >
            <button
              className="admin-vendor-modal-close"
              type="button"
              aria-label="Close vendor details"
              onClick={() => setSelectedVendor(null)}
            >
              ×
            </button>
            <p className="admin-dashboard-eyebrow">Vendor application</p>
            <h2 id="admin-vendor-modal-title">Business details</h2>

            <dl className="admin-vendor-details">
              <div>
                <dt>Business Name</dt>
                <dd>{selectedVendor.business_name || "Not provided"}</dd>
              </div>
              <div>
                <dt>Address</dt>
                <dd>{selectedVendor.address || "Not provided"}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{formatLocation(selectedVendor.location)}</dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{selectedVendor.category || "Not provided"}</dd>
              </div>
              <div>
                <dt>Phone / Contact</dt>
                <dd>{getVendorContact(selectedVendor)}</dd>
              </div>
            </dl>

            <div className="admin-vendor-documents">
              <div className="admin-vendor-document">
                <h3>Business license</h3>
                {businessLicenseUrl ? (
                  <a
                    className="admin-document-link"
                    href={businessLicenseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Click to view document
                  </a>
                ) : (
                  <p className="admin-document-missing">
                    No valid document URL is available for this application.
                  </p>
                )}
              </div>
              <div className="admin-vendor-document">
                <h3>ID proof</h3>
                {idProofUrl ? (
                  <a
                    className="admin-document-link"
                    href={idProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Click to view document
                  </a>
                ) : (
                  <p className="admin-document-missing">
                    No valid document URL is available for this application.
                  </p>
                )}
              </div>
            </div>

            {error && (
              <p className="admin-dashboard-error" role="alert">{error}</p>
            )}

            <div className="admin-vendor-modal-actions">
              <button
                className="admin-approve-button"
                type="button"
                onClick={() =>
                  updateVendorStatus(
                    selectedVendor.id,
                    "PENDING_VERIFICATION",
                    "APPROVED"
                  )
                }
                disabled={processingVendorId === selectedVendor.id}
              >
                {processingVendorId === selectedVendor.id ? "Updating..." : "Approve"}
              </button>
              <button
                className="admin-reject-button"
                type="button"
                onClick={() =>
                  updateVendorStatus(
                    selectedVendor.id,
                    "PENDING_VERIFICATION",
                    "REJECTED"
                  )
                }
                disabled={processingVendorId === selectedVendor.id}
              >
                {processingVendorId === selectedVendor.id ? "Updating..." : "Reject"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
