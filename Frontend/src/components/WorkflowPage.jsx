import React from "react";
import { Helmet } from "react-helmet";
import { Link } from "react-router-dom";
import { ArrowLeft, Briefcase } from "lucide-react";

export const selectClass = "flex h-10 w-full rounded-md border-2 border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200";

export function apiError(error, fallback) {
  const detail = error.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
}

export default function WorkflowPage({ title, description, backTo, backLabel = "Back to Dashboard", children }) {
  return (
    <div className="bg-gradient-to-br from-gray-50 to-blue-50 pt-8 pb-16">
      <Helmet><title>{title} - LinkList</title></Helmet>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        {backTo && <Link to={backTo} className="flex items-center gap-2 text-gray-600 hover:text-blue-600 mb-6"><ArrowLeft className="w-5 h-5" />{backLabel}</Link>}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl mb-4"><Briefcase className="w-8 h-8 text-white" /></div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 mb-2">{title}</h1>
          {description && <p className="text-gray-600">{description}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}
