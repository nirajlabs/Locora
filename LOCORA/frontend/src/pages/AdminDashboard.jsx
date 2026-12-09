import { useState } from "react";
import { Link } from "react-router-dom";
import "./AdminDashboard.css";

const VENDORS_STORAGE_KEY = "locora-vendors";

function readVendors() {
  const vendors = JSON.parse(localStorage.getItem(VENDORS_STORAGE_KEY) || "[]");
  if (!Array.isArray(vendors)) {
    throw new Error("Saved vendor data is invalid.");
  }
  return vendors;
}

function formatCoordinate(value) {
  return typeof value === "number" ? value.toFixed(6) : "—";
}

function isViewableDocument(document) {
  return (
    typeof document?.content === "string" &&
    /^data:(application\/pdf|image\/jpeg|image\/png);base64,/i.test(document.content)
  );
}

export default function AdminDashboard() {
  const [initialData] = useState(() => {
    try {
      return {
        vendors: readVendors().filter((vendor) => vendor.status === "PENDING_VERIFICATION"),
        error: "",
      };
    } catch (loadError) {
      return {
        vendors: [],
        error: loadError instanceof Error
          ? loadError.message
          : "Unable to load vendor applications.",
      };
    }
  });
  const [pendingVendors, setPendingVendors] = useState(initialData.vendors);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [processingVendorId, setProcessingVendorId] = useState(null);
  const [error, setError] = useState(initialData.error);

  function updateVendorStatus(vendorId, status) {
    setError("");
    setProcessingVendorId(vendorId);

    try {
      const vendors = readVendors();
      const vendorExists = vendors.some((vendor) => vendor.id === vendorId);
      if (!vendorExists) {
        throw new Error("This vendor application could not be found. Refresh the page.");
      }

      const updatedVendors = vendors.map((vendor) =>
        vendor.id === vendorId ? { ...vendor, status } : vendor
      );
      localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(updatedVendors));
      setPendingVendors((currentVendors) =>
        currentVendors.filter((vendor) => vendor.id !== vendorId)
      );
      setSelectedVendor((currentVendor) =>
        currentVendor?.id === vendorId ? null : currentVendor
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

        {error && <p className="admin-dashboard-error" role="alert">{error}</p>}

        {pendingVendors.length === 0 ? (
          <p className="admin-dashboard-empty">There are no pending vendor applications.</p>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-vendor-table">
              <thead>
                <tr>
                  <th scope="col">Vendor name</th>
                  <th scope="col">Category</th>
                  <th scope="col">Location coordinates</th>
                  <th scope="col">Documents</th>
                  <th scope="col">Review</th>
                </tr>
              </thead>
              <tbody>
                {pendingVendors.map((vendor) => (
                  <tr key={vendor.id}>
                    <td data-label="Vendor name">{vendor.businessName || "—"}</td>
                    <td data-label="Category">{vendor.category || "—"}</td>
                    <td data-label="Location coordinates">
                      {formatCoordinate(vendor.location?.latitude)},{" "}
                      {formatCoordinate(vendor.location?.longitude)}
                    </td>
                    <td data-label="Documents">
                      <button
                        className="admin-document-button"
                        type="button"
                        onClick={() => setSelectedVendor(vendor)}
                      >
                        View Documents
                      </button>
                    </td>
                    <td className="admin-review-actions" data-label="Review">
                      <button
                        className="admin-approve-button"
                        type="button"
                        onClick={() => updateVendorStatus(vendor.id, "APPROVED")}
                        disabled={processingVendorId === vendor.id}
                      >
                        Approve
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedVendor && (
        <div
          className="admin-document-overlay"
          onClick={() => setSelectedVendor(null)}
        >
          <section
            className="admin-document-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-document-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="admin-document-close"
              type="button"
              onClick={() => setSelectedVendor(null)}
              aria-label="Close documents"
            >
              ×
            </button>
            <p className="admin-dashboard-eyebrow">Verification documents</p>
            <h2 id="admin-document-title">{selectedVendor.businessName}</h2>
            <DocumentLink label="Business license" document={selectedVendor.documents?.businessLicense} />
            <DocumentLink label="ID proof" document={selectedVendor.documents?.idProof} />
          </section>
        </div>
      )}
    </main>
  );
}

function DocumentLink({ label, document }) {
  if (!isViewableDocument(document)) {
    return <p className="admin-document-missing">{label}: No viewable document found.</p>;
  }

  return (
    <a
      className="admin-document-link"
      href={document.content}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}: {document.name || "Open document"}
    </a>
  );
}
