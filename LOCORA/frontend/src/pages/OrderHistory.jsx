import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import { useAuth } from "../auth/useAuth";
import { supabase } from "../lib/supabaseClient";
import "./OrderHistory.css";

function formatPrice(value) {
  return `₹${Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export default function OrderHistory() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadOrderHistory() {
      if (!user?.id) {
        setOrders([]);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError("");

      try {
        const { data: orderRows, error: ordersError } = await supabase
          .from("orders")
          .select(
            "id, status, total_amount, delivery_fee, service_charge, created_at, shipping_name, shipping_phone, shipping_address, shipping_city, shipping_state, shipping_postal_code"
          )
          .eq("customer_id", user.id)
          .order("created_at", { ascending: false });

        if (ordersError) {
          throw ordersError;
        }

        const savedOrders = orderRows || [];
        if (savedOrders.length === 0) {
          if (isMounted) {
            setOrders([]);
          }
          return;
        }

        const orderIds = savedOrders.map((order) => order.id);
        const { data: itemRows, error: itemsError } = await supabase
          .from("order_items")
          .select("id, order_id, product_name, quantity, unit_price")
          .in("order_id", orderIds)
          .order("created_at", { ascending: true });

        if (itemsError) {
          throw itemsError;
        }

        const itemsByOrder = new Map(
          savedOrders.map((order) => [order.id, []])
        );
        (itemRows || []).forEach((item) => {
          itemsByOrder.get(item.order_id)?.push(item);
        });

        if (isMounted) {
          setOrders(
            savedOrders.map((order) => ({
              ...order,
              items: itemsByOrder.get(order.id) || [],
            }))
          );
        }
      } catch (historyError) {
        console.error("Unable to load order history:", historyError);
        if (isMounted) {
          setError(
            historyError instanceof Error
              ? historyError.message
              : "Unable to load your order history."
          );
          setOrders([]);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadOrderHistory();
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  return (
    <main className="order-history-page">
      <Navbar />
      <section className="order-history-content">
        <Link className="order-history-back" to="/customer-home">
          ← Back to shopping
        </Link>
        <header className="order-history-heading">
          <p>YOUR ACCOUNT</p>
          <h1>Order History</h1>
          <span>Your orders stay here, even after you refresh or sign in again.</span>
        </header>

        {error && <p className="order-history-error" role="alert">{error}</p>}

        {isLoading ? (
          <p className="order-history-empty" role="status">Loading your orders...</p>
        ) : orders.length === 0 ? (
          <section className="order-history-empty">
            <h2>No orders yet</h2>
            <p>Your completed checkouts will appear here.</p>
            <Link to="/customer-home">Browse local products</Link>
          </section>
        ) : (
          <div className="order-history-list">
            {orders.map((order) => {
              const subtotal = order.items.reduce(
                (sum, item) => sum + Number(item.unit_price) * item.quantity,
                0
              );
              const deliveryFee = Number(order.delivery_fee || 0);
              const serviceCharge = Number(order.service_charge || 0);

              return (
                <article className="order-history-card" key={order.id}>
                  <header className="order-history-card-heading">
                    <div>
                      <p>ORDER PLACED</p>
                      <time dateTime={order.created_at}>
                        {formatDate(order.created_at)}
                      </time>
                    </div>
                    <div className="order-history-status">
                      <span>Status</span>
                      <strong>{order.status}</strong>
                    </div>
                  </header>

                  <p className="order-history-reference">
                    Order reference: <strong>{order.id}</strong>
                  </p>

                  <div className="order-history-items">
                    {order.items.map((item) => (
                      <div className="order-history-item" key={item.id}>
                        <span>
                          {item.product_name} <b>× {item.quantity}</b>
                        </span>
                        <strong>
                          {formatPrice(Number(item.unit_price) * item.quantity)}
                        </strong>
                      </div>
                    ))}
                    {order.items.length === 0 && (
                      <p>Item details are unavailable for this order.</p>
                    )}
                  </div>

                  <footer className="order-history-card-footer">
                    <div className="order-history-delivery">
                      <span>Delivering to</span>
                      <p>
                        {[
                          order.shipping_name,
                          order.shipping_address,
                          order.shipping_city,
                          order.shipping_state,
                          order.shipping_postal_code,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    </div>
                    <div className="order-history-totals">
                      <p><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></p>
                      <p>
                        <span>Delivery</span>
                        <strong>{formatPrice(deliveryFee)}</strong>
                      </p>
                      <p>
                        <span>Service charge (3%)</span>
                        <strong>{formatPrice(serviceCharge)}</strong>
                      </p>
                      <p className="order-history-grand-total">
                        <span>Total</span>
                        <strong>{formatPrice(order.total_amount)}</strong>
                      </p>
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
