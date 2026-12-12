import { useEffect, useState } from "react";
import { verificationPreviewChannel } from "../api/verification";

export function useVerificationPreview() {
  const [viewed, setViewed] = useState({});

  useEffect(() => {
    const channel = new BroadcastChannel(verificationPreviewChannel);
    channel.onmessage = ({ data }) => {
      if (typeof data?.revision !== "string" || !/^[a-f0-9]{32}$/.test(data.revision)) return;
      setViewed(previous => ({ ...previous, [data.revision]: data.provider }));
    };
    return () => channel.close();
  }, []);

  return row => viewed[row.revision] === String(row.provider_id);
}
