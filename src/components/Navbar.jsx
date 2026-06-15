const navLinks = ["Collections", "Craftsmanship", "Technical", "Heritage"];

export default function Navbar() {
  return (
    <header className="site-nav" aria-label="Primary navigation">
      <a className="site-logo" href="#top" aria-label="HOROLOGE home">
        HOROLOGE
      </a>

      <nav className="site-links" aria-label="Showcase sections">
        {navLinks.map((link) => (
          <a href="#experience" key={link}>
            {link}
          </a>
        ))}
      </nav>
    </header>
  );
}
