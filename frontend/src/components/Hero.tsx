export default function Hero() {
  return (
    <section className="hero-section motion-fade-up">
      <div className="hero-content">
        <h1 className="hero-title">Build a calm, craveable weeknight plan.</h1>
        <p className="hero-subtitle">
          Explore quick wins for breakfast, vibrant lunches, and nourishing dinners that feel
          restaurant-ready but stay weeknight-friendly.
        </p>
        <div className="hero-action-row">
          <button className="hero-primary-cta">Start cooking</button>
          <button className="hero-secondary-cta">View the weekly plan</button>
        </div>
      </div>
      <div className="hero-metrics">
        <div className="hero-metric-card">
          <span className="hero-metric-value">72</span>
          <span className="hero-metric-label">recipes</span>
        </div>
        <div className="hero-metric-card">
          <span className="hero-metric-value">25</span>
          <span className="hero-metric-label">under 30 min</span>
        </div>
        <div className="hero-metric-card">
          <span className="hero-metric-value">18</span>
          <span className="hero-metric-label">high protein</span>
        </div>
      </div>
    </section>
  );
}
