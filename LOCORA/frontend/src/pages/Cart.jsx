import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../cart/useCart";
import { useAuth } from "../auth/useAuth";
import Navbar from "../components/Navbar";
import { supabase } from "../lib/supabaseClient";
import "./Shopping.css";

const EMPTY_DELIVERY_DETAILS = {
  name: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  postalCode: "",
};

function formatPrice(price) {
  return `₹${Number(price).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getErrorMessage(error, fallback) {
  return typeof error?.message === "string" ? error.message : fallback;
}

export default function Cart() {
  const { user } = useAuth();
  const {
    items,
    itemCount,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();
  const [deliveryDetails, setDeliveryDetails] = useState(EMPTY_DELIVERY_DETAILS);
  const [quotedSubtotal, setQuotedSubtotal] = useState(0);
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [serviceCharge, setServiceCharge] = useState(0);
  const [quotedTotal, setQuotedTotal] = useState(0);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [hasCustomerProfile, setHasCustomerProfile] = useState(false);
  const [isFeeLoading, setIsFeeLoading] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [feeError, setFeeError] = useState(null);
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function loadDeliveryDetails() {
      if (!user?.id) {
        setIsProfileLoading(false);
        return;
      }

      setIsProfileLoading(true);
      setHasCustomerProfile(false);
      try {
        const { data, error: profileError } = await supabase
          .from("customers")
          .select("name, phone, address, city, state, postal_code")
          .eq("user_id", user.id)
          .maybeSingle();

        if (profileError) {
          console.error("Failed to fetch saved customer delivery details:", profileError);
          throw profileError;
        }

        if (!data) {
          throw new Error("No saved customer profile was found.");
        }
        if (isMounted) {
          setHasCustomerProfile(true);
          setDeliveryDetails({
            name: data.name || "",
            phone: data.phone || "",
            address: data.address || "",
            city: data.city || "",
            state: data.state || "",
            postalCode: data.postal_code || "",
          });
        }
      } catch (profileError) {
        if (isMounted) {
          setError(
            `Saved delivery details could not be loaded: ${getErrorMessage(
              profileError,
              "unknown error"
            )}`
          );
        }
      } finally {
        if (isMounted) {
          setIsProfileLoading(false);
        }
      }
    }

    loadDeliveryDetails();
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  useEffect(() => {
    let isMounted = true;

    async function quoteDelivery() {
      if (!user?.id || items.length === 0) {
        setQuotedSubtotal(0);
        setDeliveryFee(0);
        setServiceCharge(0);
        setQuotedTotal(0);
        setFeeError(null);
        setIsFeeLoading(false);
        return;
      }

      setIsFeeLoading(true);
      setFeeError(null);
      try {
        const { data, error: quoteError } = await supabase.rpc(
          "calculate_delivery_fee",
          {
            p_items: items.map((item) => ({
              product_id: item.id,
              quantity: item.quantity,
            })),
          }
        );

        if (quoteError) {
          throw quoteError;
        }

        const subtotal = Number(data?.subtotal);
        const fee = Number(data?.delivery_fee);
        const charge = Number(data?.service_charge);
        const total = Number(data?.total);
        if (
          !Number.isFinite(subtotal) ||
          subtotal < 0 ||
          !Number.isFinite(fee) ||
          fee < 0 ||
          !Number.isFinite(charge) ||
          charge < 0 ||
          !Number.isFinite(total) ||
          total + 0.005 < subtotal + fee + charge
        ) {
          throw new Error("Supabase returned an invalid checkout quote.");
        }
        if (isMounted) {
          setQuotedSubtotal(subtotal);
          setDeliveryFee(fee);
          setServiceCharge(charge);
          setQuotedTotal(total);
        }
      } catch (quoteError) {
        console.error("Unable to calculate checkout delivery fee:", quoteError);
        if (isMounted) {
          const message =
            typeof quoteError?.message === "string"
              ? quoteError.message.toLowerCase()
              : "";
          const missingQuoteFunction =
            quoteError?.code === "PGRST202" ||
            (quoteError?.status === 404 &&
              message.includes("calculate_delivery_fee"));

          setFeeError({
            type: missingQuoteFunction ? "setup" : "location",
            message: missingQuoteFunction
              ? "The delivery-fee RPC is not installed in Supabase."
              : getErrorMessage(
                  quoteError,
                  "Unable to calculate the delivery fee."
                ),
          });
        }
      } finally {
        if (isMounted) {
          setIsFeeLoading(false);
        }
      }
    }

    quoteDelivery();
    return () => {
      isMounted = false;
    };
  }, [items, user?.id]);

  function updateDeliveryField(event) {
    const { name, value } = event.target;
    setDeliveryDetails((current) => ({ ...current, [name]: value }));
  }

  const savedAddress = [
    deliveryDetails.address,
    deliveryDetails.city,
    deliveryDetails.state,
    deliveryDetails.postalCode,
  ]
    .filter(Boolean)
    .join(", ");

  async function handleCheckout(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    const orderedItems = items.map((item) => ({ ...item }));
    try {
      const { data: orderId, error: checkoutError } = await supabase.rpc(
        "place_order",
        {
          p_items: orderedItems.map((item) => ({
            product_id: item.id,
            quantity: item.quantity,
          })),
          p_shipping_name: deliveryDetails.name.trim(),
          p_shipping_phone: deliveryDetails.phone.trim(),
          p_shipping_address: deliveryDetails.address.trim(),
          p_shipping_city: deliveryDetails.city.trim(),
          p_shipping_state: deliveryDetails.state.trim(),
          p_shipping_postal_code: deliveryDetails.postalCode.trim(),
        }
      );

      if (checkoutError) {
        throw checkoutError;
      }
      if (typeof orderId !== "string" || !orderId) {
        throw new Error("Supabase did not return an order reference.");
      }

      clearCart();
      setIsCheckingOut(false);
      setSuccess({
        id: orderId,
        status: "PLACED",
        items: orderedItems.map((item) => ({
          product_name: item.name,
          quantity: item.quantity,
          unit_price: Number(item.price),
        })),
        subtotal: quotedSubtotal,
        deliveryFee,
        serviceCharge,
        total: quotedTotal,
        shipping_name: deliveryDetails.name.trim(),
        shipping_phone: deliveryDetails.phone.trim(),
        shipping_address: deliveryDetails.address.trim(),
        shipping_city: deliveryDetails.city.trim(),
        shipping_state: deliveryDetails.state.trim(),
        shipping_postal_code: deliveryDetails.postalCode.trim(),
      });

      try {
        const [orderResult, itemsResult] = await Promise.all([
          supabase
            .from("orders")
            .select(
              "id, status, total_amount, delivery_fee, service_charge, created_at, shipping_name, shipping_phone, shipping_address, shipping_city, shipping_state, shipping_postal_code"
            )
            .eq("id", orderId)
            .single(),
          supabase
            .from("order_items")
            .select("product_name, quantity, unit_price")
            .eq("order_id", orderId)
            .order("created_at", { ascending: true }),
        ]);

        if (orderResult.error) {
          throw orderResult.error;
        }
        if (itemsResult.error) {
          throw itemsResult.error;
        }

        const persistedOrder = orderResult.data;
        setSuccess({
          ...persistedOrder,
          items: itemsResult.data || [],
          subtotal: (itemsResult.data || []).reduce(
            (sum, item) => sum + Number(item.unit_price) * item.quantity,
            0
          ),
          deliveryFee: Number(persistedOrder.delivery_fee),
          serviceCharge: Number(persistedOrder.service_charge),
          total: Number(persistedOrder.total_amount),
        });
      } catch (receiptError) {
        console.error("Order was placed, but its receipt could not be loaded:", receiptError);
        setSuccess((current) => ({
          ...current,
          receiptWarning:
            "The order was placed, but we could not load its saved receipt details. Keep your order reference above.",
        }));
      }
    } catch (checkoutError) {
      setError(
        getErrorMessage(checkoutError, "Unable to place your order. Please try again.")
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="shopping-page">
      <Navbar />

      <section className="shopping-content">
        <p className="shopping-eyebrow">Your selection</p>
        <h1 className="shopping-page-title">Shopping Cart</h1>

        {success ? (
          <section className="shopping-order-success" aria-labelledby="order-success-title">
            <div className="shopping-success-mark" aria-hidden="true">✓</div>
            <p className="shopping-eyebrow">ORDER CONFIRMED</p>
            <h2 id="order-success-title">Thank you for shopping local!</h2>
            <p className="shopping-order-reference">
              Order reference <strong>{success.id}</strong>
            </p>
            <p className="shopping-order-status">Status: {success.status}</p>

            {success.receiptWarning && (
              <p className="shopping-error" role="alert">{success.receiptWarning}</p>
            )}

            <div className="shopping-success-details">
              <section>
                <h3>Items ordered</h3>
                {success.items.map((item, index) => (
                  <div className="shopping-success-item" key={`${item.product_name}-${index}`}>
                    <span>{item.product_name} × {item.quantity}</span>
                    <strong>
                      {formatPrice(Number(item.unit_price) * item.quantity)}
                    </strong>
                  </div>
                ))}
              </section>
              <section>
                <h3>Delivery address</h3>
                <p>{success.shipping_name}</p>
                <p>{success.shipping_phone}</p>
                <p>
                  {success.shipping_address}, {success.shipping_city},{" "}
                  {success.shipping_state} {success.shipping_postal_code}
                </p>
              </section>
            </div>

            <div className="shopping-success-totals">
              <div><span>Subtotal</span><strong>{formatPrice(success.subtotal)}</strong></div>
              <div><span>Delivery fee</span><strong>{formatPrice(success.deliveryFee)}</strong></div>
              <div><span>Service charge (3%)</span><strong>{formatPrice(success.serviceCharge)}</strong></div>
              <div className="shopping-success-grand-total">
                <span>Total paid</span><strong>{formatPrice(success.total)}</strong>
              </div>
            </div>
            <Link className="shopping-primary-button" to="/customer-home">
              Continue shopping
            </Link>
            <Link className="shopping-order-history-link" to="/orders">
              View order history
            </Link>
          </section>
        ) : (
          <>
            <p className="shopping-cart-count">
              {itemCount} {itemCount === 1 ? "item" : "items"}
            </p>
            {error && <p className="shopping-error" role="alert">{error}</p>}

            {items.length === 0 ? (
              <div className="shopping-empty">
                <h2>Your cart is empty</h2>
                <p>Discover something special from a local business.</p>
                <Link className="shopping-primary-button" to="/customer-home">
                  Explore businesses
                </Link>
              </div>
            ) : (
              <div className="shopping-cart-layout">
                <div className="shopping-cart-items">
                  {items.map((item) => (
                    <article className="shopping-cart-item" key={item.id}>
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          onError={(event) => {
                            event.currentTarget.onerror = null;
                            event.currentTarget.src =
                              "https://images.unsplash.com/photo-1546549032-9571cd6b27df?auto=format&fit=crop&w=500&q=80";
                          }}
                        />
                      ) : (
                        <div className="shopping-cart-placeholder" aria-hidden="true">
                          LOCORA
                        </div>
                      )}
                      <div className="shopping-cart-item-details">
                        <p className="shopping-eyebrow">{item.category || "Local product"}</p>
                        <h2>{item.name}</h2>
                        <strong>{formatPrice(item.price)}</strong>
                        <div className="shopping-quantity">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.name} quantity`}
                            disabled={isSubmitting}
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          >
                            −
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.name} quantity`}
                            disabled={isSubmitting}
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          >
                            +
                          </button>
                        </div>
                        <button
                          className="shopping-remove-button"
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => removeFromCart(item.id)}
                        >
                          Remove
                        </button>
                      </div>
                      <strong className="shopping-item-total">
                        {formatPrice(Number(item.price) * item.quantity)}
                      </strong>
                    </article>
                  ))}
                </div>

                <aside className="shopping-summary-card">
                  <h2>Order summary</h2>
                  <section className="shopping-default-address">
                    <h3>Delivering to</h3>
                    {isProfileLoading ? (
                      <p>Loading your saved address...</p>
                    ) : savedAddress ? (
                      <>
                        <strong>{deliveryDetails.name}</strong>
                        <p>{savedAddress}</p>
                        <p>{deliveryDetails.phone}</p>
                      </>
                    ) : (
                      <p>
                        Add your delivery details in{" "}
                        <Link to="/customer-profile">My Profile</Link>.
                      </p>
                    )}
                  </section>
                  <div className="shopping-summary-line">
                    <span>Subtotal</span>
                    <strong>
                      {isFeeLoading || feeError
                        ? "—"
                        : formatPrice(quotedSubtotal)}
                    </strong>
                  </div>
                  <div className="shopping-summary-line">
                    <span>Delivery fee</span>
                    <strong>
                      {isFeeLoading
                        ? "Calculating..."
                        : feeError
                          ? "Unavailable"
                          : formatPrice(deliveryFee)}
                    </strong>
                  </div>
                  <p className="shopping-delivery-explainer">
                    ₹15 per km for each vendor, plus a 3% service charge.
                  </p>
                  <div className="shopping-summary-line">
                    <span>Service charge (3%)</span>
                    <strong>
                      {isFeeLoading || feeError
                        ? "—"
                        : formatPrice(serviceCharge)}
                    </strong>
                  </div>
                  {feeError && (
                    <p className="shopping-error" role="alert">
                      {feeError.message}{" "}
                      {feeError.type === "setup" ? (
                        "Run supabase/customer_profile_checkout.sql in the Supabase SQL Editor, then refresh this page."
                      ) : (
                        <>
                          Update your saved location in{" "}
                          <Link to="/customer-profile">My Profile</Link>.
                        </>
                      )}
                    </p>
                  )}
                  <div className="shopping-summary-line shopping-grand-total">
                    <span>Total</span>
                    <strong>
                      {isFeeLoading || feeError
                        ? "—"
                        : formatPrice(quotedTotal)}
                    </strong>
                  </div>

                  {isCheckingOut ? (
                    <form className="shopping-checkout-form" onSubmit={handleCheckout}>
                      <h3>Confirm your delivery address</h3>
                      <p className="shopping-checkout-hint">
                        Review or edit these saved details before placing your order.
                      </p>
                      <p className="shopping-checkout-hint">
                        Distance pricing uses your saved current location. If your
                        drop-off point has changed, update it in{" "}
                        <Link to="/customer-profile">My Profile</Link>.
                      </p>
                      <label>
                        Full name
                        <input
                          autoComplete="name"
                          name="name"
                          onChange={updateDeliveryField}
                          required
                          value={deliveryDetails.name}
                        />
                      </label>
                      <label>
                        Phone
                        <input
                          autoComplete="tel"
                          name="phone"
                          onChange={updateDeliveryField}
                          required
                          type="tel"
                          value={deliveryDetails.phone}
                        />
                      </label>
                      <label>
                        Address
                        <textarea
                          autoComplete="street-address"
                          name="address"
                          onChange={updateDeliveryField}
                          required
                          value={deliveryDetails.address}
                        />
                      </label>
                      <label>
                        City
                        <input
                          autoComplete="address-level2"
                          name="city"
                          onChange={updateDeliveryField}
                          required
                          value={deliveryDetails.city}
                        />
                      </label>
                      <label>
                        State
                        <input
                          autoComplete="address-level1"
                          name="state"
                          onChange={updateDeliveryField}
                          required
                          value={deliveryDetails.state}
                        />
                      </label>
                      <label>
                        Postal code
                        <input
                          autoComplete="postal-code"
                          name="postalCode"
                          onChange={updateDeliveryField}
                          required
                          value={deliveryDetails.postalCode}
                        />
                      </label>
                      <button
                        className="shopping-primary-button"
                        type="submit"
                        disabled={
                          isSubmitting ||
                          isFeeLoading ||
                          Boolean(feeError) ||
                          isProfileLoading ||
                          !hasCustomerProfile ||
                          !user
                        }
                      >
                        {isSubmitting
                          ? "Placing order..."
                          : "Confirm address & place order"}
                      </button>
                      <button
                        className="shopping-secondary-button"
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setIsCheckingOut(false)}
                      >
                        Back to cart
                      </button>
                    </form>
                  ) : (
                    <button
                      className="shopping-primary-button"
                      type="button"
                      disabled={
                        isFeeLoading ||
                        Boolean(feeError) ||
                        isProfileLoading ||
                        !hasCustomerProfile
                      }
                      onClick={() => setIsCheckingOut(true)}
                    >
                      Proceed to Checkout
                    </button>
                  )}
                </aside>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
