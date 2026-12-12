import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import WorkflowPage from "../components/WorkflowPage";
import { fileLabels } from "../components/PostingDetails";
import { getPostingFile } from "../api/postings";
import { getVerificationFile, verificationPreviewChannel } from "../api/verification";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

function PdfPreview({ document, onViewed }) {
  const [pageNumber, setPageNumber] = useState(1);
  const [rendered, setRendered] = useState(null);
  const container = useRef(null);

  useEffect(() => {
    let active = true;
    let render;
    async function draw() {
      const page = await document.getPage(pageNumber);
      if (!active) return;
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 1400 / width, 1800 / height) });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.className = "mx-auto max-w-full h-auto border";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `Document page ${pageNumber}`);
      render = page.render({ canvas, viewport });
      await render.promise;
      if (!active) return;
      container.current.replaceChildren(canvas);
      setRendered({ page: pageNumber });
      onViewed();
    }
    draw().catch(() => {
      if (active) setRendered({ page: pageNumber, error: true });
    });
    return () => {
      active = false;
      render?.cancel();
    };
  }, [document, pageNumber, onViewed]);

  const current = rendered?.page === pageNumber;
  return <>
    {document.numPages > 1 && <nav aria-label="Document pages" className="flex items-center justify-center gap-4 mb-4">
      <Button variant="outline" disabled={pageNumber === 1} onClick={() => setPageNumber(value => value - 1)}>Previous Page</Button>
      <span>Page {pageNumber} of {document.numPages}</span>
      <Button variant="outline" disabled={pageNumber === document.numPages} onClick={() => setPageNumber(value => value + 1)}>Next Page</Button>
    </nav>}
    {!current && <p role="status">Loading page…</p>}
    {current && rendered.error && <p role="alert" className="text-red-600">This page could not be displayed.</p>}
    <div ref={container} hidden={!current || rendered.error} />
  </>;
}

function DocumentPreview({ search, owner }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const hasAnnounced = useRef(false);
  const params = new URLSearchParams(search);
  const provider = params.get("provider");
  const revision = params.get("revision");
  const posting = params.get("posting");
  const kind = params.get("kind");
  const verification = !owner && Boolean(provider || revision);
  const postingFile = /^[1-9]\d*$/.test(posting || "") && Object.hasOwn(fileLabels, kind);
  const valid = verification
    ? /^[1-9]\d*$/.test(provider || "") && /^[a-f0-9]{32}$/.test(revision || "")
      && (kind ? postingFile && kind !== "identity" : !posting)
    : postingFile && !provider && !revision;
  const fromListings = !verification || params.get("from") === "listings";
  const backTo = owner ? (valid ? `/job-submissions/${posting}` : "/job-submissions")
    : `/admin-dashboard?tab=${fromListings ? "services" : "providers"}`;
  const backLabel = owner ? "Back to Submission" : fromListings ? "Back to Service Listings" : "Back to Provider IDs";

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    let pdfLoading;
    let imageUrl;
    async function load() {
      const { data, headers } = await (verification
        ? getVerificationFile({ provider, revision, posting, kind }, controller.signal)
        : getPostingFile(posting, kind, !owner, controller.signal));
      const type = headers["content-type"]?.split(";")[0];
      if (type === "application/pdf") {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        if (controller.signal.aborted) return;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        pdfLoading = pdfjs.getDocument({
          data: new Uint8Array(data), isEvalSupported: false, enableXfa: false,
          disableFontFace: true, useSystemFonts: true, maxImageSize: 20_000_000,
        });
        const document = await pdfLoading.promise;
        if (!controller.signal.aborted) setPreview({ document });
      } else if (["image/jpeg", "image/png"].includes(type) && !controller.signal.aborted) {
        imageUrl = URL.createObjectURL(new Blob([data], { type }));
        setPreview({ imageUrl });
      } else if (!controller.signal.aborted) {
        setError("This attachment type cannot be previewed.");
      }
    }
    load().catch(err => {
      if (!controller.signal.aborted) setError(err.response?.status === 404
        ? "This attachment is no longer available for review."
        : "This file could not be displayed. Ask the provider for a readable copy.");
    });
    return () => {
      controller.abort();
      pdfLoading?.destroy().catch(() => {});
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [provider, revision, posting, kind, valid, verification, owner]);

  const markViewed = useCallback(() => {
    if (!verification || kind || hasAnnounced.current) return;
    const channel = new BroadcastChannel(verificationPreviewChannel);
    channel.postMessage({ provider, revision });
    channel.close();
    hasAnnounced.current = true;
  }, [kind, provider, revision, verification]);

  return <WorkflowPage title={kind ? fileLabels[kind] || "Document Preview" : "ID Proof"} backTo={backTo} backLabel={backLabel}>
    <div className="bg-white rounded-2xl shadow-lg p-6 sm:p-8">
      {!valid ? <p role="alert">Invalid document link.</p> : error ? <p role="alert" className="text-red-600">{error}</p>
        : preview?.document ? <PdfPreview document={preview.document} onViewed={markViewed} />
        : preview?.imageUrl ? <img src={preview.imageUrl} alt={kind ? fileLabels[kind] : "ID proof"}
          className="mx-auto max-w-full h-auto" onLoad={markViewed} onError={() => setError("This image could not be displayed.")} />
        : <p role="status">Loading document…</p>}
    </div>
  </WorkflowPage>;
}

export default function AdminDocumentPage({ owner = false }) {
  const { search } = useLocation();
  return <DocumentPreview key={search} search={search} owner={owner} />;
}
