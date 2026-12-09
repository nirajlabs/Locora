import { useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../cart/useCart";
import { useAuth } from "../auth/useAuth";
import { supabase } from "../lib/supabaseClient";
import "./Shopping.css";

function formatPrice(price) {
  return `₹${Number(price).toLocaleString("en-IN")}`;
}

export default function Cart() {
  const { user } = useAuth();
  const {
    items,
    itemCount,
    total,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleCheckout(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    try {
      const { data, error: checkoutError } = await supabase.rpc("place_order", {
        p_items: items.map((item) => ({
          product_id: item.id,
          quantity: item.quantity,
        })),
        p_shipping_name: formData.get("name").trim(),
        p_shipping_phone: formData.get("phone").trim(),
        p_shipping_address: formData.get("address").trim(),
        p_shipping_city: formData.get("city").trim(),
        p_shipping_state: formData.get("state").trim(),
        p_shipping_postal_code: formData.get("postalCode").trim(),
      });

      if (checkoutError) {
        throw checkoutError;
      }

      clearCart();
      setIsCheckingOut(false);
      setSuccess(`Your order has been placed. Order reference: ${data}`);
    } catch (checkoutError) {
      setError(
        checkoutError instanceof Error
          ? checkoutError.message
          : "Unable to place your order. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="shopping-page">
      <header className="shopping-header">
        <Link className="shopping-brand" to="/customer-home">LOCORA</Link>
        <Link className="shopping-cart-link" to="/customer-home">Continue shopping</Link>
      </header>

      <section className="shopping-content">
        <p className="shopping-eyebrow">Your selection</p>
        <h1 className="shopping-page-title">Shopping Cart</h1>
        <p className="shopping-cart-count">{itemCount} {itemCount === 1 ? "item" : "items"}</p>

        {success && <p className="shopping-success" role="status">{success}</p>}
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
                    <img src={item.image_url} alt={item.name} />
                  ) : (
                    <div className="shopping-cart-placeholder" aria-hidden="true">LOCORA</div>
                  )}
                  <div className="shopping-cart-item-details">
                    <p className="shopping-eyebrow">{item.category}</p>
                    <h2>{item.name}</h2>
                    <strong>{formatPrice(item.price)}</strong>
                    <div className="shopping-quantity">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.name} quantity`}
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                      >
                        −
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${item.name} quantity`}
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                    <button
                      className="shopping-remove-button"
                      type="button"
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
              <div className="shopping-summary-line">
                <span>Subtotal</span>
                <strong>{formatPrice(total)}</strong>
              </div>
              <div className="shopping-summary-line">
                <span>Delivery</span>
                <span>Calculated by vendor</span>
              </div>
              <div className="shopping-summary-line shopping-grand-total">
                <span>Total</span>
                <strong>{formatPrice(total)}</strong>
              </div>

              {isCheckingOut ? (
                <form className="shopping-checkout-form" onSubmit={handleCheckout}>
                  <h3>Delivery details</h3>
                  <label>
                    Full name
                    <input name="name" autoComplete="name" required />
                  </label>
                  <label>
                    Phone
                    <input name="phone" type="tel" autoComplete="tel" required />
                  </label>
                  <label>
                    Address
                    <textarea name="address" autoComplete="street-address" required />
                  </label>
                  <label>
                    City
                    <input name="city" autoComplete="address-level2" required />
                  </label>
                  <label>
                    State
                    <input name="state" autoComplete="address-level1" required />
                  </label>
                  <label>
                    Postal code
                    <input name="postalCode" autoComplete="postal-code" required />
                  </label>
                  <button
                    className="shopping-primary-button"
                    type="submit"
                    disabled={isSubmitting || !user}
                  >
                    {isSubmitting ? "Placing order..." : "Place order"}
                  </button>
                  <button
                    className="shopping-secondary-button"
                    type="button"
                    onClick={() => setIsCheckingOut(false)}
                  >
                    Back to cart
                  </button>
                </form>
              ) : (
                <button
                  className="shopping-primary-button"
                  type="button"
                  onClick={() => setIsCheckingOut(true)}
                >
                  Checkout
                </button>
              )}
            </aside>
          </div>
        )}
      </section>
    </main>
  );
}
