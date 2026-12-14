
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";

import {
  getCurrentUser,
  fetchAuthSession,
  fetchUserAttributes,
  signOut
} from "aws-amplify/auth";

import { Hub } from "aws-amplify/utils";
import { isCognitoConfigured } from "../awsConfig.js";

const AuthContext = createContext(null);

// Roles are read from Cognito tokens.
// Never allow users to select their own role.
function roleFromToken(tokens) {
  const groups =
    tokens?.accessToken?.payload?.["cognito:groups"] ||
    tokens?.idToken?.payload?.["cognito:groups"] ||
    [];

  if (groups.includes("manager")) return "manager";
  if (groups.includes("employee")) return "employee";

  return null;
}

export function AuthProvider({ children }) {
  const [account, setAccount] = useState(null);
  const [ready, setReady] = useState(!isCognitoConfigured);
  const [error, setError] = useState("");

  const refreshAuth = useCallback(async () => {
    if (!isCognitoConfigured) return;

    try {
      const [user, session] = await Promise.all([
        getCurrentUser(),
        fetchAuthSession()
      ]);

      // Retrieve the user's real name from Cognito.
      let attributes = {};

      try {
        attributes = await fetchUserAttributes();
      } catch {
        // Continue using token attributes if this fails.
      }

      const claims = session.tokens?.idToken?.payload || {};
      const role = roleFromToken(session.tokens);

      const combinedAttributesName = [
        attributes.given_name,
        attributes.family_name
      ].filter(Boolean).join(" ");

      const combinedTokenName = [
        claims.given_name,
        claims.family_name
      ].filter(Boolean).join(" ");

      // Prefer the real Cognito name over the username/ID.
      const fullName = [
        attributes.name,
        combinedAttributesName,
        claims.name,
        combinedTokenName
      ].find(
        value =>
          typeof value === "string" &&
          value.trim()
      )?.trim() ||
        (role === "manager" ? "Manager" : "Employee");

      // Store the full name and first name separately.
      setAccount({
        role,
        userId: user.userId,
        username: user.username,
        displayName: fullName,
        firstName: fullName.trim().split(/\s+/)[0]
      });

      setError("");

    } catch (err) {
      setAccount(null);

      if (err?.name !== "UserUnAuthenticatedException") {
        setError("");
      }

    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!isCognitoConfigured) return;

    void refreshAuth();

    const cancel = Hub.listen("auth", ({ payload }) => {
      if (
        payload.event === "signedIn" ||
        payload.event === "tokenRefresh"
      ) {
        void refreshAuth();
      }

      if (payload.event === "signedOut") {
        setAccount(null);
      }
    });

    return () => cancel();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    if (!isCognitoConfigured) return;

    try {
      await signOut();
      setAccount(null);
      setError("");

    } catch (err) {
      setError(err?.message || "Could not sign out.");
      throw err;
    }
  }, []);

  const value = useMemo(() => ({
    mode: isCognitoConfigured ? "cognito" : "demo",
    ready,
    account,
    role: account?.role || null,
    error,
    refreshAuth,
    logout
  }), [
    ready,
    account,
    error,
    refreshAuth,
    logout
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);

  if (!value) {
    throw new Error("AuthProvider is missing");
  }

  return value;
}
