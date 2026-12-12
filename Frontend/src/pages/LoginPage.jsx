import React, { useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogIn, Mail, Lock, Briefcase } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Eye, EyeOff } from 'lucide-react';
import { loginUser, loginWithGoogle } from "../api/auth";

import {

signInWithPopup

}

from "firebase/auth";

import {

auth,

googleProvider

}

from "../firebase";
import { saveSession } from "../lib/session";


const LoginPage = () => {
  const { state } = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Email is invalid';
    }
    if (!formData.password) newErrors.password = 'Password is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async () => {
    try {
      const session = await loginUser({ email: formData.email, password: formData.password });
      saveSession(session);
    } catch {
      alert("Invalid credentials");
    }
  };

  const handleGoogleLogin = async () => {
    try {
      const { user } = await signInWithPopup(auth, googleProvider);
      const session = await loginWithGoogle(await user.getIdToken());
      saveSession(session, user);
    } catch (error) {
      alert(error.response?.data?.detail || "Google sign-in failed.");
    }
  };

  return (
    <>
      <Helmet>
        <title>Login - LinkList</title>
      </Helmet>

      <div className="flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-blue-50 p-4 py-12">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          
          <Link to="/" className="flex items-center justify-center space-x-2 mb-8">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-600 to-blue-800 rounded-xl flex items-center justify-center">
              <Briefcase className="w-7 h-7 text-white" />
            </div>
            <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-blue-800 bg-clip-text text-transparent">
              LinkList
            </span>
          </Link>

          <div className="bg-white rounded-2xl shadow-2xl p-8">
            <div className="text-center mb-8">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Welcome Back</h1>
              
              <p className="mt-3 text-sm text-gray-600">Sign in with email or Google</p>
            </div>

            <form onSubmit={event => { event.preventDefault(); if (validateForm()) handleLogin(); }} className="space-y-5">
              <div className="space-y-4">
                    {/* Email Field */}
                    <div className="space-y-2">
                      <Label htmlFor="email">Email Address <span className="text-red-500">*</span></Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <Input
                          id="email"
                          type="email"
                          placeholder="your@email.com"
                          value={formData.email}
                          onChange={(e) => handleChange('email', e.target.value)}
                          className={`pl-10 ${errors.email ? 'border-red-500' : ''}`}
                        />
                      </div>
                      {errors.email && <p className="text-xs text-red-500">{errors.email}</p>}
                    </div>

                    {/* Password Field */}
<div className="space-y-2">
  <Label htmlFor="password">
    Password <span className="text-red-500">*</span>
  </Label>
  <div className="relative">
    <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
    
    <Input
      id="password"
      // Toggle type between 'password' and 'text'
      type={showPassword ? "text" : "password"}
      placeholder="Enter your password"
      value={formData.password}
      onChange={(e) => handleChange('password', e.target.value)}
      className={`pl-10 pr-10 ${errors.password ? 'border-red-500' : ''}`}
    />

    {/* Toggle Button */}
    <button
      type="button"
      aria-label={showPassword ? "Hide password" : "Show password"}
      onClick={() => setShowPassword(!showPassword)}
      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none"
    >
      {showPassword ? (
        <EyeOff className="w-5 h-5" />
      ) : (
        <Eye className="w-5 h-5" />
      )}
    </button>
  </div>
  {errors.password && (
    <p className="text-sm text-red-500">{errors.password}</p>
  )}
</div>
              </div>
           <div className="flex justify-end">
            <a href="mailto:support@LinkList.in?subject=LinkList%20sign-in%20help" className="text-sm text-blue-600 hover:text-blue-700 transition-colors">
              Account help
          </a>
          </div>


              <Button type="submit" className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white h-11">
                <LogIn className="w-5 h-5 mr-2" />
                Login
              </Button>
              <button

onClick={handleGoogleLogin}
type="button"
className="
w-full
mt-4
bg-white
border
border-gray-300
hover:bg-gray-50
rounded-xl
py-3
font-semibold
flex
items-center
justify-center
gap-3
transition
"

>

<img

src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"

className="w-6 h-6"

alt="Google"

/>

Continue with Google

</button>
            </form>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-300"></div></div>
              <div className="relative flex justify-center text-sm"><span className="px-2 bg-white text-gray-500">or</span></div>
            </div>

            <p className="text-center text-sm text-gray-600">
              Don't have an account?{' '}
              <Link to="/signup" state={state} className="font-semibold text-blue-600 hover:text-blue-700 transition-colors">Sign up</Link>
            </p>
          </div>
        </motion.div>
      </div>
    </>
  );
};

export default LoginPage;
