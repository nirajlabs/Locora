import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, ChevronDown, Home, MapPin, Search, ShoppingCart, UserRound } from "lucide-react";
import Navbar from "../components/Navbar";
import { useAuth } from "../auth/useAuth";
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
  food:
    "https://images.unsplash.com/photo-1546549032-9571cd6b27df?auto=format&fit=crop&w=900&q=85",
  default:
    "https://images.unsplash.com/photo-1546549032-9571cd6b27df?auto=format&fit=crop&w=900&q=85",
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

function getImageUrl(imageUrl) {
  if (typeof imageUrl === "string") {
    try {
      const url = new URL(imageUrl);
      if (url.protocol === "https:" || url.protocol === "http:") {
        return url.toString();
      }
    } catch {
      return null;
    }
  }

  return null;
}

function getProductImage(product) {
  return (
    getImageUrl(product.image_url) ||
    getImageUrl(product.vendor.image_url) ||
    CATEGORY_IMAGES[product.vendor.category?.toLowerCase()] ||
    CATEGORY_IMAGES.food
  );
}

function formatDistance(distanceMeters) {
  if (distanceMeters === null || distanceMeters === undefined) {
    return "Distance unavailable";
  }
  const distance = Number(distanceMeters);
  if (!Number.isFinite(distance) || distance < 0) {
    return "Distance unavailable";
  }
  if (distance < 100) {
    return "<0.1 km";
  }
  return `${(distance / 1000).toFixed(1)} km`;
}

function getCoordinates(location) {
  if (typeof location === "string") {
    const match = /^\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/.exec(
      location
    );
    if (match) {
      return { longitude: Number(match[1]), latitude: Number(match[2]) };
    }
  }

  if (
    location &&
    typeof location.x === "number" &&
    typeof location.y === "number"
  ) {
    return { longitude: location.x, latitude: location.y };
  }

  if (
    location &&
    Array.isArray(location.coordinates) &&
    location.coordinates.length >= 2
  ) {
    return {
      longitude: Number(location.coordinates[0]),
      latitude: Number(location.coordinates[1]),
    };
  }

  return null;
}

function getDistanceMeters(from, location) {
  const to = getCoordinates(location);
  if (!from || !to) {
    return null;
  }

  const radians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const arc =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;

  return 6371000 * 2 * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc));
}

function formatPrice(value) {
  return `₹${Number(value).toLocaleString("en-IN")}`;
}

function getCategoryIcon(category) {
  const normalizedCategory = category.toLowerCase();
  if (/grocery|market|food/.test(normalizedCategory)) {
    return "🛍️";
  }
  if (/clothing|apparel|fashion/.test(normalizedCategory)) {
    return "👕";
  }
  if (/home|decor|furniture/.test(normalizedCategory)) {
    return "🏡";
  }
  if (/beauty|care|wellness/.test(normalizedCategory)) {
    return "✨";
  }
  if (/book|stationery/.test(normalizedCategory)) {
    return "📚";
  }
  if (/service|repair/.test(normalizedCategory)) {
    return "🧰";
  }
  return "📦";
}

export default function CustomerHome() {
  const { user } = useAuth();
  const { addToCart, itemCount } = useCart();
  const [products, setProducts] = useState([]);
  const [coordinates, setCoordinates] = useState(null);
  const [locationMode, setLocationMode] = useState("nearby");
  const [locationRequestId, setLocationRequestId] = useState(0);
  const [isLocating, setIsLocating] = useState(true);
  const [locationError, setLocationError] = useState("");
  const [locationSaveError, setLocationSaveError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [isAddressMenuOpen, setIsAddressMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [cartNotice, setCartNotice] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function locateCustomer() {
      setIsLocating(true);
      setLocationSaveError("");
      let coords;
      try {
        ({ coords } = await getCurrentPosition());
      } catch (error) {
        if (isMounted) {
          setLocationError(getGeolocationError(error));
          setIsLocating(false);
        }
        return;
      }

      if (user?.id) {
        try {
          const { error: saveError } = await supabase
            .from("customers")
            .update({
              location: `(${coords.longitude},${coords.latitude})`,
            })
            .eq("user_id", user.id)
            .select("user_id")
            .single();

          if (saveError) {
            throw saveError;
          }
          if (isMounted) {
            setLocationSaveError("");
          }
        } catch (saveError) {
          console.error("Unable to save the customer's current location:", saveError);
          if (isMounted) {
            setLocationSaveError(
              "Your current location could not be saved for checkout fees. Update it from My Profile."
            );
          }
        }
      }

      if (isMounted) {
        setCoordinates({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
        setLocationError("");
        setIsLocating(false);
      }
    }

    locateCustomer();
    return () => {
      isMounted = false;
    };
  }, [locationRequestId, user?.id]);

  useEffect(() => {
    let isMounted = true;

    async function loadProducts() {
      if (locationMode === "nearby" && !coordinates) {
        if (locationError) {
          setIsLoading(false);
        }
        return;
      }

      setIsLoading(true);
      setLoadError("");

      try {
        let vendorRows;
        if (locationMode === "nearby") {
          const { data, error } = await supabase.rpc("get_nearby_vendors", {
            customer_lat: coordinates.latitude,
            customer_lon: coordinates.longitude,
          });
          if (error) {
            throw error;
          }
          vendorRows = Array.isArray(data) ? data : [];
        } else {
          const { data, error } = await supabase
            .from("vendors")
            .select("id, business_name, category, image_url, location, is_open")
            .eq("status", "APPROVED")
            .order("created_at", { ascending: false });
          if (error) {
            throw error;
          }
          vendorRows = data || [];
        }

        if (!isMounted) {
          return;
        }

        if (vendorRows.length === 0) {
          setProducts([]);
          return;
        }

        if (locationMode === "nearby") {
          const vendorIds = vendorRows.map((vendor) => vendor.id);
          const { data: vendorStatuses, error: statusError } = await supabase
            .from("vendors")
            .select("id, is_open")
            .in("id", vendorIds);
          if (statusError) {
            throw statusError;
          }

          const openByVendorId = new Map(
            (vendorStatuses || []).map((vendor) => [vendor.id, vendor.is_open])
          );
          vendorRows = vendorRows.map((vendor) => ({
            ...vendor,
            is_open: openByVendorId.get(vendor.id) ?? true,
          }));
        }

        const vendorsById = new Map(
          vendorRows.map((vendor) => [vendor.id, vendor])
        );
        const { data: productRows, error: productError } = await supabase
          .from("products")
          .select(
            "id, vendor_id, name, description, category, price, stock_quantity, image_url, created_at"
          )
          .in("vendor_id", [...vendorsById.keys()])
          .eq("is_available", true)
          .gt("stock_quantity", 0)
          .order("created_at", { ascending: false });

        if (productError) {
          throw productError;
        }
        if (!isMounted) {
          return;
        }

        setProducts(
          (productRows || []).map((product) => {
            const vendor = vendorsById.get(product.vendor_id);
            return {
              ...product,
              vendor,
              distance_meters:
                vendor.distance_meters ??
                getDistanceMeters(coordinates, vendor.location),
            };
          })
        );
      } catch (error) {
        if (isMounted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load local products."
          );
          setProducts([]);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadProducts();
    return () => {
      isMounted = false;
    };
  }, [locationMode, coordinates, locationError]);

  const categories = useMemo(
    () => [
      { label: "All", icon: "✦" },
      ...[
        ...new Set(
          products
            .map((product) => product.category?.trim())
            .map((category) => category?.trim())
            .filter(Boolean)
        ),
      ]
        .sort((left, right) => left.localeCompare(right))
        .map((label) => ({ label, icon: getCategoryIcon(label) })),
    ],
    [products]
  );
  const activeCategory = categories.some(
    (category) => category.label === selectedCategory
  )
    ? selectedCategory
    : "All";
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const categoryMatches =
        activeCategory === "All" ||
        product.category?.trim().toLowerCase() === activeCategory.toLowerCase();
      const searchMatches =
        !query ||
        `${product.name || ""} ${product.category || ""} ${product.vendor.business_name || ""} ${product.vendor.category || ""}`
          .toLowerCase()
          .includes(query);

      return categoryMatches && searchMatches;
    });
  }, [products, search, activeCategory]);

  function chooseLocationMode(mode) {
    setLocationMode(mode);
    setIsLoading(true);
  }

  function retryLocation() {
    setCoordinates(null);
    setLocationError("");
    setIsLoading(true);
    setLocationRequestId((current) => current + 1);
  }

  function focusSearch() {
    document.getElementById("app-navbar-search")?.focus();
  }

  return (
    <main className="customer-home-page">
      <Navbar searchValue={search} onSearchChange={setSearch} />

      <header className="customer-top-header">
        <div className="customer-address-menu">
          <button
            className="customer-address-trigger"
            type="button"
            aria-expanded={isAddressMenuOpen}
            onClick={() => setIsAddressMenuOpen((isOpen) => !isOpen)}
          >
            <span className="customer-address-pin" aria-hidden="true">
              <MapPin size={19} />
            </span>
            <span>
              <small>DELIVERY ADDRESS</small>
              <strong>{locationMode === "nearby" ? "Current location" : "All locations"}</strong>
            </span>
            <span className="customer-dropdown-chevron" aria-hidden="true">
              <ChevronDown size={17} />
            </span>
          </button>
          {isAddressMenuOpen && (
            <div className="customer-address-popover">
              <strong>Delivery location</strong>
              <p>
                {coordinates
                  ? `${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`
                  : locationError || "Finding your current location..."}
              </p>
              <button type="button" onClick={retryLocation}>
                Use my current location
              </button>
            </div>
          )}
        </div>

        <div className="customer-top-actions">
          <button
            className="customer-header-icon"
            type="button"
            aria-label="Focus search"
            onClick={focusSearch}
          >
            <Search size={19} aria-hidden="true" />
          </button>
          <div className="customer-notifications">
            <button
              className="customer-header-icon"
              type="button"
              aria-label="Notifications"
              aria-expanded={isNotificationsOpen}
              onClick={() => setIsNotificationsOpen((isOpen) => !isOpen)}
            >
              <Bell size={19} aria-hidden="true" />
            </button>
            {isNotificationsOpen && (
              <div className="customer-notification-popover" role="status">
                You’re all caught up.
              </div>
            )}
          </div>
        </div>
      </header>

      <section className="customer-marketplace-content">
        <section className="customer-hero-banner">
          <div className="customer-hero-copy">
            <p>LOCAL FINDS. NEIGHBOURHOOD FAVOURITES.</p>
            <h1>Your neighbourhood,<br />served fresh.</h1>
            <span>Discover useful finds and standout products from businesses around you.</span>
          </div>
          <div className="customer-hero-art" aria-hidden="true">
            <span>✦</span>
            <span>🛍️</span>
            <span>✳</span>
          </div>
          <button type="button" onClick={() => chooseLocationMode("nearby")}>
            Explore nearby <span aria-hidden="true">→</span>
          </button>
        </section>

        <section className="customer-category-section" aria-labelledby="category-title">
          <div className="customer-section-heading">
            <div>
              <p className="customer-marketplace-eyebrow">Shop neighbourhood businesses</p>
              <h2 id="category-title">Browse local products</h2>
            </div>
          </div>
          <div className="customer-category-scroll" aria-label="Product categories">
            {categories.map((category) => (
              <button
                className={`customer-category${activeCategory === category.label ? " is-selected" : ""}`}
                key={category.label}
                type="button"
                aria-pressed={activeCategory === category.label}
                onClick={() => setSelectedCategory(category.label)}
              >
                <span className="customer-category-icon" aria-hidden="true">
                  {category.icon}
                </span>
                <span>{category.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="customer-discovery-section" aria-labelledby="discover-title">
          <div className="customer-discovery-heading">
            <div>
              <p className="customer-marketplace-eyebrow">A little closer to home</p>
              <h2 id="discover-title">
                {locationMode === "nearby" ? "Around your neighbourhood" : "Local favourites"}
              </h2>
            </div>
            <div className="customer-location-tabs" role="tablist" aria-label="Vendor location">
              <button
                type="button"
                role="tab"
                aria-selected={locationMode === "nearby"}
                className={locationMode === "nearby" ? "is-selected" : ""}
                onClick={() => chooseLocationMode("nearby")}
              >
                Nearby
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={locationMode === "all"}
                className={locationMode === "all" ? "is-selected" : ""}
                onClick={() => chooseLocationMode("all")}
              >
                All
              </button>
            </div>
          </div>

          {locationSaveError && (
            <p className="customer-location-save-warning" role="alert">
              {locationSaveError}{" "}
              <Link to="/customer-profile">Open My Profile</Link>
            </p>
          )}
          {locationMode === "nearby" && locationError && (
            <div className="customer-marketplace-error" role="alert">
              <span>{locationError}</span>
              <button type="button" onClick={retryLocation}>Try again</button>
            </div>
          )}
          {loadError && (
            <p className="customer-marketplace-error" role="alert">{loadError}</p>
          )}
          {cartNotice && (
            <p className="customer-cart-notice" role="status">{cartNotice}</p>
          )}

          {isLoading ? (
            <p className="customer-marketplace-empty" role="status">
              {locationMode === "nearby" && isLocating
                ? "Finding your neighbourhood..."
                : "Loading local favourites..."}
            </p>
          ) : locationMode === "nearby" && locationError ? null : filteredProducts.length === 0 ? (
            <p className="customer-marketplace-empty">
              {products.length === 0
                ? "No products are available here yet."
                : "No products match those filters. Try another category or search."}
            </p>
          ) : (
            <>
              <p className="customer-marketplace-count">
                {filteredProducts.length} local{" "}
                {filteredProducts.length === 1 ? "favourite" : "favourites"}
              </p>
              <div className="customer-product-grid">
                {filteredProducts.map((product) => (
                  <article className="customer-product-card" key={product.id}>
                    <div className="customer-product-media">
                      <Link
                        to={`/vendor/${product.vendor.id}`}
                        aria-label={`View ${product.vendor.business_name}`}
                      >
                        <img
                          src={getProductImage(product)}
                          alt={product.name}
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.onerror = null;
                            event.currentTarget.src = CATEGORY_IMAGES.default;
                          }}
                        />
                      </Link>
                      <span className="customer-product-distance">
                        {formatDistance(product.distance_meters)}
                      </span>
                      {product.vendor.is_open === false && (
                        <span className="customer-store-closed-badge">Store closed</span>
                      )}
                    </div>
                    <div className="customer-product-details">
                      <Link
                        className="customer-product-vendor"
                        to={`/vendor/${product.vendor.id}`}
                      >
                        {product.vendor.business_name || "Local business"}
                      </Link>
                      <h3>{product.name}</h3>
                      <div className="customer-product-meta">
                        <span className="customer-product-rating">
                          <span aria-hidden="true">★</span>{" "}
                          {product.rating || product.vendor.rating || "New"}
                        </span>
                        <span>{product.category || "Uncategorized"}</span>
                      </div>
                      <div className="customer-product-footer">
                        <strong>{formatPrice(product.price)}</strong>
                        <button
                          type="button"
                          disabled={
                            !product.is_available ||
                            product.stock_quantity < 1 ||
                            product.vendor.is_open === false
                          }
                          onClick={() => {
                            addToCart(product);
                            setCartNotice(`${product.name} added to your cart.`);
                          }}
                        >
                          {product.vendor.is_open === false
                            ? "Store closed"
                            : product.is_available && product.stock_quantity > 0
                            ? "Add to Cart"
                            : "Sold out"}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </section>

      <nav className="customer-bottom-nav" aria-label="Customer navigation">
        <Link className="is-active" to="/customer-home">
          <span aria-hidden="true"><Home size={21} /></span>
          <small>Home</small>
        </Link>
        <button type="button" onClick={focusSearch}>
          <span aria-hidden="true"><Search size={21} /></span>
          <small>Search</small>
        </button>
        <Link to="/cart" aria-label={`Cart, ${itemCount} items`}>
          <span className="customer-bottom-cart-icon" aria-hidden="true">
            <ShoppingCart size={21} />
          </span>
          {itemCount > 0 && <span className="customer-bottom-cart-badge">{itemCount}</span>}
          <small>Cart</small>
        </Link>
        <Link to="/customer-profile">
          <span aria-hidden="true"><UserRound size={21} /></span>
          <small>Profile</small>
        </Link>
      </nav>
    </main>
  );
}
