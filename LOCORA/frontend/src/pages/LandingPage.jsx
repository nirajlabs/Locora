import { Link } from "react-router-dom";
import "./LandingPage.css";

export default function LandingPage() {
  return (
    <main className="entry-page">
      <header className="entry-header">
        <Link className="entry-brand" to="/" aria-label="LOCORA home">
          <span className="entry-brand-mark" aria-hidden="true">✿</span>
          LOCORA
        </Link>
        <p className="entry-header-note">Local life, a little closer.</p>
        <Link className="entry-sign-in" to="/login">Sign in <span aria-hidden="true">↗</span></Link>
      </header>

      <section className="entry-content">
        <div className="entry-intro">
          <p className="entry-eyebrow">A marketplace for your neighbourhood</p>
          <h1>Good things grow <em>locally.</em></h1>
          <p className="entry-description">
            Find independent businesses nearby or bring your own local
            business to the community.
          </p>
        </div>

        <div className="entry-choice-grid">
          <article className="entry-choice entry-choice-customer">
            <div className="entry-choice-content">
              <span className="entry-choice-label">01 / DISCOVER</span>
              <h2>Make your neighbourhood your favourite place to shop.</h2>
              <p>
                Meet the makers, shops, and local services that make your
                community feel like home.
              </p>
              <Link className="entry-choice-link" to="/customer-register">
                Continue as Customer <span aria-hidden="true">→</span>
              </Link>
            </div>
            <span className="entry-choice-caption">Find your local favourites</span>
          </article>

          <article className="entry-choice entry-choice-vendor">
            <div className="entry-choice-content">
              <span className="entry-choice-label">02 / GROW</span>
              <h2>Your local business deserves to be discovered.</h2>
              <p>
                Join a community-first marketplace and help more neighbours
                find what you do best.
              </p>
              <Link className="entry-choice-link" to="/vendor-register">
                Continue as Vendor <span aria-hidden="true">→</span>
              </Link>
            </div>
            <span className="entry-choice-caption">Bring your business closer</span>
          </article>
        </div>

        <footer className="entry-footer">
          <span>Independent businesses. Stronger communities.</span>
          <span>Made for local life <span aria-hidden="true">✳</span></span>
        </footer>
      </section>
    </main>
  );
}
