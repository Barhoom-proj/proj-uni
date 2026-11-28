
import { fetchAuthSession } from "aws-amplify/auth";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

async function request(path, options = {}) {
  if (!API_BASE_URL) throw new Error("AWS API is not configured.");

  const session = await fetchAuthSession();
  const token = session.tokens?.accessToken?.toString();
  if (!token) throw new Error("Please sign in as a manager.");

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.message || `Employee request failed (${response.status}).`
    );
  }

  return data;
}

export async function getEmployees() {
  const [db, identity] = await Promise.all([
    request("/manager/employees"),
    request("/manager/cognito-users"),
  ]);

  if (!Array.isArray(db.employees) || !Array.isArray(identity.users)) {
    throw new Error("Invalid employee management API response.");
  }

  const bySub = new Map(
    identity.users.map((user) => [user.cognitoSub, user])
  );

  return db.employees.map((employee) => ({
    ...employee,
    accountStatus:
      bySub.get(employee.cognitoSub)?.accountStatus || "Not Linked",
  }));
}

export function updateEmployee(employeeId, details) {
  return request(
    `/manager/employees/${encodeURIComponent(employeeId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(details),
    }
  );
}

export function setEmployeeAccess(cognitoSub, active) {
  return request(
    `/manager/cognito-users/${encodeURIComponent(cognitoSub)}/access`,
    {
      method: "PATCH",
      body: JSON.stringify({ active }),
    }
  );
}

export function createEmployee(details) {
  return request("/manager/employees", {
    method: "POST",
    body: JSON.stringify(details),
  });
}
