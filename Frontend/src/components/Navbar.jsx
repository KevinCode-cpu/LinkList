import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import LinkListLogo from '@/assets/logo.png';
import ProfileMenu from "./ProfileMenu";
import NotificationBell from "./NotificationBell";
import { accountPath, useAccessToken } from "../lib/session";
import { setDistrict, useDistrict } from "../lib/locationPreference";
import { useServicePostAccess } from "../lib/servicePostAccess";
const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
 const token = useAccessToken();
 const isLoggedIn = Boolean(token);
 const { canViewServicePosts } = useServicePostAccess();
 const district = useDistrict();
 const [locationOpen, setLocationOpen] = useState(false);
  

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${isScrolled
          ? 'bg-white/80 backdrop-blur-xl shadow-md border-b'
          : 'bg-transparent'
        }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 md:h-20">
          

          {/* Logo */}
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <img
            src={LinkListLogo}
            alt="LinkList Logo"
            className="h-8 sm:h-10 md:h-14 w-auto object-contain"
          />
          <span className="text-lg sm:text-xl md:text-2xl font-bold text-blue-700">
            LinkList
          </span>
        </Link>

        {/* Location (desktop only) */}
        <div className="relative min-w-0">
          <button type="button" aria-expanded={locationOpen} onClick={() => setLocationOpen(open => !open)} className="flex max-w-full items-center gap-1 text-sm font-medium text-gray-700 hover:text-blue-600 transition">
            <span>📍</span><span className="max-w-[140px] truncate">{district || "All districts"}</span><span className="text-xs">▾</span>
          </button>
          {locationOpen && <form className="absolute top-full min-w-56 rounded-xl bg-white shadow-lg p-4 space-y-2" onSubmit={event => {
            event.preventDefault();
            setDistrict(new FormData(event.currentTarget).get("district"));
            setLocationOpen(false);
          }}>
            <label htmlFor="discovery-district" className="text-sm font-medium">Filter by district</label>
            <input id="discovery-district" name="district" className="w-full rounded-md border px-2 py-1" maxLength={100} defaultValue={district} placeholder="e.g. Ranchi" />
            <Button className="w-full" size="sm" type="submit">Apply Location</Button>
            <button type="button" className="text-sm text-blue-700" onClick={() => { setDistrict(""); setLocationOpen(false); }}>Show All Districts</button>
          </form>}
        </div>

        {/* Trust Badges (large screens only) */}
        <div className="hidden lg:flex items-center gap-2">
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border">
            ✔ Verified
          </span>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700 border">
            ✔ Secure
          </span>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border">
            ✔ Trusted
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
        {token && <NotificationBell key={token} />}

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-3">

  {!isLoggedIn ? (

<>

<Button
  variant="ghost"
  onClick={() => navigate("/login")}
  className="text-gray-700 hover:text-blue-600 font-medium"
>
  Login
</Button>

<Button
  variant="outline"
  onClick={() => navigate("/signup")}
  className="border-blue-600 text-blue-600 hover:bg-blue-50 font-medium"
>
  Sign Up
</Button>

</>

) : (

<ProfileMenu />

)}

<Button
  onClick={() => navigate('/post-job')}
  className="bg-gradient-to-r from-blue-600 to-blue-700 text-white font-semibold shadow-md hover:shadow-lg"
>
  Post Job
</Button>

        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="md:hidden p-2"
          aria-label={isMobileMenuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={isMobileMenuOpen}
        >
          {isMobileMenuOpen ? (
            <X className="w-6 h-6" />
          ) : (
            <Menu className="w-6 h-6" />
          )}
        </button>
        </div>
      </div>
    </div>

      {/* Mobile Menu */ }
  <AnimatePresence>
    {isMobileMenuOpen && (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        className="md:hidden bg-white border-t shadow-md"
      >
        <div className="px-4 py-5 space-y-3">

          {/* Login /Signup/Post */}
        {!isLoggedIn ? (

<>

<Button
  variant="ghost"
  onClick={() => navigate('/login')}
  className="w-full h-12"
>
  Login
</Button>

<Button
  variant="outline"
  onClick={() => navigate('/signup')}
  className="w-full h-12"
>
  Sign Up
</Button>

</>

) : (

<Link to={accountPath()} onClick={() => setIsMobileMenuOpen(false)}>

<Button
  className="w-full h-12"
>
  My Account
</Button>

</Link>

)}

          {canViewServicePosts && <Button asChild variant="outline" className="w-full h-12">
            <Link to="/job-submissions" onClick={() => setIsMobileMenuOpen(false)}>My Service Posts</Link>
          </Button>}

          {/* Post Job (Primary CTA) */}
          <Button
            onClick={() => { setIsMobileMenuOpen(false); navigate('/post-job'); }}
            className="w-full h-12 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold shadow-md hover:shadow-lg transition-all duration-200"
          >
            Post Job
          </Button>

        </div>
      </motion.div>
    )}
  </AnimatePresence>
    </nav >
  );
};

export default Navbar;
