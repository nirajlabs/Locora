import { useState } from "react";
import { Link } from "react-router-dom";
import { ensureDemoVendors } from "../utils/demoVendors";
import "./CustomerHome.css";

export default function CustomerHome() {
  const [marketplace] = useState(() => {
    try {
      return {
        vendors: ensureDemoVendors().filter((vendor) => vendor.status === "APPROVED"),
        error: "",
      };
    } catch (loadError) {
      return {
        vendors: [],
        error: loadError instanceof Error
          ? loadError.message
          : "Unable to load local vendors. Please try again.",
      };
    }
  });

  return (
    <main className="customer-home-page">
      <header className="customer-marketplace-header">
        <Link className="customer-marketplace-brand" to="/">LOCORA</Link>
        <span>Discover local businesses</span>
      </header>

      <section className="customer-marketplace-content">
        <div className="customer-marketplace-heading">
          <div>
            <p className="customer-marketplace-eyebrow">Made for your neighbourhood</p>
            <h1>Find your new local favourite</h1>
            <p>Discover independent businesses and community favourites near you.</p>
          </div>
          <Link className="customer-marketplace-home-link" to="/">Back to home</Link>
        </div>

        {marketplace.error ? (
          <p className="customer-marketplace-error" role="alert">{marketplace.error}</p>
        ) : (
          <>
            <p className="customer-marketplace-count">
              {marketplace.vendors.length} local businesses
            </p>
            <div className="customer-vendor-grid">
              {marketplace.vendors.map((vendor) => (
                <article className="customer-vendor-card" key={vendor.id}>
                  <img
                    className="customer-vendor-image"
                    src={vendor.imageUrl || "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=85"}
                    alt={vendor.businessName}
                    loading="lazy"
                  />
                  <div className="customer-vendor-details">
                    <div className="customer-vendor-heading">
                      <h2>{vendor.businessName}</h2>
                      {Number.isFinite(vendor.rating) ? (
                        <span className="customer-vendor-rating" aria-label={`${vendor.rating} out of 5 stars`}>
                          ★ {vendor.rating.toFixed(1)}
                        </span>
                      ) : (
                        <span className="customer-vendor-rating">New</span>
                      )}
                    </div>
                    <p>{vendor.category}</p>
                    <span className="customer-vendor-local">Local favourite</span>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
