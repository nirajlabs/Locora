import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import { useCart } from "../cart/useCart";
import { supabase } from "../lib/supabaseClient";
import "./Shopping.css";

function formatPrice(price) {
  return `₹${Number(price).toLocaleString("en-IN")}`;
}

export default function VendorProfile() {
  const { id, vendorId: legacyVendorId } = useParams();
  const vendorId = id || legacyVendorId;
  const { addToCart, itemCount, total } = useCart();
  const [vendor, setVendor] = useState(null);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [cartMessage, setCartMessage] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadVendorProfile() {
      setIsLoading(true);
      setError("");

      try {
        const [vendorResult, productsResult] = await Promise.all([
          supabase
            .from("vendors")
            .select("id, business_name, category, image_url, is_open")
            .eq("id", vendorId)
            .eq("status", "APPROVED")
            .maybeSingle(),
          supabase
            .from("products")
            .select("id, vendor_id, name, description, category, price, stock_quantity, image_url")
            .eq("vendor_id", vendorId)
            .eq("is_available", true)
            .order("created_at", { ascending: false }),
        ]);

        if (!isMounted) {
          return;
        }

        if (vendorResult.error || productsResult.error) {
          setError(
            vendorResult.error?.message ||
              productsResult.error?.message ||
              "Unable to load this vendor."
          );
        } else if (!vendorResult.data) {
          setError("This vendor is unavailable.");
        } else {
          setVendor(vendorResult.data);
          setProducts(productsResult.data || []);
        }
      } catch (loadError) {
        if (isMounted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load this vendor."
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadVendorProfile();
    return () => {
      isMounted = false;
    };
  }, [vendorId]);

  function handleAddToCart(product) {
    addToCart(product);
    setCartMessage(`${product.name} added to your cart.`);
  }

  return (
    <main className="shopping-page">
      <Navbar />

      <section className="shopping-content">
        <Link className="shopping-back-link" to="/customer-home">
          ← All local businesses
        </Link>

        {isLoading ? (
          <p className="shopping-message" role="status">Loading vendor profile...</p>
        ) : error ? (
          <p className="shopping-error" role="alert">{error}</p>
        ) : (
          <>
            <div className="vendor-profile-heading">
              <p className="shopping-eyebrow">{vendor.category || "Local business"}</p>
              <h1>{vendor.business_name}</h1>
              <p>
                {vendor.is_open
                  ? "Explore products from this local business."
                  : "This store is currently closed and is not accepting orders."}
              </p>
            </div>

            {cartMessage && <p className="shopping-success" role="status">{cartMessage}</p>}

            {products.length === 0 ? (
              <p className="shopping-message">This vendor has no products available right now.</p>
            ) : (
              <div className="vendor-products-grid">
                {products.map((product) => (
                  <article className="vendor-product-card" key={product.id}>
                    {product.image_url ? (
                      <img src={product.image_url} alt={product.name} loading="lazy" />
                    ) : (
                      <div className="vendor-product-placeholder" aria-hidden="true">LOCORA</div>
                    )}
                    <div className="vendor-product-details">
                      <p className="shopping-eyebrow">{product.category}</p>
                      <h2>{product.name}</h2>
                      {product.description && <p>{product.description}</p>}
                      <strong>{formatPrice(product.price)}</strong>
                      {!vendor.is_open ? (
                        <p className="vendor-product-stock">This store is currently closed</p>
                      ) : product.stock_quantity < 1 ? (
                        <p className="vendor-product-stock">Currently out of stock</p>
                      ) : (
                        <button
                          className="shopping-primary-button"
                          type="button"
                          onClick={() => handleAddToCart(product)}
                        >
                          Add to Cart
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {itemCount > 0 && (
        <Link className="vendor-sticky-cart" to="/cart">
          <span>
            {itemCount} {itemCount === 1 ? "item" : "items"} in your cart
          </span>
          <strong>{formatPrice(total)}</strong>
          <span className="vendor-sticky-cart-action">View cart <span aria-hidden="true">→</span></span>
        </Link>
      )}
    </main>
  );
}
