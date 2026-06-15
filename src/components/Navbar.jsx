const navLinks = ["Collections", "Craftsmanship", "Technical", "Heritage"];

export default function Navbar() {
  return (
    <header className="site-nav" aria-label="Primary navigation">
      <a className="site-logo" href="#top" aria-label="HOROLOGE home">
        <span>HOROLOGE</span>
        <small>Atelier Series</small>
      </a>

      <nav className="site-links" aria-label="Showcase sections">
        {navLinks.map((link) => (
          <a href="#experience" key={link}>
            {link}
          </a>
        ))}
      </nav>

      <a className="nav-action" href="#experience">
        Explore
      </a>
    </header>
  );
}
