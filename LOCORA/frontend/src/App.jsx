import { useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import "./App.css";
import Products from "./Products";
import AdminDashboard from "./pages/AdminDashboard";
import ProtectedRoute from "./components/ProtectedRoute";
import CustomerHome from "./pages/CustomerHome";
import CustomerRegister from "./pages/CustomerRegister";
import Login from "./pages/Login";
import PhasePlaceholder from "./pages/PhasePlaceholder";
import VendorRegister from "./pages/VendorRegister";
const categories = [
  ["Clothing & Textiles", "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=700&q=85"],
  ["Utensils & Kitchenware", "https://images.unsplash.com/photo-1603204077779-bed963ea7d0e?auto=format&fit=crop&w=700&q=85"],
  ["Handmade Crafts & Art", "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=700&q=85"],
  ["Local Food & Dairy", "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=85"],
  ["Jewellery & Accessories", "https://images.unsplash.com/photo-1617038220319-276d3cfab638?auto=format&fit=crop&w=700&q=85"],
  ["Home & Living", "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=700&q=85"],
  ["Local Shops & Markets", "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=700&q=85"],
  ["Regional Specialities", "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=700&q=85"],
];

const regions = [
  {
    name: "North India",
    desc: "From Kashmiri shawls to Punjabi pickles",
    image: "https://images.unsplash.com/photo-1590736969955-71cc94901144?auto=format&fit=crop&w=1200&q=85",
  },
  {
    name: "South India",
    desc: "From Kanjeevaram silk to filter coffee",
    image: "https://images.unsplash.com/photo-1606293926075-69a00dbbadf8?auto=format&fit=crop&w=1200&q=85",
  },
  {
    name: "West India",
    desc: "From Bandhani to Gujarati snacks",
    image: "https://images.unsplash.com/photo-1605648916361-9bc12ad6a569?auto=format&fit=crop&w=900&q=85",
  },
  {
    name: "East India",
    desc: "From handloom to Mithila art",
    image: "https://images.unsplash.com/photo-1577083552431-6e5fd01aa342?auto=format&fit=crop&w=900&q=85",
  },
  {
    name: "Northeast India",
    desc: "From tribal crafts to organic tea",
    image: "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=900&q=85",
  },
];

const products = [
  ["Handcrafted keepsake", "₹1,799", "https://images.unsplash.com/photo-1611652022419-a9419f74343d?auto=format&fit=crop&w=500&q=85"],
  ["Embroidered textile", "₹1,499", "https://images.unsplash.com/photo-1606760227091-3dd870d97f1d?auto=format&fit=crop&w=500&q=85"],
  ["Silver earrings", "₹2,199", "https://images.unsplash.com/photo-1617038220319-276d3cfab638?auto=format&fit=crop&w=500&q=85"],
];

function ArrowLink({ children, href = "#trending" }) {
  return (
    <a className="arrow-link" href={href}>
      {children} <span>→</span>
    </a>
  );
}

function LandingPage() {
  const [search, setSearch] = useState("");
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  function submitSearch(event) {
    event.preventDefault();

    setNotice(
      search.trim()
        ? `We'll help you discover "${search.trim()}" soon.`
        : "What local treasure are you looking for?"
    );
  }

  function subscribe(event) {
    event.preventDefault();
    setNotice("Thank you for joining the LOCORA community!");
    setEmail("");
  }

  return (
    <div className="locora">

      {/* NAVIGATION */}
      <header className="topbar">

        <a className="brand" href="#home">
          <span className="brand-mark">✿</span> LOCORA
        </a>

        <button
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation"
        >
          ☰
        </button>

       
<nav className={menuOpen ? "nav nav-open" : "nav"}>
  <a href="#categories" onClick={() => setMenuOpen(false)}>Explore</a>
  <a href="#products" onClick={() => setMenuOpen(false)}>Shop</a>
  <a href="#regions" onClick={() => setMenuOpen(false)}>Markets</a>
  <a href="#artisans" onClick={() => setMenuOpen(false)}>Stories</a>
  <a href="#footer" onClick={() => setMenuOpen(false)}>About</a>
</nav>


        <div className="top-actions">

          <form className="top-search" onSubmit={submitSearch}>
            <span>⌕</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Locora..."
              aria-label="Search Locora"
            />
          </form>

          <button className="header-icon" aria-label="Wishlist">♡</button>
          <button className="header-icon" aria-label="Shopping bag">♧</button>
          <button className="avatar" aria-label="Profile">P</button>

        </div>
      </header>

      <main id="home">

        {/* HERO SECTION */}
        <section className="hero">

          <div className="hero-copy">

            <p className="eyebrow">
              A little closer to India's soul
            </p>

            <h1>
              India lives in<br />
              the <em>little things.</em>
            </h1>

            <p className="hero-description">
              Discover local treasures, support Indian artisans
              and bring home a piece of our culture.
            </p>

            <form className="hero-search" onSubmit={submitSearch}>

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="What are you looking for?"
                aria-label="What are you looking for?"
              />

              <span className="location-label">
                ⌖ &nbsp;Your Location⌄
              </span>

              <button type="submit" aria-label="Search">
                →
              </button>

            </form>

          </div>

          <div className="hero-note">
            Explore<br />
            Our Markets
            <span>⟶</span>
          </div>

        </section>

        {/* CATEGORIES */}
        <section className="section" id="categories">

          <div className="section-heading">
            <h2>Explore Categories</h2>
            <ArrowLink href="#trending">View all</ArrowLink>
          </div>

          <div className="category-grid">

            {categories.map(([name, image]) => (
              <a className="category-card" href="#trending" key={name}>
                <img src={image} alt={name} />
                <span>{name}</span>
              </a>
            ))}

          </div>
        </section>

        {/* REGIONAL DISCOVERY */}
        <section className="section regions-section" id="regions">

          <div className="region-grid">

            {regions.map((region, index) => (

              <a
                className={`region-card ${index < 2 ? "region-wide" : ""}`}
                href="#trending"
                key={region.name}
              >

                <img src={region.image} alt={region.name} />

                <div className="region-overlay">

                  <h3>
                    Discover<br />
                    {region.name} <span>→</span>
                  </h3>

                  <p>{region.desc}</p>

                  <ArrowLink>
                    Explore {region.name}
                  </ArrowLink>

                </div>

              </a>

            ))}

          </div>

          {/* ARTISANS AND FOOD */}
          <div className="feature-grid">

            <article className="feature-card" id="artisans">

              <img
                src="https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=1200&q=85"
                alt="Artisan shaping pottery"
              />

              <div>
                <h3>Made by Local Hands</h3>
                <p>Support artisans. Keep traditions alive.</p>
                <ArrowLink>Explore Crafts</ArrowLink>
              </div>

            </article>

            <article className="feature-card" id="food">

              <img
                src="https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1200&q=85"
                alt="Traditional Indian food"
              />

              <div>
                <h3>From Local Kitchens</h3>
                <p>Taste the flavours of India.</p>
                <ArrowLink>Explore Food</ArrowLink>
              </div>

            </article>

          </div>

          {/* NEIGHBOURHOOD AND TRENDING */}
          <div className="bottom-discover">

            <article className="neighbourhood" id="neighbourhood">

              <img
                src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1000&q=85"
                alt="Local shop"
              />

              <div>
                <h3>Your Neighbourhood</h3>
                <p>Find local shops & businesses near you.</p>
                
                <ArrowLink href="#footer">Explore Nearby</ArrowLink>
              </div>

            </article>

            <section className="trending" id="trending">

              <div className="trending-heading">

                <div>
                  <h3>Trending Discoveries</h3>
                  <p>Handpicked products from across India.</p>
                </div>

                <ArrowLink href="#categories">
                  Shop Trending
                </ArrowLink>

              </div>

              <div className="product-grid">

                {products.map(([name, price, image]) => (

                  <article className="product-card" key={name}>

                    <img src={image} alt={name} />

                    <strong>{name}</strong>
                    <span>{price}</span>

                  </article>

                ))}

              </div>

            </section>

          </div>

        </section>

      </main>

      {/* FOOTER */}
      <section id="products">
  <Products />
</section>

<footer className="footer" id="footer">

        <div className="footer-content">

          <div>
            <h2>A marketplace<br />rooted in India.</h2>
            <p>India lives in the little things.</p>
          </div>

          <div className="newsletter-block">

            <p>Be a part of LOCORA's growing community.</p>

            <form className="newsletter" onSubmit={subscribe}>

              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                aria-label="Email address"
              />

              <button type="submit" aria-label="Subscribe">
                →
              </button>

            </form>

          </div>

          <div className="social-links">
            <a href="#footer">◎</a>
            <a href="#footer">▶</a>
            <a href="#footer">𝕏</a>
            <a href="#footer">℘</a>
          </div>

        </div>

        <div className="footer-bottom">
          <span>© 2026 LOCORA. Made with love in India.</span>
          <span>About us | Our Culture | Sell on LOCORA | Help</span>
        </div>

      </footer>

      {notice && (
        <button className="toast" onClick={() => setNotice("")}>
          {notice} ×
        </button>
      )}

    </div>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/customer-register" element={<CustomerRegister />} />
      <Route path="/vendor-register" element={<VendorRegister />} />
      <Route
        path="/customer-home"
        element={
          <ProtectedRoute allowedRole="CUSTOMER">
            <CustomerHome />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-dashboard"
        element={
          <ProtectedRoute allowedRole="ADMIN">
            <AdminDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/vendor-dashboard"
        element={
          <ProtectedRoute allowedRole="VENDOR">
            <PhasePlaceholder title="Vendor dashboard" />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;