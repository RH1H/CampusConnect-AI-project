import { GraduationCap, Menu, X } from "lucide-react";
import { useState } from "react";

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  const links = [
    { name: "Home", href: "#home" },
    { name: "Features", href: "#features" },
    { name: "How It Works", href: "#how-it-works" },
    { name: "FAQ", href: "#faq" },
    { name: "Contact Us", href: "#contact" },
  ];

  return (
    <nav className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-100">
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
        <a href="#" className="flex items-center gap-2">
          <div className="bg-blue-600 p-2 rounded-xl">
            <GraduationCap className="text-white" size={25} />
          </div>
          <span className="text-xl font-bold text-slate-900">
            CampusConnect<span className="text-blue-600"> AI</span>
          </span>
        </a>

        <div className="hidden md:flex items-center gap-8">
          {links.map((link) => (
            <a key={link.name} href={link.href} className="text-slate-600 hover:text-blue-600 transition">
              {link.name}
            </a>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-4">
          <a href="/student/login" className="text-slate-700 font-medium">
            Login / Register
          </a>
          <a href="/teacher/register" className="bg-blue-600 text-white px-5 py-2.5 rounded-lg hover:bg-blue-700 transition">
            Teacher Login / Register
          </a>
        </div>

        <button
          className="md:hidden"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation"
        >
          {menuOpen ? <X /> : <Menu />}
        </button>
      </div>

      {menuOpen && (
        <div className="md:hidden px-6 pb-5 flex flex-col gap-4">
          {links.map((link) => (
            <a key={link.name} href={link.href} onClick={() => setMenuOpen(false)} className="text-slate-600">
              {link.name}
            </a>
          ))}
          <a href="/student/login" className="text-slate-700 font-medium">
            Login
          </a>
          <a href="/student/register" className="bg-blue-600 text-white px-5 py-2.5 rounded-lg hover:bg-blue-700 transition">
            Register
          </a>
        </div>
      )}
    </nav>
  );
}

export default Navbar;
