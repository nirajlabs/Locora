
import React, { useState } from "react";
import "./Products.css";

const products = [
  {
    id: 1,
    name: "Traditional Silk Saree",
    category: "Clothing",
    price: 2499,
    image: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600",
    description: "Beautiful traditional silk saree inspired by Indian craftsmanship."
  },
  {
    id: 2,
    name: "Handcrafted Jewellery",
    category: "Jewellery",
    price: 1299,
    image: "https://images.unsplash.com/photo-1611652022419-a9419f74343d?w=600",
    description: "Elegant handcrafted jewellery for special occasions."
  },
  {
    id: 3,
    name: "Indian Handmade Pottery",
    category: "Home Decor",
    price: 899,
    image: "https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?w=600",
    description: "Beautiful handmade pottery created with traditional techniques."
  },
  {
    id: 4,
    name: "Designer Ethnic Wear",
    category: "Clothing",
    price: 1899,
    image: "https://images.unsplash.com/photo-1583391733956-6c78276477e8?w=600",
    description: "Elegant ethnic wear combining tradition and modern style."
  },
  {
    id: 5,
    name: "Elegant Gold Earrings",
    category: "Jewellery",
    price: 799,
    image: "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=600",
    description: "Stylish earrings to complete your traditional look."
  },
  {
    id: 6,
    name: "Handwoven Home Decor",
    category: "Home Decor",
    price: 1499,
    image: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=600",
    description: "Bring warmth and character to your home with handcrafted decor."
  }
];

function CheckoutForm({ cart, onBack, onPlaceOrder }) {
  const [address, setAddress] = useState({
    name: "",
    phone: "",
    street: "",
    city: "",
    state: "",
    pincode: ""
  });

  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const handleChange = (e) => {
    setAddress({
      ...address,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onPlaceOrder(address);
  };

  return (
    <div className="checkout-page">

      <form className="checkout-form" onSubmit={handleSubmit}>
        <h2>Shipping Information</h2>
        <p>Where should we deliver your LOCORA order?</p>

        <input
          name="name"
          placeholder="Full Name"
          value={address.name}
          onChange={handleChange}
          required
        />

        <input
          name="phone"
          placeholder="10-digit Mobile Number"
          type="tel"
          pattern="[0-9]{10}"
          value={address.phone}
          onChange={handleChange}
          required
        />

        <textarea
          name="street"
          placeholder="House number, Street and Address"
          value={address.street}
          onChange={handleChange}
          required
        />

        <input
          name="city"
          placeholder="City"
          value={address.city}
          onChange={handleChange}
          required
        />

        <input
          name="state"
          placeholder="State"
          value={address.state}
          onChange={handleChange}
          required
        />

        <input
          name="pincode"
          placeholder="6-digit PIN Code"
          pattern="[0-9]{6}"
          value={address.pincode}
          onChange={handleChange}
          required
        />

        <button type="submit" className="checkout-btn">
          Place Order →
        </button>

        <button
          type="button"
          className="continue-shopping"
          onClick={onBack}
        >
          ← Back to Cart
        </button>
      </form>

      <div className="checkout-order-summary">
        <h2>Your Order</h2>

        {cart.map(item => (
          <div className="checkout-product" key={item.id}>
            <span>{item.name} × {item.quantity}</span>
            <strong>
              ₹{(item.price * item.quantity).toLocaleString("en-IN")}
            </strong>
          </div>
        ))}

        <div className="summary-line grand-total">
          <span>Total</span>
          <strong>₹{subtotal.toLocaleString("en-IN")}</strong>
        </div>
      </div>

    </div>
  );
}

export default function Products() {
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showCart, setShowCart] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [cart, setCart] = useState([]);
  const [wishlist, setWishlist] = useState([]);

  const addToCart = (product) => {
    setCart((previous) => {
      const existing = previous.find(item => item.id === product.id);

      if (existing) {
        return previous.map(item =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...previous, { ...product, quantity: 1 }];
    });

    alert("Product added to your cart!");
  };

  const updateQuantity = (id, change) => {
    setCart(previous =>
      previous
        .map(item =>
          item.id === id
            ? { ...item, quantity: item.quantity + change }
            : item
        )
        .filter(item => item.quantity > 0)
    );
  };

  const removeFromCart = (id) => {
    setCart(previous => previous.filter(item => item.id !== id));
  };

  const toggleWishlist = (product) => {
    setWishlist(previous =>
      previous.some(item => item.id === product.id)
        ? previous.filter(item => item.id !== product.id)
        : [...previous, product]
    );
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const filteredProducts = products.filter(product => {
    const matchesCategory =
      category === "All" || product.category === category;

    const matchesSearch = product.name
      .toLowerCase()
      .includes(search.toLowerCase());

    return matchesCategory && matchesSearch;
  });

  return (
    <div className="products-page">

      <div className="products-heading">
        <span>DISCOVER LOCORA</span>
        <h1>
          {showCheckout ? (
  <CheckoutForm
    cart={cart}
    onBack={() => setShowCheckout(false)}
    onPlaceOrder={(address) => {
      console.log("Customer address:", address);
      console.log("Order:", cart);
      setCart([]);
      setShowCheckout(false);
      setShowCart(false);
      alert("Your order has been placed successfully!");
    }}
  />
) : showCart
            ? "Your Shopping Cart"
            : selectedProduct
            ? "Product Details"
            : "Explore Our Collection"}
        </h1>
        <p>Discover beautiful products from India's finest creators.</p>
      </div>

      <div className="shopping-summary">
        <span>♡ Wishlist: {wishlist.length}</span>

        <button onClick={() => {
          setShowCart(true);
          setSelectedProduct(null);
        }}>
          ♧ My Cart: {cartCount}
        </button>
      </div>

      {showCart ? (

        <div className="cart-page">

          {cart.length === 0 ? (
            <div className="empty-cart">
              <div className="empty-cart-icon">♧</div>
              <h2>Your cart is empty</h2>
              <p>Discover something beautiful at LOCORA.</p>
              <button onClick={() => setShowCart(false)}>
                Continue Shopping
              </button>
            </div>
          ) : (
            <>
              <div className="cart-items">

                {cart.map(item => (
                  <div className="cart-item" key={item.id}>

                    <img src={item.image} alt={item.name} />

                    <div className="cart-item-info">
                      <span>{item.category}</span>
                      <h3>{item.name}</h3>
                      <strong>
                        ₹{item.price.toLocaleString("en-IN")}
                      </strong>

                      <div className="quantity-controls">
                        <button onClick={() => updateQuantity(item.id, -1)}>
                          −
                        </button>

                        <span>{item.quantity}</span>

                        <button onClick={() => updateQuantity(item.id, 1)}>
                          +
                        </button>
                      </div>

                      <button
                        className="remove-item"
                        onClick={() => removeFromCart(item.id)}
                      >
                        Remove
                      </button>
                    </div>

                    <strong className="item-total">
                      ₹{(item.price * item.quantity).toLocaleString("en-IN")}
                    </strong>

                  </div>
                ))}

              </div>

              <div className="cart-summary">
                <h2>Order Summary</h2>

                <div className="summary-line">
                  <span>Subtotal</span>
                  <strong>₹{subtotal.toLocaleString("en-IN")}</strong>
                </div>

                <div className="summary-line">
                  <span>Shipping</span>
                  <span>Calculated at checkout</span>
                </div>

                <div className="summary-line grand-total">
                  <span>Total</span>
                  <strong>₹{subtotal.toLocaleString("en-IN")}</strong>
                </div>

                <button
                  className="checkout-btn"
                  onClick={() => alert("Button is working!")}
                >
                  Proceed to Checkout →
                </button>

                <button
                  className="continue-shopping"
                  onClick={() => setShowCart(false)}
                >
                  ← Continue Shopping
                </button>
              </div>
            </>
          )}

        </div>

      ) : selectedProduct ? (

        <div className="product-details">

          <img src={selectedProduct.image} alt={selectedProduct.name} />

          <div className="product-details-info">
            <span>{selectedProduct.category}</span>
            <h2>{selectedProduct.name}</h2>
            <h3>₹{selectedProduct.price.toLocaleString("en-IN")}</h3>
            <p>{selectedProduct.description}</p>

            <button
              className="add-cart-btn"
              onClick={() => addToCart(selectedProduct)}
            >
              Add to Cart
            </button>

            <button
              className="wishlist-btn"
              onClick={() => toggleWishlist(selectedProduct)}
            >
              {wishlist.some(item => item.id === selectedProduct.id)
                ? "♥ Remove from Wishlist"
                : "♡ Add to Wishlist"}
            </button>

            <button
              className="back-products-btn"
              onClick={() => setSelectedProduct(null)}
            >
              ← Back to Products
            </button>
          </div>
        </div>

      ) : (

        <>
          <div className="products-controls">
            <input
              type="text"
              placeholder="Search products..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />

            <div className="category-buttons">
              {["All", "Clothing", "Jewellery", "Home Decor"].map(item => (
                <button
                  key={item}
                  className={category === item ? "active" : ""}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="products-grid">
            {filteredProducts.map(product => (
              <div
                className="product-card"
                key={product.id}
                onClick={() => setSelectedProduct(product)}
                role="button"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === "Enter") setSelectedProduct(product);
                }}
              >
                <div className="product-image-wrapper">
                  <img src={product.image} alt={product.name} />

                  <button
                    className="card-wishlist"
                    onClick={e => {
                      e.stopPropagation();
                      toggleWishlist(product);
                    }}
                  >
                    {wishlist.some(item => item.id === product.id) ? "♥" : "♡"}
                  </button>
                </div>

                <div className="product-info">
                  <span>{product.category}</span>
                  <h3>{product.name}</h3>
                  <strong>₹{product.price.toLocaleString("en-IN")}</strong>
                  <p className="view-product">View Product →</p>
                </div>
              </div>
            ))}
          </div>

          {filteredProducts.length === 0 && (
            <p className="no-products">No products found.</p>
          )}
        </>

      )}

    </div>
  );
}
