import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { supabase } from "../lib/supabaseClient";
import "./VendorDashboard.css";

function formatPrice(value) {
  return `₹${Number(value).toLocaleString("en-IN")}`;
}

function getOrderGroups(orderItems) {
  const groupedOrders = new Map();

  for (const item of orderItems) {
    const order = Array.isArray(item.orders) ? item.orders[0] : item.orders;
    if (!order) {
      continue;
    }

    if (!groupedOrders.has(order.id)) {
      groupedOrders.set(order.id, { ...order, items: [] });
    }
    groupedOrders.get(order.id).items.push(item);
  }

  return [...groupedOrders.values()].sort(
    (left, right) => new Date(right.created_at) - new Date(left.created_at)
  );
}

export default function VendorDashboard() {
  const { user } = useAuth();
  const [vendor, setVendor] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadDashboard() {
      setIsLoading(true);
      setError("");

      try {
        const { data: vendorData, error: vendorError } = await supabase
          .from("vendors")
          .select("id, business_name, category, status")
          .eq("user_id", user.id)
          .maybeSingle();

        if (vendorError) {
          throw vendorError;
        }
        if (!vendorData) {
          throw new Error("No vendor profile is linked to this account.");
        }

        if (vendorData.status !== "APPROVED") {
          if (isMounted) {
            setVendor(vendorData);
          }
          return;
        }

        const [orderItemsResult, productsResult] = await Promise.all([
          supabase
            .from("order_items")
            .select(
              "id, order_id, product_id, product_name, vendor_id, quantity, unit_price, orders!inner(id, status, shipping_name, shipping_phone, shipping_address, shipping_city, shipping_state, shipping_postal_code, created_at)"
            )
            .eq("vendor_id", vendorData.id)
            .order("created_at", { ascending: false }),
          supabase
            .from("products")
            .select("id, name, category, price, stock_quantity, is_available, created_at")
            .eq("vendor_id", vendorData.id)
            .order("created_at", { ascending: false }),
        ]);

        if (orderItemsResult.error) {
          throw orderItemsResult.error;
        }
        if (productsResult.error) {
          throw productsResult.error;
        }

        if (isMounted) {
          setVendor(vendorData);
          setOrders(getOrderGroups(orderItemsResult.data || []));
          setProducts(productsResult.data || []);
        }
      } catch (loadError) {
        if (isMounted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load your vendor dashboard."
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    if (user?.id) {
      loadDashboard();
    }

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  async function handleAddProduct(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    setSuccess("");

    const formData = new FormData(event.currentTarget);
    const price = Number(formData.get("price"));
    const stockQuantity = Number(formData.get("stock_quantity"));

    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a valid product price.");
      return;
    }
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0) {
      setError("Stock quantity must be a whole number of zero or more.");
      return;
    }

    setIsSavingProduct(true);
    try {
      const { data, error: insertError } = await supabase
        .from("products")
        .insert({
          vendor_id: vendor.id,
          name: formData.get("name").trim(),
          description: formData.get("description").trim(),
          category: formData.get("category").trim(),
          price,
          stock_quantity: stockQuantity,
          image_url: formData.get("image_url").trim() || null,
          is_available: stockQuantity > 0,
        })
        .select("id, name, category, price, stock_quantity, is_available, created_at")
        .single();

      if (insertError) {
        throw insertError;
      }

      setProducts((currentProducts) => [data, ...currentProducts]);
      setSuccess(`${data.name} has been added to your store.`);
      form.reset();
    } catch (insertError) {
      setError(
        insertError instanceof Error
          ? insertError.message
          : "Unable to add this product."
      );
    } finally {
      setIsSavingProduct(false);
    }
  }

  return (
    <main className="vendor-dashboard-page">
      <header className="vendor-dashboard-header">
        <div>
          <Link className="vendor-dashboard-brand" to="/">LOCORA</Link>
          <p>Vendor workspace</p>
        </div>
        <span className="vendor-dashboard-badge">VENDOR</span>
      </header>

      <section className="vendor-dashboard-content">
        {isLoading ? (
          <p className="vendor-dashboard-message" role="status">
            Loading your vendor account...
          </p>
        ) : error && !vendor ? (
          <p className="vendor-dashboard-error" role="alert">{error}</p>
        ) : vendor?.status === "PENDING_VERIFICATION" ? (
          <div className="vendor-review-card">
            <span className="vendor-review-icon" aria-hidden="true">⌛</span>
            <p className="vendor-dashboard-eyebrow">Application received</p>
            <h1>Your account is under review</h1>
            <p>
              We’re verifying your business details. Your store dashboard will
              be available once your account is approved.
            </p>
          </div>
        ) : vendor?.status !== "APPROVED" ? (
          <div className="vendor-review-card">
            <p className="vendor-dashboard-eyebrow">Account status</p>
            <h1>{vendor?.status === "REJECTED" ? "Application not approved" : "Account unavailable"}</h1>
            <p>
              {vendor?.status === "REJECTED"
                ? "Your application was not approved. Contact LOCORA support for more information."
                : `Your current account status is ${vendor?.status || "unavailable"}.`}
            </p>
          </div>
        ) : (
          <>
            <div className="vendor-dashboard-title">
              <div>
                <p className="vendor-dashboard-eyebrow">Your store</p>
                <h1>{vendor.business_name}</h1>
                <p>{vendor.category || "Local business"} · Approved vendor</p>
              </div>
              <span className="vendor-approved-badge">APPROVED</span>
            </div>

            {error && <p className="vendor-dashboard-error" role="alert">{error}</p>}
            {success && <p className="vendor-dashboard-success" role="status">{success}</p>}

            <div className="vendor-dashboard-grid">
              <section className="vendor-dashboard-panel">
                <div className="vendor-panel-heading">
                  <div>
                    <p className="vendor-dashboard-eyebrow">Customer purchases</p>
                    <h2>Incoming orders</h2>
                  </div>
                  <span>{orders.length}</span>
                </div>

                {orders.length === 0 ? (
                  <p className="vendor-dashboard-empty">
                    No orders yet. New customer orders will appear here.
                  </p>
                ) : (
                  <div className="vendor-order-list">
                    {orders.map((order) => (
                      <article className="vendor-order-card" key={order.id}>
                        <div className="vendor-order-heading">
                          <div>
                            <p className="vendor-dashboard-eyebrow">
                              Order {order.id.slice(0, 8)}
                            </p>
                            <h3>{order.shipping_name}</h3>
                          </div>
                          <span className="vendor-order-status">{order.status}</span>
                        </div>
                        <p className="vendor-order-address">
                          {order.shipping_phone}<br />
                          {order.shipping_address}, {order.shipping_city},{" "}
                          {order.shipping_state} {order.shipping_postal_code}
                        </p>
                        <ul>
                          {order.items.map((item) => (
                            <li key={item.id}>
                              <span>{item.product_name} × {item.quantity}</span>
                              <strong>{formatPrice(Number(item.unit_price) * item.quantity)}</strong>
                            </li>
                          ))}
                        </ul>
                        <p className="vendor-order-date">
                          Placed {new Date(order.created_at).toLocaleString()}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="vendor-dashboard-panel">
                <div className="vendor-panel-heading">
                  <div>
                    <p className="vendor-dashboard-eyebrow">Store inventory</p>
                    <h2>Add a product</h2>
                  </div>
                </div>

                <form className="vendor-product-form" onSubmit={handleAddProduct}>
                  <label>
                    Product name
                    <input name="name" maxLength="200" required />
                  </label>
                  <label>
                    Category
                    <input name="category" maxLength="100" required />
                  </label>
                  <label>
                    Description
                    <textarea name="description" rows="3" />
                  </label>
                  <div className="vendor-form-row">
                    <label>
                      Price (₹)
                      <input name="price" type="number" min="0" step="0.01" required />
                    </label>
                    <label>
                      Stock
                      <input name="stock_quantity" type="number" min="0" step="1" required />
                    </label>
                  </div>
                  <label>
                    Image URL (optional)
                    <input name="image_url" type="url" />
                  </label>
                  <button
                    className="vendor-dashboard-submit"
                    type="submit"
                    disabled={isSavingProduct}
                  >
                    {isSavingProduct ? "Adding product..." : "Add product"}
                  </button>
                </form>

                <div className="vendor-product-list">
                  <h3>Your products <span>{products.length}</span></h3>
                  {products.length === 0 ? (
                    <p className="vendor-dashboard-empty">You haven’t added any products yet.</p>
                  ) : (
                    <ul>
                      {products.map((product) => (
                        <li key={product.id}>
                          <div>
                            <strong>{product.name}</strong>
                            <span>{product.category} · Stock: {product.stock_quantity}</span>
                          </div>
                          <div className="vendor-product-price">
                            <strong>{formatPrice(product.price)}</strong>
                            <span>{product.is_available ? "Available" : "Out of stock"}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
