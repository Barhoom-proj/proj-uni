
import { useEffect, useState } from "react";
import { fetchAuthSession, signOut } from "aws-amplify/auth";
import { QRCodeSVG } from "qrcode.react";
import "../styles/workplace-display.css";

const API_URL = (
  import.meta.env.VITE_API_BASE_URL || ""
).replace(/\/+$/, "");

const WEBSITE_URL = (
  import.meta.env.VITE_PUBLIC_APP_URL ||
  window.location.origin
).replace(/\/+$/, "");

function getExpirationTime(value) {
  if (!value) return NaN;

  if (
    typeof value === "number" ||
    /^\d+$/.test(String(value))
  ) {
    const number = Number(value);
    return number < 1e12 ? number * 1000 : number;
  }

  return Date.parse(value);
}

export default function WorkplaceQRDisplay() {
  const [qr, setQr] = useState(null);
  const [error, setError] = useState("");
  const [accountIssue, setAccountIssue] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let active = true;
    let inFlight = false;

    async function loadQRCode() {
      if (inFlight) return;
      inFlight = true;

      try {
        if (!API_URL) {
          throw new Error("API URL is not configured.");
        }

        let session;

        try {
          session = await fetchAuthSession();
        } catch {
          if (active) setAccountIssue("signed-out");
          throw new Error(
            "Please sign in with an authorized workplace display or manager account."
          );
        }

        const accessToken =
          session.tokens?.accessToken?.toString();

        if (!accessToken) {
          if (active) setAccountIssue("signed-out");
          throw new Error(
            "Please sign in with an authorized workplace display or manager account."
          );
        }

        const rawGroups =
          session.tokens?.accessToken?.payload?.["cognito:groups"] || [];

        const groups = Array.isArray(rawGroups)
          ? rawGroups
          : String(rawGroups).split(",").map(x => x.trim());

        const response = await fetch(
          `${API_URL}/qr/current`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${accessToken}`
            },
            cache: "no-store"
          }
        );

        const body = await response
          .json()
          .catch(() => ({}));

        if (!response.ok) {
          if (response.status === 403) {
            if (active) {
              setAccountIssue(
                groups.includes("manager")
                  ? "backend-denied"
                  : "wrong-role"
              );
            }

            throw new Error(
              groups.includes("manager")
                ? "Access denied (HTTP 403) even with a manager account. Check the GET /qr/current Lambda and API Gateway permissions."
                : "Access denied (HTTP 403). The workplace QR endpoint may require a manager account. Sign out and use an authorized account."
            );
          }

          if (response.status === 401) {
            if (active) setAccountIssue("signed-out");
            throw new Error(
              "Your login has expired or is not authorized (HTTP 401). Sign in again."
            );
          }

          throw new Error(
            body.message ||
            `QR request failed (HTTP ${response.status}).`
          );
        }

        const expiration = getExpirationTime(
          body.expiresAt
        );

        if (
          !body.token ||
          !Number.isFinite(expiration) ||
          expiration <= Date.now()
        ) {
          throw new Error(
            "Invalid or expired QR response from AWS."
          );
        }

        const scanUrl =
          `${WEBSITE_URL}/attendance/scan?code=` +
          encodeURIComponent(body.token);

        if (active) {
          setQr({
            url: scanUrl,
            expiresAt: expiration,
            workplaceName:
              body.workplaceName || "CloudTrek Office"
          });

          setError("");
          setAccountIssue("");
        }

      } catch (err) {
        if (active) {
          setError(
            err.message || "Unable to load QR code."
          );
          setQr(null);
        }

      } finally {
        inFlight = false;
      }
    }

    void loadQRCode();

    const refreshTimer = setInterval(
      loadQRCode,
      15000
    );

    const countdownTimer = setInterval(
      () => setNow(Date.now()),
      1000
    );

    return () => {
      active = false;
      clearInterval(refreshTimer);
      clearInterval(countdownTimer);
    };
  }, []);

  async function switchAccount() {
    try {
      await signOut();
      window.location.assign("/login");
    } catch {
      setError(
        "Could not sign out. Sign out from CloudTrek first, then try again."
      );
    }
  }

  const secondsLeft = qr
    ? Math.max(
        0,
        Math.ceil((qr.expiresAt - now) / 1000)
      )
    : 0;

  return (
    <main className="workplace-display">
      <header className="display-header">
        <h2>CloudTrek</h2>
        <span>Workplace Attendance</span>
      </header>

      <section className="display-content">
        <h1>Scan to Check In or Out</h1>

        <p>
          Open your phone camera and scan the QR code
        </p>

        {qr && secondsLeft > 0 ? (
          <>
            <div className="display-qr">
              <QRCodeSVG
                value={qr.url}
                size={400}
                level="M"
                marginSize={2}
              />
            </div>

            <h3>{qr.workplaceName}</h3>

            <p className="display-countdown">
              QR code expires in {secondsLeft} seconds
            </p>

            <p>
              New QR codes are generated automatically.
            </p>
          </>
        ) : (
          <div
            className="display-error"
            role="status"
          >
            {error || "Loading a new QR code..."}

            {(accountIssue === "wrong-role" ||
              accountIssue === "signed-out") && (
              <div style={{ marginTop: 16 }}>
                <button
                  type="button"
                  onClick={
                    accountIssue === "wrong-role"
                      ? switchAccount
                      : () => window.location.assign("/login")
                  }
                >
                  {accountIssue === "wrong-role"
                    ? "Sign out and switch account"
                    : "Go to sign in"}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <footer className="display-footer">
        <span>
          CloudTrek Secure Attendance System
        </span>

        <button
          type="button"
          onClick={() =>
            document.documentElement.requestFullscreen?.()
          }
        >
          Fullscreen
        </button>
      </footer>
    </main>
  );
}
