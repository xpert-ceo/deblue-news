import { Link, NavLink } from "react-router-dom";
import { Search, Menu, X } from "lucide-react";
import { useState } from "react";
import { categories } from "../data";

export default function Header() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  return <header className="site-header">
    <div className="topline"><div className="container topline-inner"><span>INDEPENDENT NEWS · GLOBAL PERSPECTIVE</span><span>{new Intl.DateTimeFormat("en", { weekday:"long", year:"numeric", month:"long", day:"numeric" }).format(new Date())}</span></div></div>
    <div className="container masthead">
      <button className="icon-button mobile-menu" onClick={() => setOpen(!open)} aria-label="Toggle menu">{open ? <X/> : <Menu/>}</button>
      <Link to="/" className="wordmark">DEBLUE<span>.</span></Link>
      <div className="masthead-note">NEWS WITHOUT<br/>BORDERS</div>
      <Link className="search-link" to="/search"><Search size={18}/><span>Search</span></Link>
    </div>
    <nav className={`nav-bar ${open ? "nav-open" : ""}`}><div className="container nav-inner">
      <NavLink to="/" onClick={() => setOpen(false)}>Home</NavLink>
      {categories.map(c => <NavLink key={c} to={`/category/${encodeURIComponent(c)}`} onClick={() => setOpen(false)}>{c}</NavLink>)}
    </div></nav>
  </header>;
}
