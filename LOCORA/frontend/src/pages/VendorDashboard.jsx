import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChartNoAxesColumnIncreasing,
  ClipboardList,
  LayoutDashboard,
  MessageSquareText,
  Package,
  Store,
} from "lucide-react";
import { useAuth } from "../auth/useAuth";
import Navbar from "../components/Navbar";
import { supabase } from "../lib/supabaseClient";
import {
  removeVendorDocuments,
  uploadVendorDocument,
  validateVendorDocument,
} from "../lib/vendorDocuments";
import "./VendorDashboard.css";

const PRODUCT_FIELDS =
  "id, name, description, category, price, stock_quantity, image_url, is_available, created_at";
const SECTIONS = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "products", label: "Products", Icon: Package },
  { id: "orders", label: "Orders", Icon: ClipboardList },
  { id: "complaints", label: "Complaints", Icon: MessageSquareText },
];
const STATUS_LABELS = {
  PLACED: "Pending",
  PENDING: "Pending",
  PROCESSING: "Accepted",
  ACCEPTED: "Accepted",
  OUT_FOR_DELIVERY: "Out for Delivery",
  COMPLETED: "Delivered",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

function formatPrice(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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

function getVendorOrderTotal(order) {
  return order.items.reduce(
    (total, item) => total + Number(item.unit_price) * item.quantity,
    0
  );
}

function getCustomerOrderSubtotal(order) {
  const total = Number(order.total_amount);
  if (!Number.isFinite(total)) {
    return getVendorOrderTotal(order);
  }

  return Math.max(
    0,
    total - Number(order.delivery_fee || 0) - Number(order.service_charge || 0)
  );
}

function getNextStatus(status) {
  if (status === "PLACED" || status === "PENDING") {
    return "ACCEPTED";
  }
  if (status === "PROCESSING" || status === "ACCEPTED") {
    return "OUT_FOR_DELIVERY";
  }
  if (status === "OUT_FOR_DELIVERY") {
    return "DELIVERED";
  }
  return null;
}

function getSalesChart(orders) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    return { date, amount: 0 };
  });

  orders
    .filter((order) => order.status === "DELIVERED" || order.status === "COMPLETED")
    .forEach((order) => {
      const placedDate = new Date(order.created_at);
      placedDate.setHours(0, 0, 0, 0);
      const day = days.find(
        (entry) => entry.date.getTime() === placedDate.getTime()
      );
      if (day) {
        day.amount += getVendorOrderTotal(order);
      }
    });

  const maxAmount = Math.max(...days.map((day) => day.amount), 1);
  return days.map((day) => ({
    ...day,
    height: Math.max(5, (day.amount / maxAmount) * 100),
    label: new Intl.DateTimeFormat("en", { weekday: "short" }).format(day.date),
  }));
}

function getComplaintStatus(status) {
  return status === "RESOLVED" ? "Resolved" : "Pending";
}

export default function VendorDashboard() {
  const { user } = useAuth();
  const [vendor, setVendor] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [activeSection, setActiveSection] = useState("overview");
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [busyProductId, setBusyProductId] = useState(null);
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [isUpdatingStore, setIsUpdatingStore] = useState(false);
  const [isSubmittingComplaint, setIsSubmittingComplaint] = useState(false);
  const [isUploadingDocuments, setIsUploadingDocuments] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [documentUploadError, setDocumentUploadError] = useState("");
  const [documentUploadSuccess, setDocumentUploadSuccess] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadDashboard() {
      setIsLoading(true);
      setError("");

      try {
        const { data: vendorData, error: vendorError } = await supabase
          .from("vendors")
          .select(
            "id, business_name, category, status, is_open, document_url, id_document_url"
          )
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

        const [orderItemsResult, productsResult, complaintsResult] =
          await Promise.all([
            supabase
              .from("order_items")
              .select(
                "id, order_id, product_id, product_name, vendor_id, quantity, unit_price, orders!inner(id, status, total_amount, delivery_fee, service_charge, shipping_name, shipping_phone, shipping_address, shipping_city, shipping_state, shipping_postal_code, created_at)"
              )
              .eq("vendor_id", vendorData.id)
              .order("created_at", { ascending: false }),
            supabase
              .from("products")
              .select(PRODUCT_FIELDS)
              .eq("vendor_id", vendorData.id)
              .order("created_at", { ascending: false }),
            supabase
              .from("complaints")
              .select("id, subject, message, status, admin_response, created_at")
              .eq("vendor_id", vendorData.id)
              .order("created_at", { ascending: false }),
          ]);

        if (orderItemsResult.error) {
          throw orderItemsResult.error;
        }
        if (productsResult.error) {
          throw productsResult.error;
        }
        if (complaintsResult.error) {
          throw complaintsResult.error;
        }

        if (isMounted) {
          setVendor(vendorData);
          setOrders(getOrderGroups(orderItemsResult.data || []));
          setProducts(productsResult.data || []);
          setComplaints(complaintsResult.data || []);
        }
      } catch (loadError) {
        if (isMounted) {
          console.error("Unable to load vendor dashboard:", loadError);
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

  const chartData = useMemo(() => getSalesChart(orders), [orders]);
  const totalRevenue = orders
    .filter((order) => order.status === "DELIVERED" || order.status === "COMPLETED")
    .reduce((sum, order) => sum + getVendorOrderTotal(order), 0);
  const activeProducts = products.filter(
    (product) => product.is_available && product.stock_quantity > 0
  ).length;

  async function handleUploadDocuments(event) {
    event.preventDefault();
    setDocumentUploadError("");
    setDocumentUploadSuccess("");

    const form = event.currentTarget;
    const formData = new FormData(form);
    const businessLicense = formData.get("businessLicense");
    const idProof = formData.get("idProof");
    const hasBusinessLicense = businessLicense instanceof File && businessLicense.size > 0;
    const hasIdProof = idProof instanceof File && idProof.size > 0;
    const uploadedPaths = [];

    try {
      if (!hasBusinessLicense && !hasIdProof) {
        throw new Error("Choose at least one document to upload.");
      }
      if (!hasBusinessLicense && !vendor.document_url) {
        throw new Error("Please upload your business license.");
      }
      if (!hasIdProof && !vendor.id_document_url) {
        throw new Error("Please upload your ID proof.");
      }
      if (hasBusinessLicense) {
        validateVendorDocument(businessLicense, "Business license");
      }
      if (hasIdProof) {
        validateVendorDocument(idProof, "ID proof");
      }

      setIsUploadingDocuments(true);
      const updates = {};
      if (hasBusinessLicense) {
        const upload = await uploadVendorDocument(
          user.id,
          businessLicense,
          "business-license"
        );
        uploadedPaths.push(upload.path);
        updates.document_url = upload.url;
      }
      if (hasIdProof) {
        const upload = await uploadVendorDocument(user.id, idProof, "id-proof");
        uploadedPaths.push(upload.path);
        updates.id_document_url = upload.url;
      }

      const { data, error: updateError } = await supabase
        .from("vendors")
        .update(updates)
        .eq("user_id", user.id)
        .eq("status", "PENDING_VERIFICATION")
        .select("id, document_url, id_document_url")
        .maybeSingle();

      if (updateError) {
        throw updateError;
      }
      if (!data) {
        throw new Error("Your pending vendor profile could not be updated.");
      }

      setVendor((currentVendor) => ({ ...currentVendor, ...data }));
      setDocumentUploadSuccess("Your verification documents have been uploaded.");
      uploadedPaths.length = 0;
      form.reset();
    } catch (uploadError) {
      if (uploadedPaths.length > 0) {
        try {
          await removeVendorDocuments(uploadedPaths);
        } catch (cleanupError) {
          console.error("Unable to clean up uploaded verification files:", cleanupError);
        }
      }
      setDocumentUploadError(
        uploadError instanceof Error
          ? uploadError.message
          : "Unable to upload your verification documents."
      );
    } finally {
      setIsUploadingDocuments(false);
    }
  }

  async function handleSaveProduct(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    setSuccess("");

    const formData = new FormData(form);
    const price = Number(formData.get("price"));
    const stockQuantity = Number(formData.get("stock_quantity"));
    const name = formData.get("name").trim();
    const category = formData.get("category").trim();

    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a valid product price.");
      return;
    }
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0) {
      setError("Stock quantity must be a whole number of zero or more.");
      return;
    }
    if (!name || !category) {
      setError("Product name and category are required.");
      return;
    }

    const productValues = {
      name,
      description: formData.get("description").trim(),
      category,
      price,
      stock_quantity: stockQuantity,
      image_url: formData.get("image_url").trim() || null,
      is_available:
        stockQuantity > 0 &&
        (editingProduct
          ? editingProduct.stock_quantity < 1 || editingProduct.is_available
          : true),
    };

    setIsSavingProduct(true);
    try {
      const query = editingProduct
        ? supabase
            .from("products")
            .update(productValues)
            .eq("id", editingProduct.id)
            .eq("vendor_id", vendor.id)
        : supabase.from("products").insert({
            ...productValues,
            vendor_id: vendor.id,
          });
      const { data, error: saveError } = await query
        .select(PRODUCT_FIELDS)
        .single();

      if (saveError) {
        throw saveError;
      }

      setProducts((current) =>
        editingProduct
          ? current.map((product) => (product.id === data.id ? data : product))
          : [data, ...current]
      );
      setSuccess(
        editingProduct ? `${data.name} has been updated.` : `${data.name} has been added.`
      );
      setEditingProduct(null);
      form.reset();
    } catch (saveError) {
      console.error("Unable to save product:", saveError);
      setError(
        saveError instanceof Error ? saveError.message : "Unable to save this product."
      );
    } finally {
      setIsSavingProduct(false);
    }
  }

  async function handleDeleteProduct(product) {
    if (!window.confirm(`Delete "${product.name}" from your products?`)) {
      return;
    }

    setBusyProductId(product.id);
    setError("");
    setSuccess("");
    try {
      const { error: deleteError } = await supabase
        .from("products")
        .delete()
        .eq("id", product.id)
        .eq("vendor_id", vendor.id);

      if (deleteError) {
        throw deleteError;
      }

      setProducts((current) => current.filter((entry) => entry.id !== product.id));
      setSuccess(`${product.name} has been deleted.`);
      if (editingProduct?.id === product.id) {
        setEditingProduct(null);
      }
    } catch (deleteError) {
      console.error("Unable to delete product:", deleteError);
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete this product."
      );
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleToggleAvailability(product) {
    const nextAvailability = !product.is_available && product.stock_quantity > 0;
    if (!product.is_available && !nextAvailability) {
      setError("Add stock to this product before marking it available.");
      return;
    }

    setBusyProductId(product.id);
    setError("");
    setSuccess("");
    try {
      const { data, error: updateError } = await supabase
        .from("products")
        .update({ is_available: nextAvailability })
        .eq("id", product.id)
        .eq("vendor_id", vendor.id)
        .select(PRODUCT_FIELDS)
        .single();

      if (updateError) {
        throw updateError;
      }
      setProducts((current) =>
        current.map((entry) => (entry.id === data.id ? data : entry))
      );
      setSuccess(
        nextAvailability
          ? `${product.name} is available to customers.`
          : `${product.name} is now out of stock.`
      );
    } catch (updateError) {
      console.error("Unable to update product availability:", updateError);
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update product availability."
      );
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleStoreToggle() {
    setIsUpdatingStore(true);
    setError("");
    setSuccess("");
    try {
      const { data, error: updateError } = await supabase.rpc(
        "vendor_set_store_status",
        { p_is_open: !vendor.is_open }
      );
      if (updateError) {
        throw updateError;
      }
      setVendor((current) => ({ ...current, is_open: data }));
      setSuccess(data ? "Your store is open." : "Your store is closed.");
    } catch (updateError) {
      console.error("Unable to update store status:", updateError);
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update store status."
      );
    } finally {
      setIsUpdatingStore(false);
    }
  }

  async function handleUpdateOrderStatus(order) {
    const nextStatus = getNextStatus(order.status);
    if (!nextStatus) {
      return;
    }

    setBusyOrderId(order.id);
    setError("");
    setSuccess("");
    try {
      const { error: statusError } = await supabase.rpc(
        "vendor_update_order_status",
        {
          p_order_id: order.id,
          p_status: nextStatus,
        }
      );

      if (statusError) {
        throw statusError;
      }

      setOrders((current) =>
        current.map((entry) =>
          entry.id === order.id ? { ...entry, status: nextStatus } : entry
        )
      );
      setSuccess(`Order ${order.id.slice(0, 8)} moved to ${STATUS_LABELS[nextStatus]}.`);
    } catch (statusError) {
      console.error("Unable to update order status:", statusError);
      setError(
        statusError instanceof Error
          ? statusError.message
          : "Unable to update this order."
      );
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleSubmitComplaint(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setIsSubmittingComplaint(true);
    setError("");
    setSuccess("");

    try {
      const { data, error: complaintError } = await supabase
        .from("complaints")
        .insert({
          vendor_id: vendor.id,
          subject: formData.get("subject").trim(),
          message: formData.get("message").trim(),
        })
        .select("id, subject, message, status, admin_response, created_at")
        .single();

      if (complaintError) {
        throw complaintError;
      }

      setComplaints((current) => [data, ...current]);
      setSuccess("Your complaint has been sent to the Admin.");
      form.reset();
    } catch (complaintError) {
      console.error("Unable to submit vendor complaint:", complaintError);
      setError(
        complaintError instanceof Error
          ? complaintError.message
          : "Unable to submit your complaint."
      );
    } finally {
      setIsSubmittingComplaint(false);
    }
  }

  if (isLoading) {
    return (
      <main className="vendor-dashboard-page">
        <Navbar />
        <p className="vendor-dashboard-message" role="status">
          Loading your vendor account...
        </p>
      </main>
    );
  }

  if (error && !vendor) {
    return (
      <main className="vendor-dashboard-page">
        <Navbar />
        <p className="vendor-dashboard-error" role="alert">{error}</p>
      </main>
    );
  }

  if (vendor?.status === "PENDING_VERIFICATION") {
    return (
      <main className="vendor-dashboard-page">
        <Navbar workspaceName={vendor.business_name} />
        <section className="vendor-dashboard-content">
          <div className="vendor-review-card">
            <span className="vendor-review-icon" aria-hidden="true">⌛</span>
            <p className="vendor-dashboard-eyebrow">Application received</p>
            <h1>Your account is under review</h1>
            <p>
              We’re verifying your business details. Your store dashboard will
              be available once your account is approved.
            </p>
            <section className="vendor-pending-documents">
              <h2>Verification documents</h2>
              <p>Upload a PDF, JPG, or PNG file up to 1 MB for each document.</p>
              {vendor.document_url && (
                <p>
                  Business license uploaded.{" "}
                  <a href={vendor.document_url} target="_blank" rel="noopener noreferrer">
                    View document
                  </a>
                </p>
              )}
              {vendor.id_document_url && (
                <p>
                  ID proof uploaded.{" "}
                  <a href={vendor.id_document_url} target="_blank" rel="noopener noreferrer">
                    View document
                  </a>
                </p>
              )}
              {documentUploadError && (
                <p className="vendor-dashboard-error" role="alert">
                  {documentUploadError}
                </p>
              )}
              {documentUploadSuccess && (
                <p className="vendor-dashboard-success" role="status">
                  {documentUploadSuccess}
                </p>
              )}
              <form className="vendor-product-form vendor-document-upload-form" onSubmit={handleUploadDocuments}>
                <label>
                  Business license
                  <input
                    name="businessLicense"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    required={!vendor.document_url}
                  />
                </label>
                <label>
                  ID proof
                  <input
                    name="idProof"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    required={!vendor.id_document_url}
                  />
                </label>
                <button className="vendor-dashboard-submit" type="submit" disabled={isUploadingDocuments}>
                  {isUploadingDocuments ? "Uploading documents..." : "Upload documents"}
                </button>
              </form>
            </section>
          </div>
        </section>
      </main>
    );
  }

  if (vendor?.status !== "APPROVED") {
    return (
      <main className="vendor-dashboard-page">
        <Navbar workspaceName={vendor?.business_name} />
        <section className="vendor-review-card">
          <p className="vendor-dashboard-eyebrow">Account status</p>
          <h1>
            {vendor?.status === "REJECTED"
              ? "Application not approved"
              : "Account unavailable"}
          </h1>
          <p>
            {vendor?.status === "REJECTED"
              ? "Your application was not approved. Contact LOCORA support for more information."
              : `Your current account status is ${vendor?.status || "unavailable"}.`}
          </p>
        </section>
      </main>
    );
  }

  return (
    <div className="vendor-dashboard-shell">
      <aside className="vendor-sidebar">
        <Link className="vendor-sidebar-brand" to="/">LOCORA</Link>
        <p className="vendor-sidebar-caption">VENDOR WORKSPACE</p>
        <nav className="vendor-sidebar-nav" aria-label="Vendor dashboard sections">
          {SECTIONS.map(({ id, label, Icon }) => (
            <button
              className={`vendor-sidebar-link${activeSection === id ? " is-active" : ""}`}
              key={id}
              onClick={() => setActiveSection(id)}
              type="button"
              aria-current={activeSection === id ? "page" : undefined}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{label}</span>
              {id === "orders" && <span className="vendor-sidebar-count">{orders.length}</span>}
            </button>
          ))}
        </nav>
        <div className="vendor-sidebar-store">
          <Store size={17} aria-hidden="true" />
          <span>{vendor.business_name}</span>
        </div>
      </aside>

      <main className="vendor-dashboard-page">
        <Navbar workspaceName={vendor.business_name} />
        <section className="vendor-dashboard-content">
          <header className="vendor-dashboard-topline">
            <div>
              <p className="vendor-dashboard-eyebrow">{vendor.category || "Local business"} · Vendor workspace</p>
              <h1>{SECTIONS.find((section) => section.id === activeSection)?.label}</h1>
            </div>
            <button
              className={`vendor-store-toggle${vendor.is_open ? " is-open" : " is-closed"}`}
              disabled={isUpdatingStore}
              onClick={handleStoreToggle}
              type="button"
              aria-pressed={Boolean(vendor.is_open)}
            >
              <span className="vendor-store-indicator" />
              {isUpdatingStore
                ? "Updating..."
                : vendor.is_open
                  ? "Store Open"
                  : "Store Closed"}
            </button>
          </header>

          {error && <p className="vendor-dashboard-error" role="alert">{error}</p>}
          {success && <p className="vendor-dashboard-success" role="status">{success}</p>}

          {activeSection === "overview" && (
            <div className="vendor-overview">
              <div className="vendor-stat-grid">
                <article className="vendor-stat-card">
                  <span>Total Revenue</span>
                  <strong>{formatPrice(totalRevenue)}</strong>
                  <small>From delivered orders</small>
                </article>
                <article className="vendor-stat-card">
                  <span>Total Orders</span>
                  <strong>{orders.length}</strong>
                  <small>Orders containing your products</small>
                </article>
                <article className="vendor-stat-card">
                  <span>Active Products</span>
                  <strong>{activeProducts}</strong>
                  <small>In stock and visible to customers</small>
                </article>
              </div>

              <section className="vendor-dashboard-panel vendor-revenue-panel">
                <div className="vendor-panel-heading">
                  <div>
                    <p className="vendor-dashboard-eyebrow">Last seven days</p>
                    <h2>Revenue overview</h2>
                  </div>
                  <ChartNoAxesColumnIncreasing size={21} aria-hidden="true" />
                </div>
                <div className="vendor-revenue-chart" role="img" aria-label="Daily delivered-order revenue for the last seven days">
                  {chartData.map((day) => (
                    <div className="vendor-chart-column" key={day.date.toISOString()}>
                      <strong>{day.amount > 0 ? formatPrice(day.amount) : ""}</strong>
                      <div className="vendor-chart-track">
                        <span style={{ height: `${day.height}%` }} />
                      </div>
                      <small>{day.label}</small>
                    </div>
                  ))}
                </div>
                <p className="vendor-chart-note">Only delivered orders are included in revenue.</p>
              </section>

              <section className="vendor-dashboard-panel vendor-overview-orders">
                <div className="vendor-panel-heading">
                  <div>
                    <p className="vendor-dashboard-eyebrow">Latest activity</p>
                    <h2>Recent orders</h2>
                  </div>
                  <button type="button" className="vendor-text-button" onClick={() => setActiveSection("orders")}>
                    View all
                  </button>
                </div>
                {orders.length === 0 ? (
                  <p className="vendor-dashboard-empty">Your customer orders will appear here.</p>
                ) : (
                  <div className="vendor-recent-order-list">
                    {orders.slice(0, 4).map((order) => (
                      <div className="vendor-recent-order" key={order.id}>
                        <div>
                          <strong>{order.shipping_name}</strong>
                          <span>{order.items.length} product line{order.items.length === 1 ? "" : "s"} · {STATUS_LABELS[order.status] || order.status}</span>
                        </div>
                        <strong>{formatPrice(getVendorOrderTotal(order))}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeSection === "products" && (
            <div className="vendor-products-section">
              <section className="vendor-dashboard-panel">
                <div className="vendor-panel-heading">
                  <div>
                    <p className="vendor-dashboard-eyebrow">Inventory management</p>
                    <h2>{editingProduct ? "Edit product" : "Add a product"}</h2>
                  </div>
                  {editingProduct && (
                    <button
                      className="vendor-text-button"
                      type="button"
                      onClick={() => setEditingProduct(null)}
                    >
                      Cancel edit
                    </button>
                  )}
                </div>
                <form
                  className="vendor-product-form"
                  key={editingProduct?.id || "new-product"}
                  onSubmit={handleSaveProduct}
                >
                  <label>
                    Product name
                    <input name="name" maxLength="200" defaultValue={editingProduct?.name || ""} required />
                  </label>
                  <label>
                    Category
                    <input name="category" maxLength="100" defaultValue={editingProduct?.category || ""} required />
                  </label>
                  <label>
                    Description
                    <textarea name="description" rows="3" defaultValue={editingProduct?.description || ""} />
                  </label>
                  <div className="vendor-form-row">
                    <label>
                      Price (₹)
                      <input name="price" type="number" min="0" step="0.01" defaultValue={editingProduct?.price ?? ""} required />
                    </label>
                    <label>
                      Stock quantity
                      <input name="stock_quantity" type="number" min="0" step="1" defaultValue={editingProduct?.stock_quantity ?? 1} required />
                    </label>
                  </div>
                  <label>
                    Image URL
                    <input name="image_url" type="url" defaultValue={editingProduct?.image_url || ""} />
                  </label>
                  <button className="vendor-dashboard-submit" type="submit" disabled={isSavingProduct}>
                    {isSavingProduct
                      ? "Saving product..."
                      : editingProduct
                        ? "Save product"
                        : "Add product"}
                  </button>
                </form>
              </section>

              <section className="vendor-dashboard-panel">
                <div className="vendor-panel-heading">
                  <div>
                    <p className="vendor-dashboard-eyebrow">Your catalog</p>
                    <h2>Products</h2>
                  </div>
                  <span>{products.length}</span>
                </div>
                {products.length === 0 ? (
                  <p className="vendor-dashboard-empty">You haven’t added any products yet.</p>
                ) : (
                  <div className="vendor-table-wrap">
                    <table className="vendor-data-table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Category</th>
                          <th>Price</th>
                          <th>Stock</th>
                          <th>Visibility</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {products.map((product) => (
                          <tr key={product.id}>
                            <td data-label="Product">{product.name}</td>
                            <td data-label="Category">{product.category}</td>
                            <td data-label="Price">{formatPrice(product.price)}</td>
                            <td data-label="Stock">{product.stock_quantity}</td>
                            <td data-label="Visibility">
                              <button
                                className={`vendor-availability-toggle${product.is_available ? " is-available" : " is-unavailable"}`}
                                disabled={
                                  busyProductId === product.id ||
                                  (!product.is_available && product.stock_quantity < 1)
                                }
                                onClick={() => handleToggleAvailability(product)}
                                type="button"
                                aria-pressed={!product.is_available}
                              >
                                {product.is_available ? "Available" : "Out of stock"}
                              </button>
                            </td>
                            <td data-label="Actions">
                              <div className="vendor-table-actions">
                                <button
                                  className="vendor-table-edit"
                                  disabled={busyProductId === product.id}
                                  onClick={() => {
                                    setEditingProduct(product);
                                    setError("");
                                    setSuccess("");
                                  }}
                                  type="button"
                                >
                                  Edit
                                </button>
                                <button
                                  className="vendor-table-delete"
                                  disabled={busyProductId === product.id}
                                  onClick={() => handleDeleteProduct(product)}
                                  type="button"
                                >
                                  {busyProductId === product.id ? "Working..." : "Delete"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {activeSection === "orders" && (
            <section className="vendor-dashboard-panel">
              <div className="vendor-panel-heading">
                <div>
                  <p className="vendor-dashboard-eyebrow">Fulfillment</p>
                  <h2>Customer orders</h2>
                </div>
                <span>{orders.length}</span>
              </div>
              {orders.length === 0 ? (
                <p className="vendor-dashboard-empty">No orders yet. New customer orders will appear here.</p>
              ) : (
                <div className="vendor-table-wrap">
                  <table className="vendor-data-table vendor-orders-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Order items</th>
                        <th>Order total</th>
                        <th>Delivery address</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((order) => {
                        const nextStatus = getNextStatus(order.status);
                        return (
                          <tr key={order.id}>
                            <td data-label="Customer">
                              <strong>{order.shipping_name}</strong>
                              <span className="vendor-table-secondary">{order.shipping_phone}</span>
                              <span className="vendor-table-secondary">#{order.id.slice(0, 8)}</span>
                            </td>
                            <td data-label="Order items">
                              <ul className="vendor-order-items">
                                {order.items.map((item) => (
                                  <li key={item.id}>
                                    {item.product_name} × {item.quantity}
                                  </li>
                                ))}
                              </ul>
                            </td>
                            <td data-label="Order total">
                              <strong className="vendor-order-total-paid">
                                {formatPrice(order.total_amount)}
                              </strong>
                              <span className="vendor-order-total-breakdown">
                                Subtotal: {formatPrice(getCustomerOrderSubtotal(order))} | Fees:{" "}
                                {formatPrice(
                                  Number(order.delivery_fee || 0) +
                                    Number(order.service_charge || 0)
                                )}
                              </span>
                            </td>
                            <td data-label="Delivery address">
                              {[order.shipping_address, order.shipping_city, order.shipping_state, order.shipping_postal_code]
                                .filter(Boolean)
                                .join(", ")}
                            </td>
                            <td data-label="Status">
                              <span className="vendor-order-status-badge">
                                {STATUS_LABELS[order.status] || order.status}
                              </span>
                            </td>
                            <td data-label="Action">
                              {nextStatus ? (
                                <button
                                  className="vendor-status-action"
                                  disabled={busyOrderId === order.id}
                                  onClick={() => handleUpdateOrderStatus(order)}
                                  type="button"
                                >
                                  {busyOrderId === order.id
                                    ? "Updating..."
                                    : `Mark ${STATUS_LABELS[nextStatus]}`}
                                </button>
                              ) : (
                                <span className="vendor-table-secondary">
                                  {order.status === "CANCELLED" ? "Cancelled" : "Complete"}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeSection === "complaints" && (
            <div className="vendor-complaints-layout">
              <section className="vendor-dashboard-panel">
                <div className="vendor-panel-heading">
                  <div>
                    <p className="vendor-dashboard-eyebrow">Support</p>
                    <h2>Contact the Admin</h2>
                  </div>
                </div>
                <form className="vendor-product-form" onSubmit={handleSubmitComplaint}>
                  <label>
                    Subject
                    <input name="subject" maxLength="160" required />
                  </label>
                  <label>
                    Message
                    <textarea name="message" rows="6" maxLength="5000" required />
                  </label>
                  <button className="vendor-dashboard-submit" type="submit" disabled={isSubmittingComplaint}>
                    {isSubmittingComplaint ? "Sending complaint..." : "Send complaint"}
                  </button>
                </form>
              </section>

              <section className="vendor-dashboard-panel">
                <div className="vendor-panel-heading">
                  <div>
                    <p className="vendor-dashboard-eyebrow">Your requests</p>
                    <h2>Past complaints</h2>
                  </div>
                  <span>{complaints.length}</span>
                </div>
                {complaints.length === 0 ? (
                  <p className="vendor-dashboard-empty">Your support requests will appear here.</p>
                ) : (
                  <div className="vendor-complaint-list">
                    {complaints.map((complaint) => (
                      <article className="vendor-complaint-card" key={complaint.id}>
                        <header>
                          <strong>{complaint.subject}</strong>
                          <span className={`vendor-complaint-status${complaint.status === "RESOLVED" ? " is-resolved" : ""}`}>
                            {getComplaintStatus(complaint.status)}
                          </span>
                        </header>
                        <p>{complaint.message}</p>
                        {complaint.admin_response && (
                          <blockquote>{complaint.admin_response}</blockquote>
                        )}
                        <time dateTime={complaint.created_at}>
                          {new Date(complaint.created_at).toLocaleString()}
                        </time>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
