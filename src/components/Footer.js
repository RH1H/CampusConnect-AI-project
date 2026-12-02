
function Footer() {
  return (
    <footer className="bg-slate-950 text-white py-6">
      <div className="max-w-7xl mx-auto px-6 text-center">
        <p className="text-sm text-slate-400">
          © {new Date().getFullYear()} CampusConnect AI. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

export default Footer;
