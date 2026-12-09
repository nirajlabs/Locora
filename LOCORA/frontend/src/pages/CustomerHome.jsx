import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../cart/useCart";
import { supabase } from "../lib/supabaseClient";
import "./CustomerHome.css";

const CATEGORY_IMAGES = {
  restaurant:
    "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=85",
  retail:
    "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=900&q=85",
  service:
    "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=85",
  default:
    "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=85",
};

function getGeolocationError(error) {
  if (error instanceof Error && !error.code) {
    return error.message;
  }

  switch (error.code) {
    case 1:
      return "Location access was denied. Allow location access in your browser and refresh this page.";
    case 2:
      return "Your location could not be determined. Try again in a place with a clearer signal.";
    case 3:
      return "The location request timed out. Refresh the page to try again.";
    default:
      return "Unable to get your location. Please refresh the page and try again.";
  }
}

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported by this browser."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      resolve,
      reject,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

function getVendorImage(vendor) {
  if (typeof vendor.image_url === "string") {
    try {
      const imageUrl = new URL(vendor.image_url);
      if (imageUrl.protocol === "https:" || imageUrl.protocol === "http:") {
        return imageUrl.toString();
      }
    } catch {
      // Use a category image when the saved image URL is invalid.
    }
  }

  const category = vendor.category?.toLowerCase();
  if (category && CATEGORY_IMAGES[category]) {
    return CATEGORY_IMAGES[category];
  }

  return CATEGORY_IMAGES.default;
}

function formatDistance(distanceMeters) {
  const distance = Number(distanceMeters);
  if (!Number.isFinite(distance) || distance < 0) {
    return "Distance unavailable";
  }
  if (distance < 1000) {
    return `${Math.round(distance)} m away`;
  }
  return `${(distance / 1000).toFixed(1)} km away`;
}

export default function CustomerHome() {
  const { itemCount } = useCart();
  const [vendors, setVendors] = useState([]);
  const [coordinates, setCoordinates] = useState(null);
  const [locationError, setLocationError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadNearbyVendors(latitude, longitude) {
      try {
        const { data, error } = await supabase.rpc("get_nearby_vendors", {
          customer_lat: latitude,
          customer_lon: longitude,
        });

        if (error) {
          throw error;
        }

        if (isMounted) {
          setVendors(Array.isArray(data) ? data : []);
          setLoadError("");
        }
      } catch (error) {
        if (isMounted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load nearby vendors."
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    getCurrentPosition()
      .then(({ coords: position }) => {
        if (!isMounted) {
          return;
        }
        const currentCoordinates = {
          latitude: position.latitude,
          longitude: position.longitude,
        };
        setCoordinates(currentCoordinates);
        setLocationError("");
        loadNearbyVendors(
          currentCoordinates.latitude,
          currentCoordinates.longitude
        );
      })
      .catch((error) => {
        if (isMounted) {
          setLocationError(getGeolocationError(error));
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const filteredVendors = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return vendors;
    }

    return vendors.filter((vendor) =>
      `${vendor.business_name || ""} ${vendor.category || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [search, vendors]);

  return (
    <main className="customer-home-page">
      <header className="customer-marketplace-header">
        <Link className="customer-marketplace-brand" to="/">LOCORA</Link>
        <div className="customer-marketplace-actions">
          <span>Discover local businesses</span>
          <Link to="/cart">Cart ({itemCount})</Link>
        </div>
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

        <label className="customer-vendor-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by business or category"
            aria-label="Search vendors by name or category"
          />
        </label>

        {coordinates && (
          <p className="customer-location-summary" role="status">
            Showing vendors near {coordinates.latitude.toFixed(5)},{" "}
            {coordinates.longitude.toFixed(5)}
          </p>
        )}

        {locationError && (
          <p className="customer-marketplace-error" role="alert">{locationError}</p>
        )}
        {loadError && (
          <p className="customer-marketplace-error" role="alert">{loadError}</p>
        )}

        {isLoading ? (
          <p className="customer-marketplace-empty" role="status">
            Finding approved businesses near you...
          </p>
        ) : locationError || loadError ? null : filteredVendors.length === 0 ? (
          <p className="customer-marketplace-empty">
            {search.trim()
              ? "No vendors match your search. Try another name or category."
              : "There are no approved vendors nearby yet."}
          </p>
        ) : (
          <>
            <p className="customer-marketplace-count">
              {filteredVendors.length} local{" "}
              {filteredVendors.length === 1 ? "business" : "businesses"}
            </p>
            <div className="customer-vendor-grid">
              {filteredVendors.map((vendor) => (
                <article className="customer-vendor-card" key={vendor.id}>
                  <Link className="customer-vendor-link" to={`/vendors/${vendor.id}`}>
                    <img
                      className="customer-vendor-image"
                      src={getVendorImage(vendor)}
                      alt={vendor.business_name || "Local business"}
                      loading="lazy"
                    />
                    <div className="customer-vendor-details">
                      <div className="customer-vendor-heading">
                        <h2>{vendor.business_name || "Local business"}</h2>
                        <span className="customer-vendor-distance">
                          {formatDistance(vendor.distance_meters)}
                        </span>
                      </div>
                      <p>{vendor.category || "Local business"}</p>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
