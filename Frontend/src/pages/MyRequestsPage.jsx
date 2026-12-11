import React, {
  useEffect,
  useState
} from "react";

import {
  getMyRequests
} from "../api/callbacks";

import { getAccessToken, useAccessToken } from "../lib/session";

const MyRequestsPage = () => {

  const token = useAccessToken();
  const [result, setResult] = useState(null);
  const requests = result?.token === token ? result.requests : [];

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const requests = await getMyRequests(controller.signal);
        if (!controller.signal.aborted && getAccessToken() === token) {
          setResult({ token, requests });
        }
      } catch {
        if (!controller.signal.aborted) setResult(null);
      }
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      controller.abort();
      window.removeEventListener("focus", load);
    };
  }, [token]);

  return (

    <div className="max-w-6xl mx-auto p-8">

      <h1
        className="
        text-3xl
        font-bold
        mb-6
        "
      >
        My Callback Requests
      </h1>

      {

        requests.map((req) => (

          <div

            key={req.id}

            className="
            bg-white
            shadow
            rounded-xl
            p-5
            mb-4
            "
          >

            <h3
              className="
              font-bold
              text-lg
              "
            >
              {
                req.provider_name
              }
            </h3>

            <p>
              Requested:
              {
                req.requested_time
              }
            </p>

            <p>
              Status:
              {
                req.status
              }
            </p>

            {

              req.status === "accepted" && req.phone && (

                <div
                  className="
                  mt-3
                  p-3
                  bg-green-100
                  rounded-lg
                  "
                >

                  Provider Number:

                  <strong>
                    {req.phone}
                  </strong>

                </div>

              )

            }

          </div>

        ))

      }

    </div>

  );
};

export default MyRequestsPage;